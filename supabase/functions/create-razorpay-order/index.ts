import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  buildCorsHeaders,
  getRazorpayTestCredentials,
  inrToPaise,
  jsonResponse,
  paiseToInr,
  razorpayApiRequest,
} from '../_shared/razorpay.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, 405, { ok: false, error: 'Method not allowed.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const anonKey =
    Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(req, 500, {
      ok: false,
      error: 'Payment service is not configured on the server.',
    });
  }

  const creds = getRazorpayTestCredentials();
  if (creds.error) {
    return jsonResponse(req, 500, { ok: false, error: creds.error });
  }

  const authHeader = req.headers.get('Authorization') || '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const accessToken = bearerMatch?.[1]?.trim() || '';

  if (!accessToken) {
    return jsonResponse(req, 401, { ok: false, error: 'Authentication required.' });
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: authErr } = await callerClient.auth.getUser(accessToken);
  if (authErr || !userData?.user?.id) {
    return jsonResponse(req, 401, { ok: false, error: 'Invalid or expired customer session.' });
  }
  const callerId = userData.user.id;

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse(req, 400, { ok: false, error: 'Invalid JSON request payload.' });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse(req, 400, { ok: false, error: 'Malformed JSON request body.' });
  }

  const orderId = typeof body.order_id === 'string' ? body.order_id.trim() : '';
  const forceNewAttempt = body.force_new_attempt === true;
  if (!UUID_RE.test(orderId)) {
    return jsonResponse(req, 400, { ok: false, error: 'Valid order_id is required.' });
  }

  const { data: settings } = await serviceClient
    .from('store_settings')
    .select('razorpay_enabled, store_name')
    .eq('id', 1)
    .maybeSingle();

  if (!settings?.razorpay_enabled) {
    return jsonResponse(req, 400, {
      ok: false,
      error: 'Razorpay online payments are currently disabled in store settings.',
    });
  }

  const { data: order, error: orderErr } = await serviceClient
    .from('orders')
    .select(
      'id, order_number, user_id, payment_method, payment_status, fulfillment_status, total_amount, currency, shipping_address_snapshot'
    )
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr || !order) {
    return jsonResponse(req, 404, { ok: false, error: 'Order not found.' });
  }

  if (order.user_id !== callerId) {
    return jsonResponse(req, 403, { ok: false, error: 'You do not have access to this order.' });
  }

  if (order.payment_method !== 'razorpay') {
    return jsonResponse(req, 400, { ok: false, error: 'Order is not configured for Razorpay payment.' });
  }

  if (order.payment_status === 'captured' || order.payment_status === 'refunded') {
    return jsonResponse(req, 200, {
      ok: true,
      already_paid: true,
      order_id: order.id,
      order_number: order.order_number,
      payment_status: order.payment_status,
    });
  }

  if (order.fulfillment_status === 'cancelled') {
    return jsonResponse(req, 409, {
      ok: false,
      expired_or_cancelled: true,
      error: 'This unpaid order has expired or been cancelled. Please place a new order.',
    });
  }

  let amountPaise: number;
  try {
    amountPaise = inrToPaise(order.total_amount);
  } catch (err) {
    return jsonResponse(req, 400, {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid order total for Razorpay.',
    });
  }

  const currency = String(order.currency || 'INR').toUpperCase();
  const shippingSnap = (order.shipping_address_snapshot || {}) as Record<string, unknown>;
  const prefill = {
    name: typeof shippingSnap.recipient_name === 'string' ? shippingSnap.recipient_name : '',
    email: userData.user.email || '',
    contact: typeof shippingSnap.phone === 'string' ? shippingSnap.phone : '',
  };

  // Inspect existing Razorpay attempts for this order before creating a new gateway order
  const { data: existingPayments } = await serviceClient
    .from('payments')
    .select('id, gateway_order_id, status, attempt_number')
    .eq('order_id', order.id)
    .eq('gateway', 'razorpay')
    .not('gateway_order_id', 'is', null)
    .order('attempt_number', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(5);

  for (const row of existingPayments || []) {
    if (!row.gateway_order_id) continue;
    const rzpPayments = await razorpayApiRequest<{
      items?: Array<{
        id: string;
        order_id: string;
        amount: number;
        currency: string;
        status: string;
        method?: string;
      }>;
    }>({
      keyId: creds.keyId,
      keySecret: creds.keySecret,
      path: `/orders/${encodeURIComponent(row.gateway_order_id)}/payments`,
      method: 'GET',
    });

    const capturedPayment = rzpPayments.ok
      ? (rzpPayments.data.items || []).find(
          (p) =>
            p.status === 'captured' &&
            p.order_id === row.gateway_order_id &&
            Number(p.amount) === amountPaise &&
            String(p.currency || '').toUpperCase() === currency
        )
      : undefined;

    if (capturedPayment) {
      await serviceClient.rpc('record_razorpay_payment_capture', {
        p_order_id: order.id,
        p_gateway_order_id: row.gateway_order_id,
        p_gateway_payment_id: capturedPayment.id,
        p_method_detail: capturedPayment.method || null,
        p_captured_amount: paiseToInr(capturedPayment.amount),
        p_source: 'create_razorpay_order_reconcile',
        p_metadata: { razorpay_status: capturedPayment.status },
      });

      return jsonResponse(req, 200, {
        ok: true,
        already_paid: true,
        order_id: order.id,
        order_number: order.order_number,
        payment_status: 'captured',
      });
    }
  }

  const latestPending = (existingPayments || []).find((p) => p.status === 'pending' && p.gateway_order_id);
  if (!forceNewAttempt && latestPending?.gateway_order_id) {
    const { data: attachData, error: attachErr } = await serviceClient.rpc(
      'attach_razorpay_gateway_order',
      {
        p_order_id: order.id,
        p_gateway_order_id: latestPending.gateway_order_id,
        p_metadata: { source: 'create_razorpay_order_reuse' },
      }
    );

    if (attachErr) {
      return jsonResponse(req, 409, {
        ok: false,
        error: attachErr.message || 'Unable to reuse pending Razorpay order.',
      });
    }

    return jsonResponse(req, 200, {
      ok: true,
      reused: true,
      key_id: creds.keyId,
      razorpay_order_id: latestPending.gateway_order_id,
      amount_paise: amountPaise,
      currency,
      order_id: order.id,
      order_number: order.order_number,
      store_name: settings.store_name || 'STRIDE STUDIO',
      attempt_number: attachData?.attempt_number ?? latestPending.attempt_number,
      prefill,
    });
  }

  // Create a fresh Razorpay Test Mode order from authoritative DB totals
  const rzpCreate = await razorpayApiRequest<{
    id: string;
    amount: number;
    currency: string;
    receipt: string;
    status: string;
  }>({
    keyId: creds.keyId,
    keySecret: creds.keySecret,
    path: '/orders',
    method: 'POST',
    body: {
      amount: amountPaise,
      currency,
      receipt: order.order_number,
      notes: {
        supabase_order_id: order.id,
        order_number: order.order_number,
        customer_id: callerId,
        environment: 'test_mode',
      },
    },
  });

  if (!rzpCreate.ok || !rzpCreate.data?.id) {
    return jsonResponse(req, 502, {
      ok: false,
      error:
        rzpCreate.data?.error?.description ||
        'Unable to initialize Razorpay Test Mode payment order.',
    });
  }

  const { data: attachRes, error: attachErr } = await serviceClient.rpc(
    'attach_razorpay_gateway_order',
    {
      p_order_id: order.id,
      p_gateway_order_id: rzpCreate.data.id,
      p_metadata: {
        amount_paise: amountPaise,
        currency,
        receipt: rzpCreate.data.receipt || order.order_number,
      },
    }
  );

  if (attachErr || attachRes?.already_paid) {
    return jsonResponse(req, attachRes?.already_paid ? 200 : 409, {
      ok: Boolean(attachRes?.already_paid),
      already_paid: Boolean(attachRes?.already_paid),
      order_id: order.id,
      order_number: order.order_number,
      error: attachErr?.message,
    });
  }

  return jsonResponse(req, 200, {
    ok: true,
    reused: Boolean(attachRes?.reused),
    key_id: creds.keyId,
    razorpay_order_id: rzpCreate.data.id,
    amount_paise: amountPaise,
    currency,
    order_id: order.id,
    order_number: order.order_number,
    store_name: settings.store_name || 'STRIDE STUDIO',
    attempt_number: attachRes?.attempt_number ?? 1,
    prefill,
  });
});
