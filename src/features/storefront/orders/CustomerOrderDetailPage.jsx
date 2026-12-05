import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, Truck } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { StatusBadge } from '../../../components/StatusBadge';
import { formatDateTime, formatINR } from '../../../utils/formatters';

export function CustomerOrderDetailPage() {
  const { orderNumber } = useParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [invoice, setInvoice] = useState(null);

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
            <p className="mt-1 text-xs text-ink-muted">Placed on {formatDateTime(order.placed_at)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={order.fulfillment_status} />
            <StatusBadge status={order.payment_status} />
          </div>
        </div>
      </div>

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
            <span className="text-ink-muted">GST / Tax</span>
            <span className="tabular-nums">{formatINR(order.tax_amount)}</span>
          </div>
          <div className="flex justify-between border-t border-surface-border pt-2 font-bold text-sm text-ink">
            <span>Total</span>
            <span className="tabular-nums">{formatINR(order.total_amount)}</span>
          </div>
          <p className="pt-1 text-ink-muted">
            {invoice ? `Invoice #${invoice.invoice_number} (${invoice.status})` : 'Invoice not issued yet.'}
          </p>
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
