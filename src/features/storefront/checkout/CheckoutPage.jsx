import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Lock,
  Plus,
  RefreshCw,
  Tag,
} from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import {
  checkRazorpayOrderStatus,
  getCheckoutPaymentFlowState,
  launchRazorpayOrderCheckout,
  shouldClearCartAfterOrderSubmission,
} from '../../../lib/razorpay/paymentHelpers';
import { useAuth } from '../../auth/AuthContext';
import { useCart } from '../cart/CartContext';
import { useStoreConfig } from '../components/StoreConfigContext';
import { useToast } from '../../../hooks/useToast';
import { EmptyState, LoadingState } from '../../../components/States';
import { calculateCartTotals } from '../utils/pricing';
import { COLLEGE_DEMO_TAX_NOTICE } from '../../../utils/orderDocument';
import { formatINR } from '../../../utils/formatters';

function createIdempotencyKey() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile } = useAuth();
  const { items, refreshCartFromDb, clearCart } = useCart();
  const { config, reloadConfig } = useStoreConfig();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [offers, setOffers] = useState([]);
  const [verifiedTaxRatesByClass, setVerifiedTaxRatesByClass] = useState({});

  const [couponInput, setCouponInput] = useState(location.state?.couponCode || '');
  const [couponResult, setCouponResult] = useState(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [customerNotes, setCustomerNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [paymentUiState, setPaymentUiState] = useState('idle');
  const [paymentMessage, setPaymentMessage] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);

  const loadCheckoutData = useCallback(async () => {
    if (!user || !supabase) return;
    setLoading(true);
    try {
      await Promise.all([refreshCartFromDb(), reloadConfig()]);

      const [addrRes, offerRes, taxRes] = await Promise.all([
        supabase
          .from('customer_addresses')
          .select('*')
          .eq('user_id', user.id)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.rpc('get_public_active_offers'),
        supabase
          .from('tax_rates')
          .select('tax_class_id, gst_rate, cgst_rate, sgst_rate, igst_rate, effective_from')
          .eq('is_active', true)
          .eq('is_verified', true)
          .order('effective_from', { ascending: false }),
      ]);

      const addrList = addrRes.data || [];
      setAddresses(addrList);
      if (addrList.length > 0) {
        setSelectedAddressId((prev) => prev || addrList[0].id);
      }
      setOffers(offerRes.data || []);

      const taxMap = {};
      (taxRes.data || []).forEach((tr) => {
        if (!taxMap[tr.tax_class_id]) taxMap[tr.tax_class_id] = tr;
      });
      setVerifiedTaxRatesByClass(taxMap);
    } finally {
      setLoading(false);
    }
  }, [user, refreshCartFromDb, reloadConfig]);

  useEffect(() => {
    loadCheckoutData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (config.razorpay_enabled && !config.cod_enabled) {
      setPaymentMethod('razorpay');
    }
  }, [config.razorpay_enabled, config.cod_enabled]);

  const validateCoupon = useCallback(
    async (codeToCheck) => {
      if (!supabase || !codeToCheck.trim() || items.length === 0) return;
      setValidatingCoupon(true);
      try {
        const payload = items.map((i) => ({ variant_id: i.variantId, quantity: i.quantity }));
        const { data, error } = await supabase.rpc('validate_coupon_for_cart', {
          p_code: codeToCheck.trim(),
          p_items: payload,
        });
        if (error) throw error;
        setCouponResult(data);
        if (data?.valid) showToast(data.message, 'success');
        else showToast(data?.message || 'Coupon is not eligible.', 'error');
      } catch (err) {
        showToast(normalizeSupabaseError(err, 'Unable to validate coupon.'), 'error');
      } finally {
        setValidatingCoupon(false);
      }
    },
    [items, showToast]
  );

  useEffect(() => {
    if (location.state?.couponCode && items.length > 0 && !couponResult) {
      validateCoupon(location.state.couponCode);
    }
  }, [location.state?.couponCode, items.length, couponResult, validateCoupon]);

  const selectedAddress = useMemo(
    () => addresses.find((a) => a.id === selectedAddressId) || null,
    [addresses, selectedAddressId]
  );

  const totals = useMemo(
    () =>
      calculateCartTotals({
        items,
        couponDiscount: couponResult?.valid ? couponResult.discount_amount : 0,
        storeConfig: config,
        selectedAddress,
        verifiedTaxRatesByClass,
      }),
    [items, couponResult, config, selectedAddress, verifiedTaxRatesByClass]
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <LoadingState message="Preparing secure checkout..." />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <EmptyState
          title="Your bag is empty"
          description="Add footwear items before proceeding to checkout."
          action={
            <Link to="/shop" className="rounded-lg bg-brand-orange px-5 py-2.5 text-xs font-bold uppercase text-ink">
              Shop Footwear
            </Link>
          }
        />
      </div>
    );
  }

  const isDemoTaxActive = Boolean(config.demo_tax_mode);
  const blockingReasons = [];
  if (!config.shipping_configured) {
    blockingReasons.push('Shipping zones and delivery rates are not configured yet in Store Settings.');
  }
  if (!isDemoTaxActive) {
    if (!config.tax_configured) {
      blockingReasons.push('Verified GST/tax configuration is incomplete in Store Settings.');
    } else if (!totals.taxReady) {
      blockingReasons.push('One or more items lack an active verified GST tax classification.');
    }
  }
  const paymentFlow = getCheckoutPaymentFlowState({
    paymentMethod,
    config,
    matchingRate: totals.matchingRate,
  });
  if (!paymentFlow.supported && paymentFlow.reason) {
    blockingReasons.push(paymentFlow.reason);
  }
  if (items.some((i) => i.unavailable)) {
    blockingReasons.push('One or more items in your bag are out of stock.');
  }

  const codFeeAmount =
    paymentMethod === 'cod' && totals.matchingRate?.cod_fee
      ? Number(totals.matchingRate.cod_fee)
      : 0;
  const displayOrderTotal = Math.round((totals.estimatedTotal + codFeeAmount) * 100) / 100;

  const canPlaceOrder = Boolean(selectedAddress && blockingReasons.length === 0);

  async function startRazorpayCheckoutForOrder(orderData, forceNewAttempt = false) {
    if (!supabase || !orderData?.order_id) return;
    await launchRazorpayOrderCheckout({
      supabase,
      orderId: orderData.order_id,
      forceNewAttempt,
      onInitializing: () => {
        setPlacingOrder(true);
        setPaymentUiState('initializing');
        setPaymentMessage('Initializing secure Razorpay Test Mode session...');
      },
      onOpening: () => {
        setPlacingOrder(false);
        setPaymentUiState('awaiting_payment');
        setPaymentMessage('');
      },
      onVerifying: () => {
        setPlacingOrder(true);
        setPaymentUiState('verifying');
        setPaymentMessage('Verifying Razorpay payment signature and confirmation...');
      },
      onCaptured: () => {
        setPlacingOrder(false);
        setPaymentUiState('captured');
        if (
          shouldClearCartAfterOrderSubmission({
            paymentMethod: 'razorpay',
            paymentStatus: 'captured',
            verificationOk: true,
          })
        ) {
          clearCart();
        }
        showToast(`Payment confirmed! Order ${orderData.order_number} placed.`, 'success');
        navigate(`/account/orders/${orderData.order_number}`, { replace: true });
      },
      onPending: (msg) => {
        setPlacingOrder(false);
        setPaymentUiState('pending_confirmation');
        setPaymentMessage(msg);
      },
      onFailed: (msg) => {
        setPlacingOrder(false);
        setPaymentUiState('failed');
        setPaymentMessage(msg);
        showToast(msg, 'error');
      },
      onExpiredOrCancelled: (msg) => {
        setPlacingOrder(false);
        setPendingOrder(null);
        setPaymentUiState('failed');
        setPaymentMessage(msg);
        setIdempotencyKey(createIdempotencyKey());
        showToast(msg, 'error');
      },
    });
  }

  async function handleCheckPendingStatus() {
    if (!supabase || !pendingOrder?.order_id) return;
    setPlacingOrder(true);
    try {
      const res = await checkRazorpayOrderStatus({ supabase, orderId: pendingOrder.order_id });
      if (res?.payment_status === 'captured') {
        clearCart();
        setPaymentUiState('captured');
        showToast(`Order ${pendingOrder.order_number} payment confirmed.`, 'success');
        navigate(`/account/orders/${pendingOrder.order_number}`, { replace: true });
      } else if (res?.fulfillment_status === 'cancelled') {
        setPendingOrder(null);
        setIdempotencyKey(createIdempotencyKey());
        setPaymentUiState('failed');
        setPaymentMessage('This unpaid order has expired and stock was released. Please place a new order.');
      } else {
        setPaymentUiState(res?.payment_status === 'failed' ? 'failed' : 'pending_confirmation');
        setPaymentMessage(
          `Order ${pendingOrder.order_number} is currently ${String(res?.payment_status || 'pending').replace(/_/g, ' ')}.`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to check payment status.', 'error');
    } finally {
      setPlacingOrder(false);
    }
  }

  async function handlePlaceOrder(e) {
    e.preventDefault();
    if (!canPlaceOrder || !supabase) return;

    if (pendingOrder && paymentMethod === 'razorpay') {
      await startRazorpayCheckoutForOrder(pendingOrder, paymentUiState === 'failed');
      return;
    }

    setPlacingOrder(true);
    setPaymentMessage('');
    try {
      const payloadItems = items.map((i) => ({
        variant_id: i.variantId,
        quantity: i.quantity,
      }));
      const { data, error } = await supabase.rpc('create_customer_order', {
        p_items: payloadItems,
        p_address_id: selectedAddress.id,
        p_payment_method: paymentMethod,
        p_coupon_code: couponResult?.valid ? couponResult.code : null,
        p_customer_notes: customerNotes.trim() || null,
        p_idempotency_key: idempotencyKey,
      });
      if (error) throw error;

      if (paymentMethod === 'cod') {
        if (
          shouldClearCartAfterOrderSubmission({
            paymentMethod: 'cod',
            paymentStatus: data.payment_status,
          })
        ) {
          clearCart();
        }
        showToast(`Order ${data.order_number} placed successfully.`, 'success');
        navigate(`/account/orders/${data.order_number}`, { replace: true });
        return;
      }

      if (data.fulfillment_status === 'cancelled') {
        setPendingOrder(null);
        setIdempotencyKey(createIdempotencyKey());
        setPaymentUiState('failed');
        setPaymentMessage('Previous checkout session expired. Please submit again to create a new order.');
        setPlacingOrder(false);
        return;
      }

      if (data.payment_status === 'captured') {
        clearCart();
        showToast(`Order ${data.order_number} confirmed.`, 'success');
        navigate(`/account/orders/${data.order_number}`, { replace: true });
        return;
      }

      setPendingOrder(data);
      await startRazorpayCheckoutForOrder(data, false);
    } catch (err) {
      setPlacingOrder(false);
      setPaymentUiState('failed');
      const msg = normalizeSupabaseError(err, 'Order placement failed.');
      setPaymentMessage(msg);
      showToast(msg, 'error');
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 border-b border-surface-border pb-4">
        <h1 className="font-display text-3xl font-extrabold uppercase text-ink sm:text-4xl">
          Checkout
        </h1>
        <p className="mt-1 text-xs text-ink-muted">
          Signed in as {profile?.full_name || profile?.email} · Authoritative prices and stock verified on server
        </p>
      </div>

      {isDemoTaxActive && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1"
        >
          <p className="font-bold text-sm uppercase tracking-wide">{COLLEGE_DEMO_TAX_NOTICE}</p>
          <p>
            College Demo Tax Mode is enabled by the store administrator. 0% tax is applied without
            GSTIN or GST tax invoicing; real commercial launches require verified GST setup.
          </p>
        </div>
      )}

      {blockingReasons.length > 0 && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1.5"
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
            <span>Order placement is currently gated</span>
          </div>
          <ul className="list-disc pl-6 space-y-1">
            {blockingReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Delivery Address */}
          <section className="rounded-xl border border-surface-border bg-surface p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold uppercase text-ink">
                1. Delivery Address
              </h2>
              <Link
                to="/account/addresses"
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-orange-text hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Manage Addresses
              </Link>
            </div>

            {addresses.length === 0 ? (
              <div className="rounded-lg border border-dashed border-surface-border p-5 text-center text-xs text-ink-muted">
                <p>No saved delivery addresses found.</p>
                <Link
                  to="/account/addresses"
                  className="mt-3 inline-block rounded-lg bg-brand-orange px-4 py-2 font-bold uppercase text-ink"
                >
                  Add Delivery Address
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {addresses.map((addr) => {
                  const selected = addr.id === selectedAddressId;
                  return (
                    <label
                      key={addr.id}
                      className={`cursor-pointer rounded-lg border p-3.5 text-xs transition-colors ${
                        selected
                          ? 'border-brand-orange bg-brand-orange-soft/30'
                          : 'border-surface-border hover:border-ink'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-ink">{addr.recipient_name}</span>
                        <input
                          type="radio"
                          name="delivery_address"
                          checked={selected}
                          onChange={() => setSelectedAddressId(addr.id)}
                        />
                      </div>
                      <p className="text-ink-muted">{addr.phone}</p>
                      <p className="mt-1 text-ink-body">
                        {addr.line1}, {addr.city}, {addr.state} — {addr.postal_code}
                      </p>
                    </label>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Coupons & Offers */}
          <section className="rounded-xl border border-surface-border bg-surface p-5 space-y-3">
            <h2 className="font-display text-xl font-bold uppercase text-ink">
              2. Apply Coupon
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter promo code"
                aria-label="Coupon code"
                className="flex-1 rounded-lg border border-surface-border px-3 py-2 text-xs font-mono uppercase"
              />
              <button
                type="button"
                disabled={validatingCoupon}
                onClick={() => validateCoupon(couponInput)}
                className="rounded-lg bg-ink px-4 py-2 text-xs font-bold uppercase text-white hover:bg-ink-secondary disabled:opacity-50"
              >
                {validatingCoupon ? 'Checking...' : 'Validate'}
              </button>
            </div>

            {couponResult && (
              <p className={`text-xs font-medium ${couponResult.valid ? 'text-emerald-700' : 'text-red-700'}`}>
                {couponResult.message}
              </p>
            )}

            {offers.length > 0 && (
              <div className="pt-2">
                <p className="text-[11px] font-bold uppercase text-ink-muted mb-2">
                  Active Store Offers
                </p>
                <div className="flex flex-wrap gap-2">
                  {offers.map((of) => (
                    <button
                      key={of.code}
                      type="button"
                      onClick={() => {
                        setCouponInput(of.code);
                        validateCoupon(of.code);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-brand-orange/50 bg-brand-orange-soft/40 px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-brand-orange-soft"
                    >
                      <Tag className="h-3 w-3 text-brand-orange-text" />
                      <span className="font-mono font-bold">{of.code}</span>
                      <span className="text-ink-muted">
                        ({of.discount_type === 'percentage' ? `${of.discount_value}% off` : `${formatINR(of.discount_value)} off`})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 3. Payment Method */}
          <section className="rounded-xl border border-surface-border bg-surface p-5 space-y-3">
            <h2 className="font-display text-xl font-bold uppercase text-ink">
              3. Payment Method
            </h2>
            <div className="space-y-2.5 text-xs">
              <label
                className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 cursor-pointer ${
                  paymentMethod === 'cod' ? 'border-brand-orange bg-brand-orange-soft/30' : 'border-surface-border'
                }`}
              >
                <div>
                  <p className="font-bold text-ink">Cash on Delivery (COD)</p>
                  <p className="mt-0.5 text-ink-muted">
                    {config.cod_enabled
                      ? 'Pay upon delivery where supported by your zone.'
                      : 'Currently disabled until store delivery/COD rules are confirmed.'}
                  </p>
                </div>
                <input
                  type="radio"
                  name="payment_method"
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                />
              </label>

              <label
                className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 cursor-pointer ${
                  paymentMethod === 'razorpay' ? 'border-brand-orange bg-brand-orange-soft/30' : 'border-surface-border'
                }`}
              >
                <div>
                  <p className="font-bold text-ink">Razorpay Online Payment — Test Mode (UPI / Cards / Net Banking)</p>
                  <p className="mt-0.5 text-ink-muted">
                    {config.razorpay_enabled
                      ? 'Pay securely in Razorpay Test Mode with zero COD fee. Totals are verified server-side.'
                      : 'Currently disabled in Store Settings.'}
                  </p>
                </div>
                <input
                  type="radio"
                  name="payment_method"
                  checked={paymentMethod === 'razorpay'}
                  onChange={() => setPaymentMethod('razorpay')}
                />
              </label>
            </div>

            <div>
              <label htmlFor="order-notes" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                Delivery Notes (optional)
              </label>
              <textarea
                id="order-notes"
                rows={2}
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
                placeholder="Any delivery instructions..."
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-xs"
              />
            </div>
          </section>
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-5">
          <div className="sticky top-28 rounded-xl border border-surface-border bg-surface-subtle p-5 space-y-4">
            <h2 className="font-display text-xl font-bold uppercase text-ink">
              Order Summary ({items.length} item{items.length === 1 ? '' : 's'})
            </h2>

            <ul className="divide-y divide-surface-border max-h-60 overflow-y-auto">
              {items.map((item) => (
                <li key={item.variantId} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{item.productName}</p>
                    <p className="text-ink-muted">
                      {item.size} · {item.color} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-bold tabular-nums text-ink">
                    {formatINR(Number(item.sellingPrice) * Number(item.quantity))}
                  </span>
                </li>
              ))}
            </ul>

            <dl className="space-y-2 border-t border-surface-border pt-3 text-xs">
              <div className="flex justify-between">
                <dt className="text-ink-muted">Subtotal</dt>
                <dd className="font-semibold tabular-nums">{formatINR(totals.subtotal)}</dd>
              </div>
              {totals.couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <dt>Coupon Discount ({couponResult?.code})</dt>
                  <dd className="tabular-nums">−{formatINR(totals.couponDiscount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-ink-muted">Shipping</dt>
                <dd className="tabular-nums">
                  {config.shipping_configured
                    ? totals.shippingAmount != null
                      ? totals.shippingAmount === 0
                        ? 'Free'
                        : formatINR(totals.shippingAmount)
                      : 'Select address / zone unavailable'
                    : 'Not configured'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-muted">
                  {isDemoTaxActive ? 'Tax (College Demo 0%)' : 'GST / Tax'}
                </dt>
                <dd className="tabular-nums text-right">
                  {isDemoTaxActive ? (
                    <span>{formatINR(0)} (0% — College Demo)</span>
                  ) : totals.taxReady ? (
                    `${formatINR(totals.taxAmount)}${
                      totals.igstAmount > 0
                        ? ` (IGST ${formatINR(totals.igstAmount)})`
                        : ` (CGST ${formatINR(totals.cgstAmount)} + SGST ${formatINR(totals.sgstAmount)})`
                    }`
                  ) : (
                    'Pending store tax setup'
                  )}
                </dd>
              </div>
            </dl>

            {isDemoTaxActive && (
              <p className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-950 text-center">
                {COLLEGE_DEMO_TAX_NOTICE}
              </p>
            )}

            <div className="flex justify-between border-t border-surface-border pt-3 text-base font-bold text-ink">
              <span>Order Total</span>
              <span className="tabular-nums">{formatINR(displayOrderTotal)}</span>
            </div>

            {codFeeAmount > 0 && (
              <p className="text-[11px] text-ink-muted">
                Includes {formatINR(codFeeAmount)} Cash on Delivery handling fee (not charged on Razorpay).
              </p>
            )}

            {paymentMessage && (
              <div
                role="status"
                className={`rounded-lg border p-3 text-xs space-y-2 ${
                  paymentUiState === 'failed'
                    ? 'border-red-300 bg-red-50 text-red-900'
                    : 'border-amber-300 bg-amber-50 text-amber-950'
                }`}
              >
                <p className="font-medium">{paymentMessage}</p>
                {pendingOrder && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={placingOrder}
                      onClick={handleCheckPendingStatus}
                      className="inline-flex items-center gap-1 rounded border border-surface-border bg-white px-2.5 py-1 text-[11px] font-bold uppercase text-ink hover:bg-surface-subtle"
                    >
                      <RefreshCw className={`h-3 w-3 ${placingOrder ? 'animate-spin' : ''}`} />
                      Check Status
                    </button>
                    <Link
                      to={`/account/orders/${pendingOrder.order_number}`}
                      className="inline-flex items-center rounded border border-surface-border bg-white px-2.5 py-1 text-[11px] font-bold uppercase text-ink hover:bg-surface-subtle"
                    >
                      View Order {pendingOrder.order_number}
                    </Link>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={!canPlaceOrder || placingOrder}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-40"
            >
              {placingOrder ? (
                <span>
                  {paymentUiState === 'verifying'
                    ? 'Verifying Payment...'
                    : 'Preparing Checkout...'}
                </span>
              ) : canPlaceOrder ? (
                pendingOrder && paymentMethod === 'razorpay' ? (
                  <>
                    <CreditCard className="h-4 w-4" />
                    <span>
                      {paymentUiState === 'failed'
                        ? `Retry Razorpay Payment (${pendingOrder.order_number})`
                        : `Resume Razorpay Payment (${pendingOrder.order_number})`}
                    </span>
                  </>
                ) : paymentMethod === 'razorpay' ? (
                  <>
                    <CreditCard className="h-4 w-4" />
                    <span>Place Order &amp; Pay (Razorpay Test Mode)</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Place Order (COD)</span>
                  </>
                )
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  <span>Checkout Unavailable Until Configured</span>
                </>
              )}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
