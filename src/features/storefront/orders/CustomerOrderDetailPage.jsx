import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import {
  checkRazorpayOrderStatus,
  launchRazorpayOrderCheckout,
} from '../../../lib/razorpay/paymentHelpers';
import {
  COLLEGE_DEMO_TAX_NOTICE,
  downloadOrderSummaryDocument,
  isDemoTaxOrder,
} from '../../../utils/orderDocument';
import { useAuth } from '../../auth/AuthContext';
import { useCart } from '../cart/CartContext';
import { useStoreConfig } from '../components/StoreConfigContext';
import { useToast } from '../../../hooks/useToast';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { StatusBadge } from '../../../components/StatusBadge';
import { formatDateTime, formatINR } from '../../../utils/formatters';

export function CustomerOrderDetailPage() {
  const { orderNumber } = useParams();
  const { user } = useAuth();
  const { clearCart } = useCart();
  const { config } = useStoreConfig();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [invoice, setInvoice] = useState(null);
  const [paymentActionBusy, setPaymentActionBusy] = useState(false);
  const [paymentBanner, setPaymentBanner] = useState(null);

  const loadOrder = useCallback(async () => {
    if (!user || !supabase || !orderNumber) return;
    setLoading(true);
    setError('');
    try {
      const { data: ord, error: oErr } = await supabase
        .from('orders')
        .select('*')
        .eq('order_number', orderNumber)
        .eq('user_id', user.id)
        .maybeSingle();
      if (oErr) throw oErr;
      if (!ord) {
        setOrder(null);
        setLoading(false);
        return;
      }
      setOrder(ord);

      const [itemsRes, shipRes, invRes] = await Promise.all([
        supabase.from('order_items').select('*').eq('order_id', ord.id),
        supabase.from('shipments').select('*').eq('order_id', ord.id),
        supabase.from('invoices').select('*').eq('order_id', ord.id).maybeSingle(),
      ]);

      setItems(itemsRes.data || []);
      setShipments(shipRes.data || []);
      setInvoice(invRes.data || null);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load order details.'));
    } finally {
      setLoading(false);
    }
  }, [user, orderNumber]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <LoadingState message="Loading order details..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <ErrorState message={error} onRetry={loadOrder} />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <EmptyState
          title="Order not found"
          description="We could not find this order under your account."
          action={
            <Link to="/account/orders" className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink">
              Back to My Orders
            </Link>
          }
        />
      </div>
    );
  }

  const addr = order.shipping_address_snapshot || {};
  const canRetryRazorpay =
    order.payment_method === 'razorpay' &&
    order.fulfillment_status === 'pending' &&
    ['pending', 'failed'].includes(order.payment_status);

  async function handleCheckRazorpayStatus() {
    if (!supabase || !order || paymentActionBusy) return;
    setPaymentActionBusy(true);
    try {
      const res = await checkRazorpayOrderStatus({ supabase, orderId: order.id });
      if (res?.payment_status === 'captured') {
        clearCart();
        setPaymentBanner({
          tone: 'success',
          text: 'Payment confirmed! Your Razorpay Test Mode payment has been captured.',
        });
        showToast('Payment confirmed successfully.', 'success');
      } else {
        setPaymentBanner({
          tone: 'pending',
          text: `Current payment status: ${String(res?.payment_status || order.payment_status).replace(/_/g, ' ')}.`,
        });
      }
      await loadOrder();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to check payment status.', 'error');
    } finally {
      setPaymentActionBusy(false);
    }
  }

  async function handleRetryRazorpayPayment() {
    if (!supabase || !order || paymentActionBusy) return;
    await launchRazorpayOrderCheckout({
      supabase,
      orderId: order.id,
      forceNewAttempt: order.payment_status === 'failed',
      onInitializing: () => setPaymentActionBusy(true),
      onOpening: () => setPaymentActionBusy(false),
      onVerifying: () => {
        setPaymentActionBusy(true);
        setPaymentBanner({ tone: 'pending', text: 'Verifying Razorpay payment signature...' });
      },
      onCaptured: async () => {
        setPaymentActionBusy(false);
        clearCart();
        setPaymentBanner({
          tone: 'success',
          text: 'Razorpay Test Mode payment captured successfully!',
        });
        showToast(`Payment confirmed for ${order.order_number}.`, 'success');
        await loadOrder();
      },
      onPending: async (msg) => {
        setPaymentActionBusy(false);
        setPaymentBanner({ tone: 'pending', text: msg });
        await loadOrder();
      },
      onFailed: async (msg) => {
        setPaymentActionBusy(false);
        setPaymentBanner({ tone: 'failed', text: msg });
        showToast(msg, 'error');
        await loadOrder();
      },
      onExpiredOrCancelled: async (msg) => {
        setPaymentActionBusy(false);
        setPaymentBanner({ tone: 'failed', text: msg });
        showToast(msg, 'error');
        await loadOrder();
      },
    });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-6">
      <div>
        <Link to="/account/orders" className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink mb-3">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to My Orders
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-surface-border pb-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold uppercase text-ink">
              Order {order.order_number}
            </h1>
            <p className="mt-1 text-xs text-ink-muted">
              Placed on {formatDateTime(order.placed_at)} · Payment method:{' '}
              <span className="font-semibold uppercase text-ink">{order.payment_method}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={order.fulfillment_status} />
            <StatusBadge status={order.payment_status} />
          </div>
        </div>
      </div>

      {isDemoTaxOrder(order) && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1"
        >
          <p className="font-bold text-sm uppercase tracking-wide">{COLLEGE_DEMO_TAX_NOTICE}</p>
          <p>
            This order was created under College Demo Tax Mode with 0% tax. No GSTIN or GST tax
            invoice is issued.
          </p>
        </div>
      )}

      {paymentBanner && (
        <div
          role="status"
          className={`rounded-xl border p-4 text-xs ${
            paymentBanner.tone === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : paymentBanner.tone === 'failed'
              ? 'border-red-300 bg-red-50 text-red-900'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          {paymentBanner.text}
        </div>
      )}

      {order.payment_status === 'captured' && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
          <span>
            Payment verified via Razorpay
            {order.refund_status && order.refund_status !== 'none'
              ? ` · ${order.refund_status === 'partial' ? 'Partial' : 'Full'} refund recorded (${formatINR(order.refunded_amount)})`
              : '.'}
          </span>
        </div>
      )}

      {canRetryRazorpay && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-bold text-sm">
              {order.payment_status === 'failed'
                ? 'Online payment failed or did not complete'
                : 'Awaiting Razorpay payment confirmation'}
            </p>
            <p className="mt-0.5">
              {order.payment_failure_reason ||
                'Complete your Razorpay Test Mode payment or refresh if you already approved UPI/Net Banking.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={paymentActionBusy}
              onClick={handleCheckRazorpayStatus}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-2 font-bold uppercase text-ink hover:bg-amber-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${paymentActionBusy ? 'animate-spin' : ''}`} />
              Check Status
            </button>
            <button
              type="button"
              disabled={paymentActionBusy}
              onClick={handleRetryRazorpayPayment}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 font-bold uppercase text-ink hover:bg-brand-orange-hover disabled:opacity-50"
            >
              <CreditCard className="h-3.5 w-3.5" />
              {order.payment_status === 'failed' ? 'Retry Payment' : 'Pay Now'}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-surface-border bg-surface p-5 text-xs space-y-1.5">
          <h2 className="font-display text-lg font-bold uppercase text-ink">Delivery Address</h2>
          <p className="font-bold text-ink">{addr.recipient_name}</p>
          <p className="text-ink-muted">{addr.phone}</p>
          <p className="text-ink-body">
            {addr.line1}
            {addr.line2 ? `, ${addr.line2}` : ''}
            <br />
            {addr.city}, {addr.state} — {addr.postal_code}
          </p>
        </div>

        <div className="rounded-xl border border-surface-border bg-surface p-5 text-xs space-y-2">
          <h2 className="font-display text-lg font-bold uppercase text-ink flex items-center gap-1.5">
            <Truck className="h-4 w-4 text-brand-orange-text" /> Shipment Tracking
          </h2>
          {shipments.length === 0 ? (
            <p className="text-ink-muted">No shipment tracking recorded yet.</p>
          ) : (
            shipments.map((s) => (
              <div key={s.id} className="space-y-1">
                <p className="font-semibold text-ink">{s.courier_name || 'Courier assigned'}</p>
                <p className="font-mono text-ink-muted">AWB / Tracking: {s.tracking_number || 'Pending'}</p>
                <p className="uppercase font-semibold text-ink-muted">Status: {s.status}</p>
                {s.tracking_url && (
                  <a href={s.tracking_url} target="_blank" rel="noreferrer" className="text-brand-orange-text underline font-semibold">
                    Open Courier Link →
                  </a>
                )}
              </div>
            ))
          )}
        </div>

        <div className="rounded-xl border border-surface-border bg-surface p-5 text-xs space-y-2">
          <h2 className="font-display text-lg font-bold uppercase text-ink flex items-center gap-1.5">
            <FileText className="h-4 w-4 text-brand-orange-text" /> Invoice &amp; Totals
          </h2>
          <div className="flex justify-between">
            <span className="text-ink-muted">Subtotal</span>
            <span className="tabular-nums">{formatINR(order.subtotal_amount)}</span>
          </div>
          {Number(order.discount_amount) > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount ({order.coupon_code_snapshot})</span>
              <span className="tabular-nums">−{formatINR(order.discount_amount)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-ink-muted">Shipping</span>
            <span className="tabular-nums">{formatINR(order.shipping_amount)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">
              {isDemoTaxOrder(order) ? 'Tax (College Demo 0%)' : 'GST / Tax'}
            </span>
            <span className="tabular-nums">{formatINR(order.tax_amount)}</span>
          </div>
          <div className="flex justify-between border-t border-surface-border pt-2 font-bold text-sm text-ink">
            <span>Total</span>
            <span className="tabular-nums">{formatINR(order.total_amount)}</span>
          </div>
          {isDemoTaxOrder(order) ? (
            <div className="space-y-2 pt-1">
              <p className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold uppercase text-amber-950">
                {COLLEGE_DEMO_TAX_NOTICE}
              </p>
              <button
                type="button"
                onClick={() =>
                  downloadOrderSummaryDocument({
                    order,
                    items,
                    storeName: config?.store_name || 'STRIDE STUDIO',
                  })
                }
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-surface-subtle px-3 py-2 font-bold uppercase text-ink hover:bg-surface-border/40"
              >
                <Download className="h-3.5 w-3.5" />
                Download Demo Order Summary
              </button>
            </div>
          ) : (
            <p className="pt-1 text-ink-muted">
              {invoice ? `Invoice #${invoice.invoice_number} (${invoice.status})` : 'Invoice not issued yet.'}
            </p>
          )}
        </div>
      </div>

      <section className="rounded-xl border border-surface-border bg-surface p-5">
        <h2 className="mb-4 font-display text-xl font-bold uppercase text-ink">
          Purchased Footwear ({items.length})
        </h2>
        <ul className="divide-y divide-surface-border">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between text-xs">
              <div>
                <p className="font-bold text-ink text-sm">{item.product_name_snapshot}</p>
                <p className="text-ink-muted">
                  {item.brand_name_snapshot} · {item.variant_description_snapshot} · SKU: {item.sku_snapshot}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p className="font-bold text-ink text-sm">{formatINR(item.line_total)}</p>
                <p className="text-ink-muted">
                  {formatINR(item.unit_price_snapshot)} × {item.quantity}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
