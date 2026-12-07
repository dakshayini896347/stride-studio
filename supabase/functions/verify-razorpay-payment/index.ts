import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  buildCorsHeaders,
  getRazorpayTestCredentials,
  inrToPaise,
  jsonResponse,
  paiseToInr,
  razorpayApiRequest,
  verifyRazorpayCheckoutSignature,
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
      error: 'Payment verification service is not configured on the server.',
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

  const action = typeof body.action === 'string' ? body.action.trim() : 'verify';
  const orderId = typeof body.order_id === 'string' ? body.order_id.trim() : '';

  if (!UUID_RE.test(orderId)) {
    return jsonResponse(req, 400, { ok: false, error: 'Valid order_id is required.' });
  }

  const { data: order, error: orderErr } = await serviceClient
    .from('orders')
    .select('id, order_number, user_id, payment_method, payment_status, fulfillment_status, total_amount, currency')
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr || !order) {
    return jsonResponse(req, 404, { ok: false, error: 'Order not found.' });
  }
  if (order.user_id !== callerId) {
    return jsonResponse(req, 403, { ok: false, error: 'You do not have access to this order.' });
  }
  if (order.payment_method !== 'razorpay') {
    return jsonResponse(req, 400, { ok: false, error: 'Order is not a Razorpay order.' });
  }

  const expectedPaise = inrToPaise(order.total_amount);
  const expectedCurrency = String(order.currency || 'INR').toUpperCase();

  // --------------------------------------------------------------------------
  // ACTION: CHECK_STATUS (safe status refresh for pending/async payments)
  // --------------------------------------------------------------------------
  if (action === 'check_status') {
    if (order.payment_status === 'captured' || order.payment_status === 'refunded') {
      return jsonResponse(req, 200, {
        ok: true,
        order_id: order.id,
        order_number: order.order_number,
        payment_status: order.payment_status,
        fulfillment_status: order.fulfillment_status,
      });
    }

    const { data: attempts } = await serviceClient
      .from('payments')
      .select('gateway_order_id')
      .eq('order_id', order.id)
      .eq('gateway', 'razorpay')
      .not('gateway_order_id', 'is', null)
      .order('attempt_number', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(5);

    for (const attempt of attempts || []) {
      if (!attempt.gateway_order_id) continue;
      const rzpRes = await razorpayApiRequest<{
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
        path: `/orders/${encodeURIComponent(attempt.gateway_order_id)}/payments`,
        method: 'GET',
      });

      const captured = rzpRes.ok
        ? (rzpRes.data.items || []).find(
            (p) =>
              p.status === 'captured' &&
              p.order_id === attempt.gateway_order_id &&
              Number(p.amount) === expectedPaise &&
              String(p.currency || '').toUpperCase() === expectedCurrency
          )
        : undefined;

      if (captured) {
        const { data: capRes, error: capErr } = await serviceClient.rpc(
          'record_razorpay_payment_capture',
          {
            p_order_id: order.id,
            p_gateway_order_id: attempt.gateway_order_id,
            p_gateway_payment_id: captured.id,
            p_method_detail: captured.method || null,
            p_captured_amount: paiseToInr(captured.amount),
            p_source: 'verify_check_status',
            p_metadata: { razorpay_status: captured.status },
          }
        );

        if (capErr) {
          return jsonResponse(req, 409, { ok: false, error: capErr.message });
        }

        return jsonResponse(req, 200, {
          ok: true,
          order_id: order.id,
          order_number: order.order_number,
          payment_status: capRes?.payment_status || 'captured',
          fulfillment_status: capRes?.fulfillment_status || order.fulfillment_status,
          late_after_cancel: Boolean(capRes?.late_after_cancel),
        });
      }
    }

    return jsonResponse(req, 200, {
      ok: true,
      order_id: order.id,
      order_number: order.order_number,
      payment_status: order.payment_status,
      fulfillment_status: order.fulfillment_status,
    });
  }

  // --------------------------------------------------------------------------
  // ACTION: RECORD_FAILURE (explicit Razorpay payment.failed event; never modal cancel alone)
  // --------------------------------------------------------------------------
  if (action === 'record_failure') {
    const gwOrderId =
      typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const gwPaymentId =
      typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 300)
        : 'Payment failed during Razorpay checkout.';

    if (!gwOrderId) {
      return jsonResponse(req, 400, {
        ok: false,
        error: 'razorpay_order_id is required to record payment failure.',
      });
    }

    // Confirm with Razorpay server-side first so we never fail an actually captured order
    const rzpRes = await razorpayApiRequest<{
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
      path: `/orders/${encodeURIComponent(gwOrderId)}/payments`,
      method: 'GET',
    });

    const captured = rzpRes.ok
      ? (rzpRes.data.items || []).find(
          (p) =>
            p.status === 'captured' &&
            p.order_id === gwOrderId &&
            Number(p.amount) === expectedPaise &&
            String(p.currency || '').toUpperCase() === expectedCurrency
        )
      : undefined;

    if (captured) {
      const { data: capRes, error: capErr } = await serviceClient.rpc(
        'record_razorpay_payment_capture',
        {
          p_order_id: order.id,
          p_gateway_order_id: gwOrderId,
          p_gateway_payment_id: captured.id,
          p_method_detail: captured.method || null,
          p_captured_amount: paiseToInr(captured.amount),
          p_source: 'verify_failure_reconcile',
          p_metadata: { razorpay_status: captured.status },
        }
      );

      if (capErr) {
        return jsonResponse(req, 409, { ok: false, error: capErr.message });
      }

      return jsonResponse(req, 200, {
        ok: true,
        payment_status: capRes?.payment_status || 'captured',
        fulfillment_status: capRes?.fulfillment_status || order.fulfillment_status,
        recovered_capture: true,
      });
    }

    const { data: failRes, error: failErr } = await serviceClient.rpc(
      'record_razorpay_payment_failure',
      {
        p_order_id: order.id,
        p_gateway_order_id: gwOrderId,
        p_gateway_payment_id: gwPaymentId || null,
        p_failure_reason: reason,
        p_cancel_and_restore: false,
        p_allow_pre_gateway_cancel: false,
        p_require_expired: false,
        p_source: 'checkout_failed_event',
        p_metadata: {},
      }
    );

    if (failErr) {
      return jsonResponse(req, 409, { ok: false, error: failErr.message });
    }

    return jsonResponse(req, 200, {
      ok: true,
      payment_status: failRes?.payment_status || 'failed',
      fulfillment_status: failRes?.fulfillment_status || order.fulfillment_status,
      ignored_already_paid: Boolean(failRes?.ignored_already_paid),
      stale_attempt_ignored: Boolean(failRes?.stale_attempt_ignored),
    });
  }

  // --------------------------------------------------------------------------
  // ACTION: VERIFY (default — verify Checkout HMAC signature + Razorpay payment API)
  // --------------------------------------------------------------------------
  const razorpayOrderId =
    typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
  const razorpayPaymentId =
    typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
  const razorpaySignature =
    typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return jsonResponse(req, 400, {
      ok: false,
      error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
    });
  }

  const signatureValid = await verifyRazorpayCheckoutSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    keySecret: creds.keySecret,
  });

  if (!signatureValid) {
    return jsonResponse(req, 400, {
      ok: false,
      error: 'Razorpay checkout signature verification failed.',
    });
  }

  // Verify the payment object directly from Razorpay API (never trust frontend flags/amounts)
  const rzpPayment = await razorpayApiRequest<{
    id: string;
    order_id: string;
    amount: number;
    currency: string;
    status: string;
    method?: string;
    error_description?: string;
    error_reason?: string;
  }>({
    keyId: creds.keyId,
    keySecret: creds.keySecret,
    path: `/payments/${encodeURIComponent(razorpayPaymentId)}`,
    method: 'GET',
  });

  if (!rzpPayment.ok || !rzpPayment.data?.id) {
    return jsonResponse(req, 502, {
      ok: false,
      error: 'Unable to confirm payment status with Razorpay gateway.',
    });
  }

  if (rzpPayment.data.order_id !== razorpayOrderId) {
    return jsonResponse(req, 400, {
      ok: false,
      error: 'Razorpay payment does not belong to the expected gateway order.',
    });
  }

  if (String(rzpPayment.data.currency || '').toUpperCase() !== expectedCurrency) {
    return jsonResponse(req, 400, {
      ok: false,
      error: 'Razorpay payment currency mismatch.',
    });
  }

  if (Number(rzpPayment.data.amount) !== expectedPaise) {
    return jsonResponse(req, 400, {
      ok: false,
      error: 'Razorpay payment amount does not match the authoritative order total.',
    });
  }

  if (rzpPayment.data.status === 'captured') {
    const { data: capRes, error: capErr } = await serviceClient.rpc(
      'record_razorpay_payment_capture',
      {
        p_order_id: order.id,
        p_gateway_order_id: razorpayOrderId,
        p_gateway_payment_id: razorpayPaymentId,
        p_gateway_signature: razorpaySignature,
        p_method_detail: rzpPayment.data.method || null,
        p_captured_amount: paiseToInr(rzpPayment.data.amount),
        p_source: 'verify_edge_fn',
        p_metadata: {
          razorpay_status: rzpPayment.data.status,
          razorpay_method: rzpPayment.data.method || null,
        },
      }
    );

    if (capErr) {
      return jsonResponse(req, 409, {
        ok: false,
        error: capErr.message || 'Unable to record verified payment capture.',
      });
    }

    return jsonResponse(req, 200, {
      ok: true,
      status: 'captured',
      already_captured: Boolean(capRes?.already_captured),
      late_after_cancel: Boolean(capRes?.late_after_cancel),
      order_id: order.id,
      order_number: order.order_number,
      payment_status: capRes?.payment_status || 'captured',
      fulfillment_status: capRes?.fulfillment_status || order.fulfillment_status,
    });
  }

  if (rzpPayment.data.status === 'authorized' || rzpPayment.data.status === 'created') {
    return jsonResponse(req, 202, {
      ok: true,
      status: 'pending',
      gateway_status: rzpPayment.data.status,
      order_id: order.id,
      order_number: order.order_number,
      payment_status: order.payment_status,
      message: 'Payment is authorized and awaiting capture confirmation from Razorpay.',
    });
  }

  // Payment status is failed or refunded prematurely at gateway
  const failReason =
    rzpPayment.data.error_description ||
    rzpPayment.data.error_reason ||
    `Payment status is ${rzpPayment.data.status}.`;

  await serviceClient.rpc('record_razorpay_payment_failure', {
    p_order_id: order.id,
    p_gateway_order_id: razorpayOrderId,
    p_gateway_payment_id: razorpayPaymentId,
    p_failure_reason: failReason,
    p_cancel_and_restore: false,
    p_allow_pre_gateway_cancel: false,
    p_require_expired: false,
    p_source: 'verify_edge_fn',
    p_metadata: { razorpay_status: rzpPayment.data.status },
  });

  return jsonResponse(req, 400, {
    ok: false,
    status: 'failed',
    error: failReason,
    order_id: order.id,
    order_number: order.order_number,
  });
});
