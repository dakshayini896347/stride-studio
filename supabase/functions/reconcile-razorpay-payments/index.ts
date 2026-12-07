import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  buildCorsHeaders,
  getRazorpayTestCredentials,
  inrToPaise,
  jsonResponse,
  paiseToInr,
  razorpayApiRequest,
  timingSafeEqualText,
} from '../_shared/razorpay.ts';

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
  const reconcileSecret = (Deno.env.get('RECONCILE_CRON_SECRET') || '').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(req, 500, {
      ok: false,
      error: 'Reconciliation service is not configured on the server.',
    });
  }

  const creds = getRazorpayTestCredentials();
  if (creds.error) {
    return jsonResponse(req, 500, { ok: false, error: creds.error });
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Authorize via dedicated server cron secret OR active administrator JWT
  const suppliedCronSecret = (req.headers.get('x-reconcile-secret') || '').trim();
  let authorized = false;

  if (reconcileSecret && suppliedCronSecret && timingSafeEqualText(reconcileSecret, suppliedCronSecret)) {
    authorized = true;
  } else if (anonKey) {
    const authHeader = req.headers.get('Authorization') || '';
    const accessToken = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
    if (accessToken) {
      const callerClient = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: userData } = await callerClient.auth.getUser(accessToken);
      if (userData?.user?.id) {
        const { data: profile } = await serviceClient
          .from('profiles')
          .select('role, is_active')
          .eq('id', userData.user.id)
          .maybeSingle();
        if (profile?.role === 'admin' && profile.is_active === true) {
          authorized = true;
        }
      }
    }
  }

  if (!authorized) {
    return jsonResponse(req, 401, {
      ok: false,
      error: 'Administrator or server reconciliation authorization is required.',
    });
  }

  let limit = 25;
  try {
    const body = await req.json();
    if (body && typeof body.limit === 'number' && body.limit >= 1 && body.limit <= 100) {
      limit = Math.floor(body.limit);
    }
  } catch {
    // Empty body is valid for scheduled triggers
  }

  const { data: candidates, error: listErr } = await serviceClient.rpc(
    'list_expired_unpaid_razorpay_orders',
    { p_limit: limit }
  );

  if (listErr) {
    return jsonResponse(req, 500, { ok: false, error: listErr.message });
  }

  let captured = 0;
  let cancelledAndRestored = 0;
  let skipped = 0;
  const errors: Array<{ order_id: string; message: string }> = [];

  for (const row of candidates || []) {
    try {
      const { data: orderRow } = await serviceClient
        .from('orders')
        .select('id, total_amount, currency')
        .eq('id', row.order_id)
        .maybeSingle();

      if (!orderRow) {
        skipped += 1;
        continue;
      }

      const expectedPaise = inrToPaise(orderRow.total_amount);
      const expectedCurrency = String(orderRow.currency || 'INR').toUpperCase();
      const gwOrderIds: string[] = Array.isArray(row.gateway_order_ids)
        ? row.gateway_order_ids.filter(Boolean)
        : [];

      let capturedMatch: {
        gatewayOrderId: string;
        paymentId: string;
        method?: string;
        amountPaise: number;
      } | null = null;
      let gatewayLookupFailed = false;

      for (const gwOrderId of gwOrderIds) {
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

        if (!rzpRes.ok) {
          gatewayLookupFailed = true;
          break;
        }

        const hit = (rzpRes.data.items || []).find(
          (p) =>
            (p.status === 'captured' || p.status === 'authorized') &&
            p.order_id === gwOrderId &&
            Number(p.amount) === expectedPaise &&
            String(p.currency || '').toUpperCase() === expectedCurrency
        );

        if (hit) {
          if (hit.status === 'captured') {
            capturedMatch = {
              gatewayOrderId: gwOrderId,
              paymentId: hit.id,
              method: hit.method,
              amountPaise: hit.amount,
            };
          } else {
            // Authorized async payment still settling — never release inventory prematurely
            gatewayLookupFailed = true;
          }
          break;
        }
      }

      if (capturedMatch) {
        const { error: capErr } = await serviceClient.rpc('record_razorpay_payment_capture', {
          p_order_id: row.order_id,
          p_gateway_order_id: capturedMatch.gatewayOrderId,
          p_gateway_payment_id: capturedMatch.paymentId,
          p_method_detail: capturedMatch.method || null,
          p_captured_amount: paiseToInr(capturedMatch.amountPaise),
          p_source: 'expiry_reconciler',
          p_metadata: { recovered_before_expiry: true },
        });
        if (capErr) throw capErr;
        captured += 1;
        continue;
      }

      if (gatewayLookupFailed) {
        skipped += 1;
        continue;
      }

      const { data: failRes, error: failErr } = await serviceClient.rpc(
        'record_razorpay_payment_failure',
        {
          p_order_id: row.order_id,
          p_gateway_order_id: gwOrderIds[0] ?? null,
          p_gateway_payment_id: null,
          p_failure_reason: 'Unpaid Razorpay checkout session expired.',
          p_cancel_and_restore: true,
          p_allow_pre_gateway_cancel: gwOrderIds.length === 0,
          p_require_expired: true,
          p_source: 'expiry_reconciler',
          p_metadata: { checked_gateway_orders: gwOrderIds },
        }
      );

      if (failErr) throw failErr;
      if (failRes?.restored) {
        cancelledAndRestored += 1;
      } else {
        skipped += 1;
      }
    } catch (err) {
      errors.push({
        order_id: String(row.order_id),
        message: err instanceof Error ? err.message : 'Reconciliation failure',
      });
    }
  }

  return jsonResponse(req, 200, {
    ok: true,
    checked: (candidates || []).length,
    captured,
    cancelled_and_restored: cancelledAndRestored,
    skipped,
    errors,
  });
});
