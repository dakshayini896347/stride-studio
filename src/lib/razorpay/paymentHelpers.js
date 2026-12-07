const RAZORPAY_CHECKOUT_SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
const DECIMAL_INR_RE = /^\d+(\.\d{1,2})?$/;

export function inrToPaise(amountInr) {
  if (typeof amountInr === 'number') {
    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      throw new Error('Order amount must be a positive INR value.');
    }
    const paise = Math.round((amountInr + Number.EPSILON) * 100);
    if (paise < 100) {
      throw new Error('Razorpay requires a minimum order amount of INR 1.00.');
    }
    return paise;
  }

  const trimmed = String(amountInr ?? '').trim();
  if (!DECIMAL_INR_RE.test(trimmed)) {
    throw new Error('Order amount must be a valid INR decimal.');
  }

  const [whole, frac = ''] = trimmed.split('.');
  const paise = Number(whole) * 100 + Number(`${frac}00`.slice(0, 2));
  if (!Number.isSafeInteger(paise) || paise < 100) {
    throw new Error('Razorpay requires a minimum order amount of INR 1.00.');
  }
  return paise;
}

export function paiseToInr(paise) {
  const num = Number(paise);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('Paise amount must be a non-negative number.');
  }
  return Math.round(num) / 100;
}

export function isTestModeKeyId(keyId) {
  return typeof keyId === 'string' && keyId.trim().startsWith('rzp_test_');
}

export function getCheckoutPaymentFlowState({
  paymentMethod,
  config = {},
  matchingRate = null,
}) {
  if (paymentMethod === 'razorpay') {
    if (!config.razorpay_enabled) {
      return {
        supported: false,
        reason: 'Razorpay online payments are currently disabled in Store Settings.',
      };
    }
    return { supported: true, reason: null };
  }

  if (!config.cod_enabled) {
    return {
      supported: false,
      reason: 'Cash on Delivery (COD) is currently disabled in Store Settings.',
    };
  }

  if (config.shipping_configured && matchingRate && !matchingRate.cod_supported) {
    return {
      supported: false,
      reason: 'Cash on Delivery is not supported for the selected delivery zone.',
    };
  }

  return { supported: true, reason: null };
}

export function shouldClearCartAfterOrderSubmission({
  paymentMethod,
  paymentStatus,
  verificationOk = false,
}) {
  if (paymentMethod === 'cod') {
    return paymentStatus === 'cod_pending' || paymentStatus === 'cod_collected';
  }
  if (paymentMethod === 'razorpay') {
    return verificationOk && paymentStatus === 'captured';
  }
  return false;
}

export function loadRazorpayCheckoutScript() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }

  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(window.Razorpay);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_CHECKOUT_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => {
        if (typeof window.Razorpay === 'function') resolve(window.Razorpay);
        else reject(new Error('Razorpay Checkout SDK failed to initialize.'));
      });
      existing.addEventListener('error', () => {
        reject(new Error('Failed to load Razorpay Checkout SDK.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_SRC;
    script.async = true;
    script.onload = () => {
      if (typeof window.Razorpay === 'function') {
        resolve(window.Razorpay);
      } else {
        reject(new Error('Razorpay Checkout SDK loaded without exposing Razorpay constructor.'));
      }
    };
    script.onerror = () => {
      reject(new Error('Unable to load Razorpay Checkout script. Check your internet connection.'));
    };
    document.body.appendChild(script);
  });
}

export async function extractEdgeFunctionError(error, fallback = 'Payment service request failed.') {
  if (!error) return fallback;
  try {
    if (error.context && typeof error.context.json === 'function') {
      const errBody = await error.context.json();
      if (errBody?.error) return String(errBody.error);
    }
  } catch {
    // Ignore non-JSON error responses
  }
  return error.message || fallback;
}

export async function checkRazorpayOrderStatus({ supabase, orderId }) {
  const { data, error } = await supabase.functions.invoke('verify-razorpay-payment', {
    body: {
      action: 'check_status',
      order_id: orderId,
    },
  });
  if (error) {
    throw new Error(await extractEdgeFunctionError(error, 'Unable to verify payment status.'));
  }
  return data;
}

export async function launchRazorpayOrderCheckout({
  supabase,
  orderId,
  forceNewAttempt = false,
  onInitializing,
  onOpening,
  onVerifying,
  onCaptured,
  onPending,
  onFailed,
  onExpiredOrCancelled,
}) {
  onInitializing?.();

  const { data: orderRes, error: createErr } = await supabase.functions.invoke(
    'create-razorpay-order',
    {
      body: {
        order_id: orderId,
        force_new_attempt: Boolean(forceNewAttempt),
      },
    }
  );

  if (createErr) {
    let parsedErr = null;
    try {
      if (createErr.context && typeof createErr.context.json === 'function') {
        parsedErr = await createErr.context.json();
      }
    } catch {
      // Ignore parse errors
    }
    const msg = parsedErr?.error || createErr.message || 'Unable to start Razorpay checkout.';
    if (parsedErr?.expired_or_cancelled) {
      onExpiredOrCancelled?.(msg);
      return;
    }
    onFailed?.(msg);
    return;
  }

  if (orderRes?.already_paid) {
    onCaptured?.(orderRes);
    return;
  }

  if (!orderRes?.ok || !orderRes?.razorpay_order_id || !isTestModeKeyId(orderRes?.key_id)) {
    onFailed?.(
      orderRes?.error || 'Server did not return a valid Razorpay Test Mode checkout session.'
    );
    return;
  }

  let RazorpayCtor;
  try {
    RazorpayCtor = await loadRazorpayCheckoutScript();
  } catch (err) {
    onFailed?.(err instanceof Error ? err.message : 'Unable to load Razorpay Checkout.');
    return;
  }

  onOpening?.(orderRes);

  let settled = false;

  const rzp = new RazorpayCtor({
    key: orderRes.key_id,
    amount: orderRes.amount_paise,
    currency: orderRes.currency || 'INR',
    name: orderRes.store_name || 'STRIDE STUDIO',
    description: `Order ${orderRes.order_number} (Test Mode)`,
    order_id: orderRes.razorpay_order_id,
    prefill: orderRes.prefill || {},
    notes: {
      order_number: orderRes.order_number,
      order_id: orderRes.order_id,
    },
    theme: {
      color: '#F97316',
    },
    handler: async (rzpResponse) => {
      settled = true;
      onVerifying?.();
      try {
        const { data: verifyData, error: verifyErr } = await supabase.functions.invoke(
          'verify-razorpay-payment',
          {
            body: {
              action: 'verify',
              order_id: orderRes.order_id,
              razorpay_order_id: rzpResponse.razorpay_order_id,
              razorpay_payment_id: rzpResponse.razorpay_payment_id,
              razorpay_signature: rzpResponse.razorpay_signature,
            },
          }
        );

        if (verifyErr) {
          const msg = await extractEdgeFunctionError(
            verifyErr,
            'Payment verification failed on server.'
          );
          onFailed?.(msg);
          return;
        }

        if (verifyData?.status === 'captured' || verifyData?.payment_status === 'captured') {
          onCaptured?.(verifyData);
        } else if (verifyData?.status === 'pending') {
          onPending?.(
            verifyData.message ||
              'Payment is authorized and waiting for final confirmation from Razorpay.'
          );
        } else {
          onFailed?.(verifyData?.error || 'Payment could not be verified as captured.');
        }
      } catch (err) {
        onFailed?.(err instanceof Error ? err.message : 'Payment verification failed.');
      }
    },
    modal: {
      ondismiss: () => {
        if (settled) return;
        // Never treat checkout modal dismissal alone as payment failure/cancellation
        onPending?.(
          'Payment window closed before completion. Your order remains saved as pending payment so you can resume or check payment status.'
        );
      },
    },
  });

  if (typeof rzp.on === 'function') {
    rzp.on('payment.failed', async (failEvent) => {
      settled = true;
      const reason =
        failEvent?.error?.description ||
        failEvent?.error?.reason ||
        'Payment failed during Razorpay Test Mode checkout.';
      try {
        const { data: failRes } = await supabase.functions.invoke('verify-razorpay-payment', {
          body: {
            action: 'record_failure',
            order_id: orderRes.order_id,
            razorpay_order_id:
              failEvent?.error?.metadata?.order_id || orderRes.razorpay_order_id,
            razorpay_payment_id: failEvent?.error?.metadata?.payment_id || null,
            reason,
          },
        });
        if (failRes?.recovered_capture) {
          onCaptured?.(failRes);
          return;
        }
      } catch {
        // Non-blocking: UI still shows retryable failure state
      }
      onFailed?.(reason);
    });
  }

  rzp.open();
}
