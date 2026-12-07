import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHmac } from 'node:crypto';
import * as esbuild from 'esbuild';
import {
  getCheckoutPaymentFlowState,
  inrToPaise,
  isTestModeKeyId,
  paiseToInr,
  shouldClearCartAfterOrderSubmission,
  launchRazorpayOrderCheckout,
} from '../src/lib/razorpay/paymentHelpers.js';

const PROJECT_ROOT = path.resolve(import.meta.dirname, '..');

async function loadEdgeSharedModule() {
  const entry = path.join(PROJECT_ROOT, 'supabase/functions/_shared/razorpay.ts');
  const out = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const codeUrl = `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`;
  return import(codeUrl);
}

async function buildEdgeHandler(fnName, { env = {}, supabaseFactory }) {
  const entry = path.join(PROJECT_ROOT, `supabase/functions/${fnName}/index.ts`);
  const harnessId = `edge_harness_${fnName}_${Math.random().toString(36).slice(2)}`;
  globalThis[harnessId] = {
    handler: null,
    createClient: supabaseFactory,
  };

  const prevDeno = globalThis.Deno;
  globalThis.Deno = {
    env: {
      get: (key) => (Object.prototype.hasOwnProperty.call(env, key) ? env[key] : undefined),
    },
    serve: (fn) => {
      globalThis[harnessId].handler = fn;
    },
  };

  const plugin = {
    name: 'mock-supabase-edge',
    setup(build) {
      build.onResolve({ filter: /^npm:@supabase\/supabase-js@2$/ }, (args) => ({
        path: args.path,
        namespace: 'edge-supabase-mock',
      }));
      build.onLoad({ filter: /.*/, namespace: 'edge-supabase-mock' }, () => ({
        contents: `export const createClient = (...args) => globalThis[${JSON.stringify(harnessId)}].createClient(...args);`,
        loader: 'js',
      }));
    },
  };

  try {
    const out = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      plugins: [plugin],
    });
    const codeUrl = `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`;
    await import(codeUrl);
    const handler = globalThis[harnessId].handler;
    assert.equal(typeof handler, 'function', `${fnName} must register Deno.serve handler`);
    return async (req) => {
      const savedDeno = globalThis.Deno;
      const savedHarness = globalThis[harnessId];
      globalThis[harnessId] = { createClient: supabaseFactory };
      globalThis.Deno = {
        env: {
          get: (key) => (Object.prototype.hasOwnProperty.call(env, key) ? env[key] : undefined),
        },
        serve: () => {},
      };
      try {
        return await handler(req);
      } finally {
        if (savedHarness === undefined) delete globalThis[harnessId];
        else globalThis[harnessId] = savedHarness;
        if (savedDeno === undefined) delete globalThis.Deno;
        else globalThis.Deno = savedDeno;
      }
    };
  } finally {
    delete globalThis[harnessId];
    if (prevDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = prevDeno;
  }
}

/**
 * In-memory PostgreSQL RPC simulator strictly mirroring phase5_razorpay_payment_migration.sql
 * so tests can verify atomic capture, failure, expiry race, coupon/stock restock, retries, and refunds.
 */
function createInMemoryPaymentDb() {
  const state = {
    store_settings: {
      id: 1,
      store_name: 'STRIDE STUDIO',
      shipping_configured: true,
      tax_configured: true,
      cod_enabled: true,
      razorpay_enabled: true,
      currency: 'INR',
      registered_state: 'Karnataka',
    },
    inventory: new Map([['11111111-1111-4111-8111-111111111111', { variant_id: '11111111-1111-4111-8111-111111111111', sku: 'SKU-1', quantity: 10 }]]),
    stock_movements: [],
    coupons: new Map([['22222222-2222-4222-8222-222222222222', { id: '22222222-2222-4222-8222-222222222222', code: 'STRIDE10', usage_count: 0, usage_limit: 5 }]]),
    orders: new Map(),
    order_items: new Map(),
    payments: [],
    webhook_events: new Set(),
    admin_notifications: [],
    profiles: new Map([
      ['33333333-3333-4333-8333-333333333333', { id: '33333333-3333-4333-8333-333333333333', role: 'customer', is_active: true }],
      ['44444444-4444-4444-8444-444444444444', { id: '44444444-4444-4444-8444-444444444444', role: 'admin', is_active: true }],
    ]),
  };

  function createOrder({
    orderId = '55555555-5555-4555-8555-555555555555',
    userId = '33333333-3333-4333-8333-333333333333',
    paymentMethod = 'razorpay',
    totalAmount = 2499.0,
    couponId = null,
    idempotencyKey = null,
    qty = 2,
    expiresAtMs = Date.now() + 20 * 60 * 1000,
  } = {}) {
    if (idempotencyKey) {
      for (const o of state.orders.values()) {
        if (o.user_id === userId && o.idempotency_key === idempotencyKey) {
          return {
            order_id: o.id,
            order_number: o.order_number,
            total_amount: o.total_amount,
            currency: o.currency,
            fulfillment_status: o.fulfillment_status,
            payment_status: o.payment_status,
            payment_method: o.payment_method,
            idempotent_replay: true,
          };
        }
      }
    }

    const inv = state.inventory.get('11111111-1111-4111-8111-111111111111');
    if (inv.quantity < qty) throw new Error('Insufficient stock');
    inv.quantity -= qty;
    state.stock_movements.push({ movement_type: 'sale_deduction', quantity_delta: -qty, reference_id: orderId });

    if (couponId) {
      const c = state.coupons.get(couponId);
      if (c.usage_limit != null && c.usage_count >= c.usage_limit) throw new Error('Coupon limit reached');
      c.usage_count += 1;
    }

    const shippingAmount = paymentMethod === 'cod' ? 99 + 49 : 99;
    const order = {
      id: orderId,
      order_number: `SS-20261207-${orderId.slice(0, 6).toUpperCase()}`,
      user_id: userId,
      payment_method: paymentMethod,
      payment_status: paymentMethod === 'cod' ? 'cod_pending' : 'pending',
      fulfillment_status: 'pending',
      shipping_amount: shippingAmount,
      total_amount: paymentMethod === 'cod' ? totalAmount + 49 : totalAmount,
      currency: 'INR',
      coupon_id: couponId,
      idempotency_key: idempotencyKey,
      payment_expires_at: paymentMethod === 'razorpay' ? new Date(expiresAtMs).toISOString() : null,
      refunded_amount: 0,
      refund_status: 'none',
      payment_failure_reason: null,
      shipping_address_snapshot: { recipient_name: 'Aarav', phone: '9876543210' },
    };
    state.orders.set(orderId, order);
    state.order_items.set(orderId, [{ variant_id: inv.variant_id, quantity: qty }]);
    state.payments.push({
      id: `pay-${state.payments.length + 1}`,
      order_id: orderId,
      method: paymentMethod,
      gateway: paymentMethod,
      attempt_number: 1,
      gateway_order_id: null,
      gateway_payment_id: null,
      status: order.payment_status,
      amount: order.total_amount,
      refunded_amount: 0,
      refund_status: 'none',
      metadata: {},
      created_at: new Date().toISOString(),
    });
    if (paymentMethod === 'cod') {
      state.admin_notifications.push({ title: 'New Customer Order', severity: 'info', entity_id: orderId });
    }
    return {
      order_id: order.id,
      order_number: order.order_number,
      total_amount: order.total_amount,
      currency: 'INR',
      fulfillment_status: order.fulfillment_status,
      payment_status: order.payment_status,
      payment_method: order.payment_method,
    };
  }

  function rpc(fnName, params = {}) {
    if (fnName === 'attach_razorpay_gateway_order') {
      const order = state.orders.get(params.p_order_id);
      if (!order) return { data: null, error: { message: 'Order not found.' } };
      if (['captured', 'refunded'].includes(order.payment_status)) {
        return { data: { ok: false, already_paid: true, order_id: order.id }, error: null };
      }
      if (order.fulfillment_status === 'cancelled') {
        return { data: null, error: { message: 'Cancelled order cannot attach a new Razorpay order.' } };
      }
      const existing = state.payments.find((p) => p.order_id === order.id && p.gateway_order_id === params.p_gateway_order_id);
      if (existing) {
        if (order.payment_status === 'failed') order.payment_status = 'pending';
        order.payment_expires_at = new Date(Date.now() + 20 * 60 * 1000).toISOString();
        return { data: { ok: true, reused: true, attempt_number: existing.attempt_number }, error: null };
      }
      const unattached = [...state.payments].reverse().find((p) => p.order_id === order.id && !p.gateway_order_id);
      let attemptNumber = 1;
      if (unattached) {
        unattached.gateway_order_id = params.p_gateway_order_id;
        unattached.status = 'pending';
        attemptNumber = unattached.attempt_number;
      } else {
        attemptNumber = state.payments.filter((p) => p.order_id === order.id).length + 1;
        state.payments.push({
          id: `pay-${state.payments.length + 1}`,
          order_id: order.id,
          method: 'razorpay',
          gateway: 'razorpay',
          attempt_number: attemptNumber,
          gateway_order_id: params.p_gateway_order_id,
          gateway_payment_id: null,
          status: 'pending',
          amount: order.total_amount,
          refunded_amount: 0,
          refund_status: 'none',
          metadata: {},
          created_at: new Date().toISOString(),
        });
      }
      if (order.payment_status === 'failed') order.payment_status = 'pending';
      order.payment_expires_at = new Date(Date.now() + 20 * 60 * 1000).toISOString();
      return { data: { ok: true, reused: false, attempt_number: attemptNumber }, error: null };
    }

    if (fnName === 'record_razorpay_payment_capture') {
      const gwOrder = String(params.p_gateway_order_id || '').trim();
      const gwPay = String(params.p_gateway_payment_id || '').trim();
      const capAmt = params.p_captured_amount;
      if (!gwPay || !gwOrder) return { data: null, error: { message: 'Missing gateway identifiers.' } };
      if (capAmt == null || capAmt <= 0) return { data: null, error: { message: 'Valid positive p_captured_amount is required.' } };

      const ownerPay = state.payments.find((p) => p.gateway_order_id === gwOrder);
      if (!ownerPay) return { data: null, error: { message: `Unregistered Razorpay gateway_order_id ${gwOrder} cannot be captured.` } };
      if (params.p_order_id && ownerPay.order_id !== params.p_order_id) {
        return { data: null, error: { message: `Razorpay gateway_order_id ${gwOrder} belongs to a different order.` } };
      }

      const order = state.orders.get(ownerPay.order_id);
      if (Math.abs(capAmt - order.total_amount) > 0.01) {
        return { data: null, error: { message: `Captured amount ${capAmt} does not match order total ${order.total_amount}.` } };
      }

      if (params.p_webhook_event_id) {
        if (state.webhook_events.has(params.p_webhook_event_id)) {
          return {
            data: {
              ok: true,
              duplicate_webhook: true,
              already_captured: ['captured', 'refunded'].includes(order.payment_status),
              order_id: order.id,
              order_number: order.order_number,
              payment_status: order.payment_status,
              fulfillment_status: order.fulfillment_status,
            },
            error: null,
          };
        }
      }

      if (['captured', 'refunded'].includes(order.payment_status)) {
        const same = state.payments.some((p) => p.order_id === order.id && ['captured', 'refunded'].includes(p.status) && p.gateway_payment_id === gwPay);
        if (!same) {
          state.admin_notifications.push({ title: 'Duplicate Razorpay Payment Detected', severity: 'critical', entity_id: order.id });
        }
        if (params.p_webhook_event_id) state.webhook_events.add(params.p_webhook_event_id);
        return {
          data: { ok: true, already_captured: true, duplicate_payment_conflict: !same, payment_status: order.payment_status, fulfillment_status: order.fulfillment_status },
          error: null,
        };
      }

      if (params.p_webhook_event_id) state.webhook_events.add(params.p_webhook_event_id);
      ownerPay.gateway_payment_id = gwPay;
      ownerPay.status = 'captured';

      const lateAfterCancel = order.fulfillment_status === 'cancelled';
      order.payment_status = 'captured';
      if (order.fulfillment_status === 'pending') order.fulfillment_status = 'confirmed';
      order.payment_expires_at = null;
      if (lateAfterCancel) {
        state.admin_notifications.push({ title: 'Late Razorpay Capture on Cancelled Order', severity: 'critical', entity_id: order.id });
      }
      return {
        data: {
          ok: true,
          already_captured: false,
          late_after_cancel: lateAfterCancel,
          order_id: order.id,
          order_number: order.order_number,
          payment_status: order.payment_status,
          fulfillment_status: order.fulfillment_status,
        },
        error: null,
      };
    }

    if (fnName === 'record_razorpay_payment_failure') {
      const gwOrder = params.p_gateway_order_id ? String(params.p_gateway_order_id).trim() : null;
      let order = params.p_order_id ? state.orders.get(params.p_order_id) : null;
      if (!order && gwOrder) {
        const p = state.payments.find((row) => row.gateway_order_id === gwOrder);
        if (p) order = state.orders.get(p.order_id);
      }
      if (!order) return { data: null, error: { message: 'Order not found.' } };

      if (params.p_webhook_event_id && state.webhook_events.has(params.p_webhook_event_id)) {
        return { data: { ok: true, duplicate_webhook: true, restored: false, payment_status: order.payment_status }, error: null };
      }
      if (params.p_require_expired && (!order.payment_expires_at || Date.parse(order.payment_expires_at) > Date.now())) {
        return { data: { ok: true, skipped_not_expired: true, restored: false, payment_status: order.payment_status }, error: null };
      }
      if (['captured', 'authorized', 'refunded'].includes(order.payment_status)) {
        if (params.p_webhook_event_id) state.webhook_events.add(params.p_webhook_event_id);
        return { data: { ok: true, ignored_already_paid: true, restored: false, payment_status: order.payment_status }, error: null };
      }

      const paymentRow = gwOrder
        ? state.payments.find((p) => p.order_id === order.id && p.gateway_order_id === gwOrder)
        : [...state.payments].reverse().find((p) => p.order_id === order.id && !p.gateway_order_id);
      if (!paymentRow) return { data: null, error: { message: 'Matching payment record not found.' } };

      paymentRow.status = 'failed';
      paymentRow.failure_reason = params.p_failure_reason;
      if (params.p_webhook_event_id) state.webhook_events.add(params.p_webhook_event_id);

      const hasNewerOrPaid = state.payments.some(
        (p) =>
          p.order_id === order.id &&
          p.id !== paymentRow.id &&
          (['captured', 'authorized', 'refunded'].includes(p.status) ||
            (p.gateway_order_id != null && p.attempt_number > paymentRow.attempt_number))
      );
      if (hasNewerOrPaid) {
        return {
          data: { ok: true, stale_attempt_ignored: true, restored: false, payment_status: order.payment_status, fulfillment_status: order.fulfillment_status },
          error: null,
        };
      }

      order.payment_status = 'failed';
      order.payment_failure_reason = params.p_failure_reason;

      let restored = false;
      if (params.p_cancel_and_restore && order.fulfillment_status === 'pending') {
        for (const item of state.order_items.get(order.id) || []) {
          const inv = state.inventory.get(item.variant_id);
          inv.quantity += item.quantity;
          state.stock_movements.push({ movement_type: 'return_restock', quantity_delta: item.quantity, reference_id: order.id });
        }
        if (order.coupon_id) {
          const c = state.coupons.get(order.coupon_id);
          c.usage_count = Math.max(0, c.usage_count - 1);
        }
        order.fulfillment_status = 'cancelled';
        order.payment_expires_at = null;
        restored = true;
      }

      return {
        data: { ok: true, stale_attempt_ignored: false, restored, payment_status: order.payment_status, fulfillment_status: order.fulfillment_status },
        error: null,
      };
    }

    if (fnName === 'record_razorpay_refund') {
      const payment = state.payments.find((p) => p.gateway_payment_id === params.p_gateway_payment_id);
      if (!payment) return { data: null, error: { message: 'Captured Razorpay payment not found.' } };
      const order = state.orders.get(payment.order_id);

      if (params.p_webhook_event_id && state.webhook_events.has(params.p_webhook_event_id)) {
        return { data: { ok: true, duplicate_webhook: true, refund_status: order.refund_status, refunded_amount: order.refunded_amount }, error: null };
      }

      const refundIds = payment.metadata.refund_ids || [];
      if (params.p_refund_id && refundIds.includes(params.p_refund_id)) {
        if (params.p_webhook_event_id) state.webhook_events.add(params.p_webhook_event_id);
        return { data: { ok: true, already_processed: true, refund_status: order.refund_status, refunded_amount: order.refunded_amount }, error: null };
      }

      const totalAfter =
        params.p_total_refunded != null
          ? Number(params.p_total_refunded)
          : payment.refunded_amount + Number(params.p_refund_amount || 0);
      if (totalAfter > payment.amount + 0.01) {
        return { data: null, error: { message: 'Cumulative refunded amount exceeds captured payment amount.' } };
      }

      if (params.p_webhook_event_id) state.webhook_events.add(params.p_webhook_event_id);
      const isFull = totalAfter >= payment.amount - 0.01;
      payment.refunded_amount = totalAfter;
      payment.refund_status = isFull ? 'full' : 'partial';
      payment.status = isFull ? 'refunded' : 'captured';
      if (params.p_refund_id) payment.metadata.refund_ids = [...refundIds, params.p_refund_id];

      order.refunded_amount = totalAfter;
      order.refund_status = payment.refund_status;
      if (isFull) {
        order.payment_status = 'refunded';
        order.fulfillment_status = 'refunded';
      }
      return { data: { ok: true, refund_status: order.refund_status, refunded_amount: order.refunded_amount, is_full_refund: isFull }, error: null };
    }

    if (fnName === 'list_expired_unpaid_razorpay_orders') {
      const now = Date.now();
      const rows = [];
      for (const o of state.orders.values()) {
        if (
          o.payment_method === 'razorpay' &&
          ['pending', 'failed'].includes(o.payment_status) &&
          o.fulfillment_status === 'pending' &&
          o.payment_expires_at &&
          Date.parse(o.payment_expires_at) <= now
        ) {
          rows.push({
            order_id: o.id,
            order_number: o.order_number,
            gateway_order_ids: state.payments
              .filter((p) => p.order_id === o.id && p.gateway_order_id)
              .sort((a, b) => b.attempt_number - a.attempt_number)
              .map((p) => p.gateway_order_id),
            payment_expires_at: o.payment_expires_at,
          });
        }
      }
      return { data: rows, error: null };
    }

    return { data: null, error: { message: `Unknown RPC ${fnName}` } };
  }

  function makeSupabaseClient(key) {
    const isService = key === 'service-key';
    return {
      auth: {
        getUser: async (token) => {
          if (token === 'customer-jwt') return { data: { user: { id: '33333333-3333-4333-8333-333333333333', email: 'buyer@example.com' } }, error: null };
          if (token === 'admin-jwt') return { data: { user: { id: '44444444-4444-4444-8444-444444444444', email: 'admin@example.com' } }, error: null };
          return { data: { user: null }, error: { message: 'Invalid token' } };
        },
      },
      rpc: async (fnName, params) => {
        if (!isService) return { data: null, error: { message: 'permission denied' } };
        return rpc(fnName, params);
      },
      from: (table) => {
        const filters = [];
        const builder = {
          select: () => builder,
          eq: (col, val) => {
            filters.push((r) => r[col] === val);
            return builder;
          },
          not: (col, op, val) => {
            if (op === 'is' && val === null) filters.push((r) => r[col] !== null && r[col] !== undefined);
            return builder;
          },
          order: () => builder,
          limit: () => builder,
          maybeSingle: async () => {
            const rows =
              table === 'store_settings'
                ? [state.store_settings]
                : table === 'orders'
                ? [...state.orders.values()]
                : table === 'profiles'
                ? [...state.profiles.values()]
                : [];
            const match = rows.find((r) => filters.every((fn) => fn(r))) || null;
            return { data: match, error: null };
          },
          then: (resolve) => {
            const rows =
              table === 'payments'
                ? state.payments.filter((r) => filters.every((fn) => fn(r)))
                : [];
            return Promise.resolve(resolve({ data: rows, error: null }));
          },
        };
        return builder;
      },
    };
  }

  return { state, createOrder, rpc, makeSupabaseClient };
}

test('INR-to-paise and paise-to-INR conversion handle decimals safely and reject invalid inputs', async () => {
  const shared = await loadEdgeSharedModule();

  assert.equal(inrToPaise(2499), 249900);
  assert.equal(inrToPaise(1999.99), 199999);
  assert.equal(inrToPaise('4480.50'), 448050);
  assert.equal(paiseToInr(249900), 2499);
  assert.equal(shared.inrToPaise(1499.95), 149995);
  assert.equal(shared.inrToPaise('100.5'), 10050);
  assert.equal(shared.paiseToInr(10050), 100.5);

  assert.throws(() => inrToPaise(0));
  assert.throws(() => inrToPaise(0.5));
  assert.throws(() => shared.inrToPaise(-10));
  assert.throws(() => shared.inrToPaise('12.345'));

  assert.equal(isTestModeKeyId('rzp_test_123456'), true);
  assert.equal(isTestModeKeyId('rzp_live_123456'), false);
});

test('Razorpay checkout and webhook HMAC-SHA256 signatures verify valid payloads and reject tampering', async () => {
  const shared = await loadEdgeSharedModule();
  const keySecret = 'test_secret_abc';
  const webhookSecret = 'whsec_test_xyz';

  const validCheckoutSig = createHmac('sha256', keySecret)
    .update('order_RPZ1|pay_RPZ1')
    .digest('hex');

  assert.equal(
    await shared.verifyRazorpayCheckoutSignature({
      razorpayOrderId: 'order_RPZ1',
      razorpayPaymentId: 'pay_RPZ1',
      razorpaySignature: validCheckoutSig,
      keySecret,
    }),
    true
  );

  // Tampered order/payment ID or signature must fail
  assert.equal(
    await shared.verifyRazorpayCheckoutSignature({
      razorpayOrderId: 'order_OTHER',
      razorpayPaymentId: 'pay_RPZ1',
      razorpaySignature: validCheckoutSig,
      keySecret,
    }),
    false
  );
  assert.equal(
    await shared.verifyRazorpayCheckoutSignature({
      razorpayOrderId: 'order_RPZ1',
      razorpayPaymentId: 'pay_RPZ1',
      razorpaySignature: '0'.repeat(64),
      keySecret,
    }),
    false
  );

  // Webhook signature MUST validate against exact raw request body
  const rawBody = '{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1","amount":249900}}}}';
  const validWhSig = createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

  assert.equal(
    await shared.verifyRazorpayWebhookSignature({ rawBody, signatureHeader: validWhSig, webhookSecret }),
    true
  );
  // Pretty-printed JSON alters raw bytes and must fail signature verification
  const reformattedBody = JSON.stringify(JSON.parse(rawBody), null, 2);
  assert.equal(
    await shared.verifyRazorpayWebhookSignature({
      rawBody: reformattedBody,
      signatureHeader: validWhSig,
      webhookSecret,
    }),
    false
  );
});

test('verify-razorpay-payment Edge Function enforces signature, registered gateway_order_id, and exact server amount', async () => {
  const db = createInMemoryPaymentDb();
  const order = db.createOrder({ totalAmount: 2499 });
  db.rpc('attach_razorpay_gateway_order', { p_order_id: order.order_id, p_gateway_order_id: 'order_RPZ_REAL' });

  const keySecret = 'rzp_test_secret_unit';
  const env = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    RAZORPAY_KEY_ID: 'rzp_test_unit_key',
    RAZORPAY_KEY_SECRET: keySecret,
  };

  const verifyHandler = await buildEdgeHandler('verify-razorpay-payment', {
    env,
    supabaseFactory: (_url, key) => db.makeSupabaseClient(key),
  });

  const origFetch = globalThis.fetch;
  let mockRzpPayment = {
    id: 'pay_RPZ_100',
    order_id: 'order_RPZ_REAL',
    amount: 249900,
    currency: 'INR',
    status: 'captured',
    method: 'upi',
  };
  globalThis.fetch = async () =>
    new Response(JSON.stringify(mockRzpPayment), { status: 200, headers: { 'Content-Type': 'application/json' } });

  try {
    // 1. Reject invalid signature
    const badSigRes = await verifyHandler(
      new Request('https://fn.test/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer customer-jwt', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: order.order_id,
          razorpay_order_id: 'order_RPZ_REAL',
          razorpay_payment_id: 'pay_RPZ_100',
          razorpay_signature: 'deadbeef'.repeat(8),
        }),
      })
    );
    assert.equal(badSigRes.status, 400);

    // 2. Reject wrong amount returned from Razorpay API
    mockRzpPayment = { ...mockRzpPayment, amount: 100 };
    const goodSigForWrongAmt = createHmac('sha256', keySecret).update('order_RPZ_REAL|pay_RPZ_100').digest('hex');
    const wrongAmtRes = await verifyHandler(
      new Request('https://fn.test/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer customer-jwt', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: order.order_id,
          razorpay_order_id: 'order_RPZ_REAL',
          razorpay_payment_id: 'pay_RPZ_100',
          razorpay_signature: goodSigForWrongAmt,
        }),
      })
    );
    assert.equal(wrongAmtRes.status, 400);
    assert.equal(db.state.orders.get(order.order_id).payment_status, 'pending');

    // 3. Reject unregistered wrong gateway_order_id even with valid HMAC signature
    mockRzpPayment = { ...mockRzpPayment, amount: 249900, order_id: 'order_RPZ_UNREGISTERED' };
    const wrongGwSig = createHmac('sha256', keySecret).update('order_RPZ_UNREGISTERED|pay_RPZ_100').digest('hex');
    const wrongGwRes = await verifyHandler(
      new Request('https://fn.test/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer customer-jwt', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: order.order_id,
          razorpay_order_id: 'order_RPZ_UNREGISTERED',
          razorpay_payment_id: 'pay_RPZ_100',
          razorpay_signature: wrongGwSig,
        }),
      })
    );
    assert.equal(wrongGwRes.status, 409);
    assert.equal(db.state.orders.get(order.order_id).payment_status, 'pending');

    // 4. Succeed with exact registered gateway_order_id & amount, then handle duplicate capture idempotently
    mockRzpPayment = { ...mockRzpPayment, amount: 249900, order_id: 'order_RPZ_REAL' };
    const validRes = await verifyHandler(
      new Request('https://fn.test/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer customer-jwt', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: order.order_id,
          razorpay_order_id: 'order_RPZ_REAL',
          razorpay_payment_id: 'pay_RPZ_100',
          razorpay_signature: goodSigForWrongAmt,
        }),
      })
    );
    assert.equal(validRes.status, 200);
    const validBody = await validRes.json();
    assert.equal(validBody.status, 'captured');
    assert.equal(db.state.orders.get(order.order_id).payment_status, 'captured');
    assert.equal(db.state.orders.get(order.order_id).fulfillment_status, 'confirmed');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('razorpay-webhook handles signature verification, atomic deduplication, retry safety, and partial/duplicate refunds', async () => {
  const db = createInMemoryPaymentDb();
  const couponId = '22222222-2222-4222-8222-222222222222';
  const order = db.createOrder({ totalAmount: 2499, couponId, qty: 2 });

  // Attempt 1 registered and failed transiently (coupon & stock remain reserved during pending retry)
  db.rpc('attach_razorpay_gateway_order', { p_order_id: order.order_id, p_gateway_order_id: 'order_ATTEMPT_1' });
  // Attempt 2 registered
  db.rpc('attach_razorpay_gateway_order', { p_order_id: order.order_id, p_gateway_order_id: 'order_ATTEMPT_2' });

  const webhookSecret = 'whsec_test_unit';
  const env = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    RAZORPAY_WEBHOOK_SECRET: webhookSecret,
  };
  const whHandler = await buildEdgeHandler('razorpay-webhook', {
    env,
    supabaseFactory: (_url, key) => db.makeSupabaseClient(key),
  });

  // 1. Old failed attempt webhook arriving after newer attempt must NOT downgrade order
  const oldFailBody = JSON.stringify({
    event: 'payment.failed',
    payload: {
      payment: {
        entity: {
          id: 'pay_OLD_FAIL',
          order_id: 'order_ATTEMPT_1',
          error_description: 'Bank timeout',
        },
      },
    },
  });
  const oldFailSig = createHmac('sha256', webhookSecret).update(oldFailBody).digest('hex');
  const oldFailRes = await whHandler(
    new Request('https://fn.test/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': oldFailSig,
        'x-razorpay-event-id': 'evt_old_fail_1',
      },
      body: oldFailBody,
    })
  );
  assert.equal(oldFailRes.status, 200);
  const oldFailJson = await oldFailRes.json();
  assert.equal(oldFailJson.result.stale_attempt_ignored, true);
  assert.equal(db.state.orders.get(order.order_id).payment_status, 'pending');

  // 2. Capture webhook for Attempt 2 succeeds atomically and deduplicates duplicate delivery
  const captureBody = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'pay_ATTEMPT_2_OK',
          order_id: 'order_ATTEMPT_2',
          amount: 249900,
          currency: 'INR',
          status: 'captured',
          method: 'card',
        },
      },
    },
  });
  const captureSig = createHmac('sha256', webhookSecret).update(captureBody).digest('hex');

  const cap1 = await whHandler(
    new Request('https://fn.test/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': captureSig,
        'x-razorpay-event-id': 'evt_cap_2',
      },
      body: captureBody,
    })
  );
  assert.equal(cap1.status, 200);
  assert.equal(db.state.orders.get(order.order_id).payment_status, 'captured');

  const capDup = await whHandler(
    new Request('https://fn.test/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': captureSig,
        'x-razorpay-event-id': 'evt_cap_2',
      },
      body: captureBody,
    })
  );
  assert.equal(capDup.status, 200);
  assert.equal((await capDup.json()).result.duplicate_webhook, true);

  // Conflicting second gateway_payment_id after capture is flagged cleanly
  const dupPayConflict = db.rpc('record_razorpay_payment_capture', {
    p_order_id: order.order_id,
    p_gateway_order_id: 'order_ATTEMPT_2',
    p_gateway_payment_id: 'pay_SECOND_CONFLICT',
    p_captured_amount: 2499,
  });
  assert.equal(dupPayConflict.data.already_captured, true);
  assert.equal(dupPayConflict.data.duplicate_payment_conflict, true);
  assert.ok(db.state.admin_notifications.some((n) => n.title === 'Duplicate Razorpay Payment Detected'));

  // 3. Partial refund keeps payment captured + fulfillment confirmed; duplicate refund_id is idempotent
  const partialBody = JSON.stringify({
    event: 'refund.processed',
    payload: {
      payment: { entity: { id: 'pay_ATTEMPT_2_OK', order_id: 'order_ATTEMPT_2', amount_refunded: 100000 } },
      refund: { entity: { id: 'rfnd_PARTIAL_1', payment_id: 'pay_ATTEMPT_2_OK', amount: 100000, status: 'processed' } },
    },
  });
  const partialSig = createHmac('sha256', webhookSecret).update(partialBody).digest('hex');
  const partialRes = await whHandler(
    new Request('https://fn.test/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': partialSig, 'x-razorpay-event-id': 'evt_rfnd_1' },
      body: partialBody,
    })
  );
  assert.equal(partialRes.status, 200);
  assert.equal(db.state.orders.get(order.order_id).refund_status, 'partial');
  assert.equal(db.state.orders.get(order.order_id).refunded_amount, 1000);
  assert.equal(db.state.orders.get(order.order_id).payment_status, 'captured');
  assert.equal(db.state.orders.get(order.order_id).fulfillment_status, 'confirmed');

  // Same refund_id via different event_id must NOT double-count
  const dupRefundRpc = db.rpc('record_razorpay_refund', {
    p_gateway_payment_id: 'pay_ATTEMPT_2_OK',
    p_refund_id: 'rfnd_PARTIAL_1',
    p_refund_amount: 1000,
  });
  assert.equal(dupRefundRpc.data.already_processed, true);
  assert.equal(db.state.orders.get(order.order_id).refunded_amount, 1000);

  // Over-refund must be rejected
  const overRefund = db.rpc('record_razorpay_refund', {
    p_gateway_payment_id: 'pay_ATTEMPT_2_OK',
    p_refund_id: 'rfnd_OVER',
    p_refund_amount: 2000,
  });
  assert.ok(overRefund.error);

  // Remaining refund completes full refund
  const finalRefund = db.rpc('record_razorpay_refund', {
    p_gateway_payment_id: 'pay_ATTEMPT_2_OK',
    p_refund_id: 'rfnd_FINAL_2',
    p_refund_amount: 1499,
  });
  assert.equal(finalRefund.data.refund_status, 'full');
  assert.equal(db.state.orders.get(order.order_id).payment_status, 'refunded');
  assert.equal(db.state.orders.get(order.order_id).fulfillment_status, 'refunded');
});

test('reconcile-razorpay-payments restores stock & coupon once for unpaid expired orders and recovers captured races safely', async () => {
  const db = createInMemoryPaymentDb();
  const couponId = '22222222-2222-4222-8222-222222222222';
  const expiredUnpaid = db.createOrder({
    orderId: '66666666-6666-4666-8666-666666666666',
    totalAmount: 2000,
    couponId,
    qty: 3,
    expiresAtMs: Date.now() - 60_000,
  });
  db.rpc('attach_razorpay_gateway_order', { p_order_id: expiredUnpaid.order_id, p_gateway_order_id: 'order_EXPIRED_UNPAID' });
  // Simulate timer expired after attach (attach extends expiry in live retry; set expired directly for test)
  db.state.orders.get(expiredUnpaid.order_id).payment_expires_at = new Date(Date.now() - 60_000).toISOString();

  const expiredCapturedRace = db.createOrder({
    orderId: '77777777-7777-4777-8777-777777777777',
    totalAmount: 1500,
    couponId: null,
    qty: 2,
    expiresAtMs: Date.now() - 60_000,
  });
  db.rpc('attach_razorpay_gateway_order', { p_order_id: expiredCapturedRace.order_id, p_gateway_order_id: 'order_EXPIRED_CAPTURED' });
  db.state.orders.get(expiredCapturedRace.order_id).payment_expires_at = new Date(Date.now() - 60_000).toISOString();

  // Stock started at 10; 3 + 2 deducted -> 5 left; coupon started at 0 -> 1 used
  assert.equal(db.state.inventory.get('11111111-1111-4111-8111-111111111111').quantity, 5);
  assert.equal(db.state.coupons.get(couponId).usage_count, 1);

  const env = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    RAZORPAY_KEY_ID: 'rzp_test_unit',
    RAZORPAY_KEY_SECRET: 'sec_unit',
    RECONCILE_CRON_SECRET: 'cron-secret-123',
  };
  const recHandler = await buildEdgeHandler('reconcile-razorpay-payments', {
    env,
    supabaseFactory: (_url, key) => db.makeSupabaseClient(key),
  });

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('order_EXPIRED_CAPTURED')) {
      return new Response(
        JSON.stringify({
          items: [{ id: 'pay_RECOVERED', order_id: 'order_EXPIRED_CAPTURED', amount: 150000, currency: 'INR', status: 'captured', method: 'upi' }],
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ items: [] }), { status: 200 });
  };

  try {
    const res = await recHandler(
      new Request('https://fn.test/reconcile', {
        method: 'POST',
        headers: { 'x-reconcile-secret': 'cron-secret-123' },
      })
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.captured, 1);
    assert.equal(body.cancelled_and_restored, 1);

    // Unpaid order restored 3 stock -> 8 total, and restored coupon count -> 0; captured race kept confirmed & paid
    assert.equal(db.state.inventory.get('11111111-1111-4111-8111-111111111111').quantity, 8);
    assert.equal(db.state.coupons.get(couponId).usage_count, 0);
    assert.equal(db.state.orders.get(expiredUnpaid.order_id).fulfillment_status, 'cancelled');
    assert.equal(db.state.orders.get(expiredCapturedRace.order_id).payment_status, 'captured');
    assert.equal(db.state.orders.get(expiredCapturedRace.order_id).fulfillment_status, 'confirmed');

    // Re-running fail/restore on cancelled order NEVER double-restocks stock or coupon
    const secondRestore = db.rpc('record_razorpay_payment_failure', {
      p_order_id: expiredUnpaid.order_id,
      p_gateway_order_id: 'order_EXPIRED_UNPAID',
      p_cancel_and_restore: true,
    });
    assert.equal(secondRestore.data.restored, false);
    assert.equal(db.state.inventory.get('11111111-1111-4111-8111-111111111111').quantity, 8);
    assert.equal(db.state.coupons.get(couponId).usage_count, 0);

    // Late capture webhook after cancellation flags critical alert WITHOUT un-cancelling released stock
    const delayedOrder = db.createOrder({
      orderId: '88888888-8888-4888-8888-888888888888',
      totalAmount: 1200,
      qty: 1,
      expiresAtMs: Date.now() - 60_000,
    });
    db.rpc('attach_razorpay_gateway_order', { p_order_id: delayedOrder.order_id, p_gateway_order_id: 'order_LATE' });
    db.rpc('record_razorpay_payment_failure', {
      p_order_id: delayedOrder.order_id,
      p_gateway_order_id: 'order_LATE',
      p_cancel_and_restore: true,
    });
    const lateCap = db.rpc('record_razorpay_payment_capture', {
      p_gateway_order_id: 'order_LATE',
      p_gateway_payment_id: 'pay_LATE_ARRIVAL',
      p_captured_amount: 1200,
    });
    assert.equal(lateCap.data.late_after_cancel, true);
    assert.equal(db.state.orders.get(delayedOrder.order_id).payment_status, 'captured');
    assert.equal(db.state.orders.get(delayedOrder.order_id).fulfillment_status, 'cancelled');
    assert.ok(db.state.admin_notifications.some((n) => n.title === 'Late Razorpay Capture on Cancelled Order'));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('COD behavior, idempotency replay, and SQL security invariants remain preserved', () => {
  const db = createInMemoryPaymentDb();

  // COD order retains COD fee (+49), cod_pending status, and immediate admin alert
  const codOrder = db.createOrder({
    orderId: '99999999-9999-4999-8999-999999999999',
    paymentMethod: 'cod',
    totalAmount: 2000,
    idempotencyKey: 'idem-cod-1',
    qty: 1,
  });
  assert.equal(codOrder.total_amount, 2049);
  assert.equal(codOrder.payment_status, 'cod_pending');
  assert.ok(db.state.admin_notifications.some((n) => n.title === 'New Customer Order' && n.entity_id === codOrder.order_id));

  // Idempotency replay returns original order without duplicating inventory deduction
  const replay = db.createOrder({
    orderId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    paymentMethod: 'cod',
    totalAmount: 2000,
    idempotencyKey: 'idem-cod-1',
    qty: 1,
  });
  assert.equal(replay.idempotent_replay, true);
  assert.equal(replay.order_id, codOrder.order_id);
  assert.equal(db.state.inventory.get('11111111-1111-4111-8111-111111111111').quantity, 9);

  // Static audit of phase5_razorpay_payment_migration.sql SQL security guarantees
  const sql = fs.readFileSync(path.join(PROJECT_ROOT, 'phase5_razorpay_payment_migration.sql'), 'utf8');
  assert.doesNotMatch(sql, /register_razorpay_webhook_event/);
  assert.match(sql, /CONSTRAINT uq_payment_webhook_events_gateway_event UNIQUE \(gateway, event_id\)/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.record_razorpay_payment_capture[\s\S]*?FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.record_razorpay_payment_capture[\s\S]*?TO service_role;/);
});

test('Frontend checkout helper clears cart only on verified capture/COD and ignores modal dismissal as failure', async () => {
  // Cart clearing invariants
  assert.equal(shouldClearCartAfterOrderSubmission({ paymentMethod: 'cod', paymentStatus: 'cod_pending' }), true);
  assert.equal(shouldClearCartAfterOrderSubmission({ paymentMethod: 'razorpay', paymentStatus: 'pending', verificationOk: false }), false);
  assert.equal(shouldClearCartAfterOrderSubmission({ paymentMethod: 'razorpay', paymentStatus: 'captured', verificationOk: true }), true);

  // Payment method gating
  assert.equal(
    getCheckoutPaymentFlowState({ paymentMethod: 'razorpay', config: { razorpay_enabled: true } }).supported,
    true
  );
  assert.equal(
    getCheckoutPaymentFlowState({ paymentMethod: 'razorpay', config: { razorpay_enabled: false } }).supported,
    false
  );
  assert.equal(
    getCheckoutPaymentFlowState({ paymentMethod: 'cod', config: { cod_enabled: true, shipping_configured: true }, matchingRate: { cod_supported: true } }).supported,
    true
  );

  // Test modal dismissal flow via launchRazorpayOrderCheckout
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  let capturedCount = 0;
  let pendingMsg = '';
  let failedMsg = '';

  globalThis.document = { querySelector: () => null, createElement: () => ({}), body: { appendChild: () => {} } };
  globalThis.window = {
    Razorpay: class MockRazorpay {
      constructor(opts) {
        this.opts = opts;
      }
      on() {}
      open() {
        // Simulate customer dismissing modal -> must call onPending, NOT onFailed
        this.opts.modal.ondismiss();
      }
    },
  };

  try {
    const mockSupabase = {
      functions: {
        invoke: async (fn) => {
          if (fn === 'create-razorpay-order') {
            return {
              data: {
                ok: true,
                key_id: 'rzp_test_mock',
                razorpay_order_id: 'order_MOCK1',
                amount_paise: 199900,
                currency: 'INR',
                order_id: '55555555-5555-4555-8555-555555555555',
                order_number: 'SS-TEST-1',
              },
              error: null,
            };
          }
          return { data: null, error: null };
        },
      },
    };

    await launchRazorpayOrderCheckout({
      supabase: mockSupabase,
      orderId: '55555555-5555-4555-8555-555555555555',
      onCaptured: () => {
        capturedCount += 1;
      },
      onPending: (msg) => {
        pendingMsg = msg;
      },
      onFailed: (msg) => {
        failedMsg = msg;
      },
    });

    assert.equal(capturedCount, 0);
    assert.equal(failedMsg, '');
    assert.match(pendingMsg, /pending payment/i);
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('create-razorpay-order Edge Function enforces Test Mode key, DB total paise conversion, and reuse safety', async () => {
  const db = createInMemoryPaymentDb();
  const order = db.createOrder({ totalAmount: 3199.5 });

  // Live mode key MUST be rejected
  const liveHandler = await buildEdgeHandler('create-razorpay-order', {
    env: {
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
      RAZORPAY_KEY_ID: 'rzp_live_forbidden',
      RAZORPAY_KEY_SECRET: 'sec',
    },
    supabaseFactory: (_url, key) => db.makeSupabaseClient(key),
  });
  const liveRes = await liveHandler(
    new Request('https://fn.test/create', {
      method: 'POST',
      headers: { Authorization: 'Bearer customer-jwt', 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_id: order.order_id }),
    })
  );
  assert.equal(liveRes.status, 500);

  // Test mode key creates Razorpay order in integer paise from DB total_amount
  const testHandler = await buildEdgeHandler('create-razorpay-order', {
    env: {
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
      RAZORPAY_KEY_ID: 'rzp_test_allowed',
      RAZORPAY_KEY_SECRET: 'sec_test',
    },
    supabaseFactory: (_url, key) => db.makeSupabaseClient(key),
  });

  const origFetch = globalThis.fetch;
  let capturedRequestBody = null;
  globalThis.fetch = async (_url, init) => {
    capturedRequestBody = init?.body ? JSON.parse(String(init.body)) : null;
    return new Response(
      JSON.stringify({ id: 'order_RPZ_CREATED_1', amount: 319950, currency: 'INR', receipt: order.order_number, status: 'created' }),
      { status: 200 }
    );
  };

  try {
    const createRes = await testHandler(
      new Request('https://fn.test/create', {
        method: 'POST',
        headers: { Authorization: 'Bearer customer-jwt', 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: order.order_id }),
      })
    );
    assert.equal(createRes.status, 200);
    const body1 = await createRes.json();
    assert.equal(capturedRequestBody.amount, 319950);
    assert.equal(body1.amount_paise, 319950);
    assert.equal(body1.razorpay_order_id, 'order_RPZ_CREATED_1');
    assert.equal(body1.key_id, 'rzp_test_allowed');

    // Second call while still pending reuses registered gateway order without creating duplicate Razorpay order
    globalThis.fetch = async () => new Response(JSON.stringify({ items: [] }), { status: 200 });
    const reuseRes = await testHandler(
      new Request('https://fn.test/create', {
        method: 'POST',
        headers: { Authorization: 'Bearer customer-jwt', 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: order.order_id }),
      })
    );
    assert.equal(reuseRes.status, 200);
    const body2 = await reuseRes.json();
    assert.equal(body2.reused, true);
    assert.equal(body2.razorpay_order_id, 'order_RPZ_CREATED_1');
  } finally {
    globalThis.fetch = origFetch;
  }
});
