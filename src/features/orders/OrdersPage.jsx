import { useCallback, useEffect, useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import {
  COLLEGE_DEMO_TAX_NOTICE,
  downloadOrderSummaryDocument,
  isDemoTaxOrder,
} from '../../utils/orderDocument';
import { formatDateTime, formatINR } from '../../utils/formatters';
import { recordAdminActivity } from '../../utils/activityLogger';

const FULFILLMENT_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'ready_to_ship',
  'shipped',
  'delivered',
  'cancelled',
  'return_requested',
  'refunded',
];

export function OrdersPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderItems, setOrderItems] = useState([]);
  const [orderPayments, setOrderPayments] = useState([]);
  const [nextStatus, setNextStatus] = useState('');
  const [updating, setUpdating] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let query = supabase
        .from('orders')
        .select('*, profiles(full_name, email)')
        .order('placed_at', { ascending: false })
        .limit(50);

      if (statusFilter !== 'all') {
        query = query.eq('fulfillment_status', statusFilter);
      }

      const { data, error: qErr } = await query;
      if (qErr) throw qErr;
      setRows(data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load orders.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function openOrderDetail(order) {
    setSelectedOrder(order);
    setNextStatus(order.fulfillment_status);
    setOrderPayments([]);
    const [itemsRes, paymentsRes] = await Promise.all([
      supabase.from('order_items').select('*').eq('order_id', order.id),
      supabase
        .from('payments')
        .select(
          'id, attempt_number, method, gateway, status, amount, currency, refunded_amount, refund_status, gateway_order_id, gateway_payment_id, method_detail, failure_reason, verified_at, failed_at, created_at'
        )
        .eq('order_id', order.id)
        .order('attempt_number', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);
    setOrderItems(itemsRes.data || []);
    setOrderPayments(paymentsRes.data || []);
  }

  async function updateFulfillmentStatus() {
    if (!selectedOrder || !nextStatus) return;
    setUpdating(true);
    try {
      const { error: uErr } = await supabase
        .from('orders')
        .update({ fulfillment_status: nextStatus })
        .eq('id', selectedOrder.id);
      if (uErr) throw uErr;
      await recordAdminActivity({
        action: 'order_status',
        entityType: 'order',
        entityId: selectedOrder.id,
        summary: `Updated order ${selectedOrder.order_number} fulfillment to ${nextStatus}`,
      });
      showToast('Order fulfillment status updated.', 'success');
      setSelectedOrder((o) => ({ ...o, fulfillment_status: nextStatus }));
      loadOrders();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to update order status.'), 'error');
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Orders"
        subtitle="Manage customer fulfillment alongside verified Razorpay Test Mode & COD payment records."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Orders' }]}
      />

      <div className="mb-4 flex items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by fulfillment status"
          className="rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"
        >
          <option value="all">All fulfillment statuses</option>
          {FULFILLMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState message="Loading orders..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadOrders} />
      ) : (
        <DataTable
          columns={[
            {
              key: 'order_number',
              label: 'Order #',
              render: (r) => (
                <div>
                  <p className="font-mono font-bold text-ink">{r.order_number}</p>
                  <p className="text-xs text-ink-muted">{formatDateTime(r.placed_at)}</p>
                </div>
              ),
            },
            {
              key: 'customer',
              label: 'Customer',
              render: (r) => (
                <div className="text-xs">
                  <p className="font-semibold text-ink">{r.profiles?.full_name || 'Customer'}</p>
                  <p className="text-ink-muted">{r.profiles?.email || '—'}</p>
                </div>
              ),
            },
            {
              key: 'payment',
              label: 'Payment',
              render: (r) => (
                <div className="space-y-1">
                  <StatusBadge status={r.payment_status} />
                  {r.refund_status && r.refund_status !== 'none' && (
                    <p className="text-[11px] font-semibold text-orange-800">
                      {r.refund_status === 'partial'
                        ? `Partial refund (${formatINR(r.refunded_amount)})`
                        : `Full refund (${formatINR(r.refunded_amount)})`}
                    </p>
                  )}
                  <p className="text-[11px] uppercase text-ink-muted">{r.payment_method}</p>
                </div>
              ),
            },
            {
              key: 'fulfillment',
              label: 'Fulfillment',
              render: (r) => <StatusBadge status={r.fulfillment_status} />,
            },
            {
              key: 'total',
              label: 'Total',
              render: (r) => (
                <div>
                  <span className="font-semibold tabular-nums">{formatINR(r.total_amount)}</span>
                  {isDemoTaxOrder(r) && (
                    <p className="text-[10px] font-bold uppercase text-amber-800">
                      College Demo (0% Tax)
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              render: (r) => (
                <button
                  type="button"
                  onClick={() => openOrderDetail(r)}
                  className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium hover:bg-surface-subtle"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Inspect
                </button>
              ),
            },
          ]}
          rows={rows}
          emptyComponent={
            <EmptyState
              title="No orders recorded yet"
              description="Customer storefront checkout and Razorpay/COD order placement are implemented in later phases. Real orders will appear here automatically."
            />
          }
        />
      )}

      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Order ${selectedOrder?.order_number || ''}`}
      >
            {selectedOrder && (
          <div className="space-y-4 text-sm">
            {isDemoTaxOrder(selectedOrder) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <div>
                  <p className="font-bold uppercase tracking-wide">{COLLEGE_DEMO_TAX_NOTICE}</p>
                  <p className="mt-0.5">
                    0% College Demo tax applied ({formatINR(selectedOrder.tax_amount)}). No GST
                    invoice issued.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadOrderSummaryDocument({
                      order: selectedOrder,
                      items: orderItems,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded border border-amber-400 bg-white px-2.5 py-1.5 text-[11px] font-bold uppercase text-ink hover:bg-amber-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Demo Summary
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-subtle p-3">
              <div className="space-y-1">
                <p className="text-xs text-ink-muted">Payment Status (separate from fulfillment)</p>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={selectedOrder.payment_status} />
                  <span className="text-xs font-semibold uppercase text-ink-muted">
                    {selectedOrder.payment_method}
                  </span>
                  {selectedOrder.refund_status && selectedOrder.refund_status !== 'none' && (
                    <span className="text-xs font-semibold text-orange-800">
                      {selectedOrder.refund_status} refund ({formatINR(selectedOrder.refunded_amount)})
                    </span>
                  )}
                </div>
                {selectedOrder.paid_at && (
                  <p className="text-[11px] text-ink-muted">
                    Paid at: {formatDateTime(selectedOrder.paid_at)}
                  </p>
                )}
                {selectedOrder.payment_failure_reason && (
                  <p className="text-[11px] text-red-700">
                    Failure note: {selectedOrder.payment_failure_reason}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                  className="rounded border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
                >
                  {FULFILLMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={updating}
                  onClick={updateFulfillmentStatus}
                  className="rounded bg-brand-orange px-3 py-1.5 text-xs font-bold uppercase text-ink"
                >
                  {updating ? 'Saving...' : 'Update Fulfillment'}
                </button>
              </div>
            </div>

            {orderPayments.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase text-ink-muted mb-2">
                  Payment Gateway Attempts ({orderPayments.length})
                </h3>
                <ul className="divide-y divide-surface-border rounded-lg border border-surface-border">
                  {orderPayments.map((pay) => (
                    <li key={pay.id} className="space-y-1 px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink">
                            Attempt #{pay.attempt_number || 1} ({pay.gateway})
                          </span>
                          <StatusBadge status={pay.status} />
                          {pay.method_detail && (
                            <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] uppercase text-ink-muted">
                              {pay.method_detail}
                            </span>
                          )}
                        </div>
                        <span className="font-semibold tabular-nums text-ink">
                          {formatINR(pay.amount)}
                        </span>
                      </div>
                      {(pay.gateway_order_id || pay.gateway_payment_id) && (
                        <p className="font-mono text-[11px] text-ink-muted break-all">
                          {pay.gateway_order_id ? `Order: ${pay.gateway_order_id}` : ''}
                          {pay.gateway_order_id && pay.gateway_payment_id ? ' · ' : ''}
                          {pay.gateway_payment_id ? `Payment: ${pay.gateway_payment_id}` : ''}
                        </p>
                      )}
                      {pay.refund_status && pay.refund_status !== 'none' && (
                        <p className="text-[11px] font-semibold text-orange-800">
                          Refund: {pay.refund_status} ({formatINR(pay.refunded_amount)})
                        </p>
                      )}
                      {pay.failure_reason && (
                        <p className="text-[11px] text-red-700">{pay.failure_reason}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h3 className="text-xs font-bold uppercase text-ink-muted mb-2">
                Immutable Order Item Snapshots ({orderItems.length})
              </h3>
              <ul className="divide-y divide-surface-border rounded-lg border border-surface-border">
                {orderItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between px-3 py-2 text-xs">
                    <div>
                      <p className="font-semibold text-ink">{item.product_name_snapshot}</p>
                      <p className="text-ink-muted">
                        {item.brand_name_snapshot} · SKU: {item.sku_snapshot} ·{' '}
                        {item.variant_description_snapshot}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold">{formatINR(item.line_total)}</p>
                      <p className="text-ink-muted">Qty {item.quantity}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
