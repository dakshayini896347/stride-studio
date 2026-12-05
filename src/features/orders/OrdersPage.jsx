import { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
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
    const { data } = await supabase
      .from('order_items')
      .select('*')
      .eq('order_id', order.id);
    setOrderItems(data || []);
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
        subtitle="Manage real order fulfillment separately from payment status. Customer checkout and Razorpay webhooks belong to later phases."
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
              render: (r) => <span className="font-semibold tabular-nums">{formatINR(r.total_amount)}</span>,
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-subtle p-3">
              <div>
                <p className="text-xs text-ink-muted">Payment Status (separate from fulfillment)</p>
                <StatusBadge status={selectedOrder.payment_status} />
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
