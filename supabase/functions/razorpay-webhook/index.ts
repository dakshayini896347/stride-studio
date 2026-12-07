import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  buildCorsHeaders,
  jsonResponse,
  paiseToInr,
  verifyRazorpayWebhookSignature,
} from '../_shared/razorpay.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, 405, { ok: false, error: 'Method not allowed.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const webhookSecret = (Deno.env.get('RAZORPAY_WEBHOOK_SECRET') || '').trim();

  if (!supabaseUrl || !serviceRoleKey || !webhookSecret) {
    return jsonResponse(req, 500, {
      ok: false,
      error: 'Razorpay webhook service is not configured on the server.',
    });
  }

  // Strictly read the raw request body BEFORE JSON parsing for HMAC validation
  const rawBody = await req.text();
  const signatureHeader = req.headers.get('x-razorpay-signature');
  const validSignature = await verifyRazorpayWebhookSignature({
    rawBody,
    signatureHeader,
    webhookSecret,
  });

  if (!validSignature) {
    return jsonResponse(req, 401, {
      ok: false,
      error: 'Invalid Razorpay webhook signature.',
    });
  }

  let eventPayload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse(req, 400, { ok: false, error: 'Invalid webhook payload object.' });
    }
    eventPayload = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse(req, 400, { ok: false, error: 'Malformed webhook JSON body.' });
  }

  const eventType = typeof eventPayload.event === 'string' ? eventPayload.event.trim() : '';
  const headerEventId = (req.headers.get('x-razorpay-event-id') || '').trim();
  const bodyEventId = typeof eventPayload.id === 'string' ? eventPayload.id.trim() : '';
  const eventId = headerEventId || bodyEventId || null;

  const payloadSection = (eventPayload.payload || {}) as Record<string, Record<string, Record<string, unknown>>>;
  const paymentEntity = payloadSection?.payment?.entity || {};
  const orderEntity = payloadSection?.order?.entity || {};
  const refundEntity = payloadSection?.refund?.entity || {};

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    const gatewayOrderId = String(paymentEntity.order_id || orderEntity.id || '').trim();
    const gatewayPaymentId = String(paymentEntity.id || '').trim();
    const currency = String(paymentEntity.currency || orderEntity.currency || 'INR').toUpperCase();
    const rawAmount = paymentEntity.amount ?? orderEntity.amount_paid;
    const capturedAmountInr =
      typeof rawAmount === 'number' && rawAmount > 0 ? paiseToInr(rawAmount) : null;

    if (!gatewayOrderId || !gatewayPaymentId || capturedAmountInr === null || currency !== 'INR') {
      return jsonResponse(req, 400, {
        ok: false,
        error: 'Incomplete or unsupported Razorpay capture webhook payload.',
      });
    }

    const { data, error } = await serviceClient.rpc('record_razorpay_payment_capture', {
      p_order_id: null,
      p_gateway_order_id: gatewayOrderId,
      p_gateway_payment_id: gatewayPaymentId,
      p_gateway_signature: null,
      p_method_detail:
        typeof paymentEntity.method === 'string' ? paymentEntity.method : null,
      p_captured_amount: capturedAmountInr,
      p_webhook_event_id: eventId,
      p_source: 'razorpay_webhook',
      p_metadata: {
        webhook_event: eventType,
        razorpay_status: paymentEntity.status || null,
      },
    });

    if (error) {
      return jsonResponse(req, 409, { ok: false, error: error.message });
    }

    return jsonResponse(req, 200, { ok: true, result: data });
  }

  if (eventType === 'payment.failed') {
    const gatewayOrderId = String(paymentEntity.order_id || '').trim() || null;
    const gatewayPaymentId = String(paymentEntity.id || '').trim() || null;
    const failureReason =
      String(
        paymentEntity.error_description ||
          paymentEntity.error_reason ||
          'Payment failed via Razorpay webhook.'
      ).trim();

    if (!gatewayOrderId) {
      return jsonResponse(req, 400, {
        ok: false,
        error: 'Missing gateway_order_id on payment.failed webhook.',
      });
    }

    const { data, error } = await serviceClient.rpc('record_razorpay_payment_failure', {
      p_order_id: null,
      p_gateway_order_id: gatewayOrderId,
      p_gateway_payment_id: gatewayPaymentId,
      p_failure_reason: failureReason,
      p_cancel_and_restore: false,
      p_allow_pre_gateway_cancel: false,
      p_require_expired: false,
      p_webhook_event_id: eventId,
      p_source: 'razorpay_webhook',
      p_metadata: {
        webhook_event: eventType,
        error_code: paymentEntity.error_code || null,
      },
    });

    if (error) {
      return jsonResponse(req, 409, { ok: false, error: error.message });
    }

    return jsonResponse(req, 200, { ok: true, result: data });
  }

  if (eventType === 'refund.processed') {
    const gatewayPaymentId = String(refundEntity.payment_id || paymentEntity.id || '').trim();
    const gatewayOrderId = String(paymentEntity.order_id || '').trim() || null;
    const refundId = String(refundEntity.id || '').trim() || null;
    const refundAmountPaise =
      typeof refundEntity.amount === 'number' && refundEntity.amount > 0
        ? refundEntity.amount
        : null;
    const totalRefundedPaise =
      typeof paymentEntity.amount_refunded === 'number' && paymentEntity.amount_refunded > 0
        ? paymentEntity.amount_refunded
        : null;

    if (!gatewayPaymentId || (refundAmountPaise === null && totalRefundedPaise === null)) {
      return jsonResponse(req, 400, {
        ok: false,
        error: 'Missing payment or refund amount fields in refund.processed webhook.',
      });
    }

    const { data, error } = await serviceClient.rpc('record_razorpay_refund', {
      p_gateway_payment_id: gatewayPaymentId,
      p_refund_id: refundId,
      p_refund_amount: refundAmountPaise !== null ? paiseToInr(refundAmountPaise) : null,
      p_total_refunded: totalRefundedPaise !== null ? paiseToInr(totalRefundedPaise) : null,
      p_gateway_order_id: gatewayOrderId,
      p_webhook_event_id: eventId,
      p_metadata: {
        webhook_event: eventType,
        refund_status: refundEntity.status || 'processed',
      },
    });

    if (error) {
      return jsonResponse(req, 409, { ok: false, error: error.message });
    }

    return jsonResponse(req, 200, { ok: true, result: data });
  }

  return jsonResponse(req, 200, {
    ok: true,
    ignored: true,
    event: eventType || 'unknown',
  });
});
