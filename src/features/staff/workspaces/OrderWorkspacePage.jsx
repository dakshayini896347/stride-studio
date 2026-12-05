import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, RefreshCw, Search, Truck } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useDebounce } from '../../../hooks/useDebounce';
import { useToast } from '../../../hooks/useToast';
import { PageHeader } from '../../../components/PageHeader';
import { DataTable } from '../../../components/DataTable';
import { Modal } from '../../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { StatusBadge } from '../../../components/StatusBadge';
import { formatDateTime } from '../../../utils/formatters';
import { recordAdminActivity } from '../../../utils/activityLogger';
import {
  ORDER_STAFF_FULFILLMENT_STATUSES,
  canOrderStaffEditOrder,
  formatShippingSnapshotSummary,
  isAllowedOrderStaffStatus,
} from '../workspaceHelpers';

export function OrderWorkspacePage() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Selected order fulfillment inspection modal state
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [orderItems, setOrderItems] = useState([]);
  const [fulfillmentContext, setFulfillmentContext] = useState(null);
  const [shipment, setShipment] = useState(null);

  const [nextStatus, setNextStatus] = useState('pending');
  const [handlingNotes, setHandlingNotes] = useState('');
  const [courierName, setCourierName] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [shipmentStatus, setShipmentStatus] = useState('pending');
  const [savingOrder, setSavingOrder] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      // Scoped strictly to fulfillment & delivery columns permitted by Phase 3A Order Staff RLS
      // (no payment_status, payment_method, totals, customer_addresses, or profiles directory).
      let query = supabase
        .from('orders')
        .select(
          'id, order_number, fulfillment_status, shipping_address_snapshot, customer_notes, admin_notes, placed_at, updated_at'
        )
        .order('placed_at', { ascending: false })
        .limit(80);

      if (statusFilter !== 'all') {
        query = query.eq('fulfillment_status', statusFilter);
      }

      const { data, error: qErr } = await query;
      if (qErr) throw qErr;
      setOrders(data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load authorized orders.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) => {
      const delivery = formatShippingSnapshotSummary(o.shipping_address_snapshot);
      return (
        String(o.order_number || '').toLowerCase().includes(q) ||
        delivery.recipientName.toLowerCase().includes(q) ||
        delivery.cityStatePin.toLowerCase().includes(q)
      );
    });
  }, [orders, debouncedSearch]);

  async function openOrderDetail(order) {
    if (!supabase || !order) return;
    setSelectedOrder(order);
    setNextStatus(order.fulfillment_status);
    setHandlingNotes(order.admin_notes || '');
    setDetailLoading(true);
    setOrderItems([]);
    setFulfillmentContext(null);
    setShipment(null);

    try {
      const [itemsRes, shipRes, ctxRes] = await Promise.all([
        supabase
          .from('order_items')
          .select(
            'id, product_name_snapshot, brand_name_snapshot, sku_snapshot, variant_description_snapshot, quantity'
          )
          .eq('order_id', order.id),
        supabase
          .from('shipments')
          .select('id, courier_name, tracking_number, tracking_url, status, shipped_at, delivered_at, notes')
          .eq('order_id', order.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.rpc('get_order_fulfillment_customer', { p_order_id: order.id }),
      ]);

      if (itemsRes.error) throw itemsRes.error;
      if (shipRes.error) throw shipRes.error;

      setOrderItems(itemsRes.data || []);

      const existingShip = shipRes.data || null;
      setShipment(existingShip);
      setCourierName(existingShip?.courier_name || '');
      setTrackingNumber(existingShip?.tracking_number || '');
      setTrackingUrl(existingShip?.tracking_url || '');
      setShipmentStatus(existingShip?.status || 'pending');

      if (!ctxRes.error && Array.isArray(ctxRes.data) && ctxRes.data.length > 0) {
        setFulfillmentContext(ctxRes.data[0]);
      }
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Unable to load full delivery details.'), 'error');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSaveFulfillment(e) {
    e.preventDefault();
    if (!selectedOrder || !supabase) return;

    if (!canOrderStaffEditOrder(selectedOrder)) {
      showToast('Refunded orders are locked and require administrator review.', 'error');
      return;
    }

    if (!isAllowedOrderStaffStatus(nextStatus)) {
      showToast('Selected fulfillment status is not permitted for Order Staff.', 'error');
      return;
    }

    setSavingOrder(true);
    try {
      const { error: updErr } = await supabase
        .from('orders')
        .update({
          fulfillment_status: nextStatus,
          admin_notes: handlingNotes.trim() || null,
        })
        .eq('id', selectedOrder.id);

      if (updErr) throw updErr;

      const hasShipmentDetails = Boolean(
        courierName.trim() || trackingNumber.trim() || trackingUrl.trim() || shipment
      );
      if (hasShipmentDetails) {
        const shipmentPayload = {
          order_id: selectedOrder.id,
          courier_name: courierName.trim() || null,
          tracking_number: trackingNumber.trim() || null,
          tracking_url: trackingUrl.trim() || null,
          status: shipmentStatus,
          ...(nextStatus === 'shipped' && !shipment?.shipped_at
            ? { shipped_at: new Date().toISOString() }
            : {}),
          ...(nextStatus === 'delivered' && !shipment?.delivered_at
            ? { delivered_at: new Date().toISOString() }
            : {}),
        };

        if (shipment?.id) {
          const { error: shipUpdErr } = await supabase
            .from('shipments')
            .update(shipmentPayload)
            .eq('id', shipment.id);
          if (shipUpdErr) throw shipUpdErr;
        } else {
          const { error: shipInsErr } = await supabase.from('shipments').insert(shipmentPayload);
          if (shipInsErr) throw shipInsErr;
        }
      }

      await recordAdminActivity({
        actorId: profile?.id || null,
        action: 'staff_order_fulfillment',
        entityType: 'order',
        entityId: selectedOrder.id,
        summary: `Order Staff updated ${selectedOrder.order_number} to ${nextStatus}`,
      });

      showToast(`Order ${selectedOrder.order_number} fulfillment saved.`, 'success');
      setSelectedOrder(null);
      await loadOrders();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Unable to update order fulfillment.'), 'error');
    } finally {
      setSavingOrder(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Order Fulfillment Workspace"
        subtitle="Process permitted orders, inspect delivery addresses, and manage shipment tracking without accessing payment or refund controls."
        breadcrumbs={[
          { label: 'Orders Dashboard', to: '/staff/orders' },
          { label: 'Order Fulfillment' },
        ]}
        actions={
          <button
            type="button"
            onClick={loadOrders}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 rounded-lg border border-surface-border bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, recipient, or city/PIN..."
            aria-label="Search orders"
            className="w-full rounded-md border border-surface-border bg-surface pl-9 pr-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand-orange focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter orders by fulfillment status"
          className="rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
        >
          <option value="all">All Permitted Statuses</option>
          {ORDER_STAFF_FULFILLMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState message="Loading authorized orders..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadOrders} />
      ) : (
        <DataTable
          rows={filteredOrders}
          columns={[
            {
              key: 'order_number',
              label: 'Order #',
              render: (o) => (
                <div>
                  <p className="font-mono text-sm font-bold text-ink">{o.order_number}</p>
                  <p className="text-xs text-ink-muted">{formatDateTime(o.placed_at)}</p>
                </div>
              ),
            },
            {
              key: 'delivery',
              label: 'Delivery Summary',
              render: (o) => {
                const delivery = formatShippingSnapshotSummary(o.shipping_address_snapshot);
                return (
                  <div className="text-xs">
                    <p className="font-semibold text-ink">{delivery.recipientName}</p>
                    <p className="text-ink-muted">{delivery.cityStatePin}</p>
                  </div>
                );
              },
            },
            {
              key: 'status',
              label: 'Fulfillment Status',
              render: (o) => <StatusBadge status={o.fulfillment_status} />,
            },
            {
              key: 'updated_at',
              label: 'Updated',
              render: (o) => (
                <span className="text-xs text-ink-muted">{formatDateTime(o.updated_at)}</span>
              ),
            },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              render: (o) => (
                <button
                  type="button"
                  onClick={() => openOrderDetail(o)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-surface-border px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Fulfill / Inspect
                </button>
              ),
            },
          ]}
          emptyComponent={
            <EmptyState
              title="No authorized orders found"
              description="Active fulfillment and recent orders permitted by RLS appear here."
            />
          }
        />
      )}

      {/* Order Fulfillment Modal */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => !savingOrder && setSelectedOrder(null)}
        title={`Fulfillment · ${selectedOrder?.order_number || ''}`}
        subtitle="Delivery & tracking details only (payments and refunds are Admin-only)."
        size="lg"
      >
        {selectedOrder && (
          <div className="space-y-5 text-sm">
            {detailLoading ? (
              <LoadingState message="Loading delivery details and line items..." />
            ) : (
              <>
                {/* Delivery Summary */}
                <div className="rounded-lg border border-surface-border bg-surface-subtle p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-ink-muted mb-1.5">
                    Delivery Destination
                  </p>
                  {(() => {
                    const snap = formatShippingSnapshotSummary(
                      fulfillmentContext?.shipping_address_snapshot ||
                        selectedOrder.shipping_address_snapshot
                    );
                    return (
                      <div className="space-y-0.5 text-xs text-ink-body">
                        <p className="font-semibold text-ink">
                          {fulfillmentContext?.customer_name || snap.recipientName}
                        </p>
                        <p>{snap.addressLine}</p>
                        <p>{snap.cityStatePin}</p>
                        <p>
                          Contact:{' '}
                          <span className="font-medium text-ink">
                            {fulfillmentContext?.recipient_phone || snap.phone}
                          </span>
                        </p>
                        {selectedOrder.customer_notes && (
                          <p className="mt-2 rounded bg-surface px-2.5 py-1.5 border border-surface-border text-ink">
                            <strong>Customer note:</strong> {selectedOrder.customer_notes}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Items to Pack (No Financial/Payment Columns) */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted mb-2">
                    Items to Pack ({orderItems.length})
                  </h3>
                  <ul className="divide-y divide-surface-border rounded-lg border border-surface-border">
                    {orderItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between px-3 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-ink">{item.product_name_snapshot}</p>
                          <p className="text-ink-muted">
                            {item.brand_name_snapshot} · SKU: {item.sku_snapshot} ·{' '}
                            {item.variant_description_snapshot}
                          </p>
                        </div>
                        <span className="rounded bg-surface-subtle px-2 py-1 font-bold tabular-nums text-ink">
                          Qty {item.quantity}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Fulfillment & Shipment Form */}
                <form onSubmit={handleSaveFulfillment} className="space-y-4 border-t border-surface-border pt-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                        Fulfillment Status
                      </label>
                      {canOrderStaffEditOrder(selectedOrder) ? (
                        <select
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value)}
                          className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                        >
                          {ORDER_STAFF_FULFILLMENT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          Refunded orders are locked by database policy.
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                        Shipment Status
                      </label>
                      <select
                        value={shipmentStatus}
                        onChange={(e) => setShipmentStatus(e.target.value)}
                        className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                      >
                        <option value="pending">pending</option>
                        <option value="packed">packed</option>
                        <option value="shipped">shipped</option>
                        <option value="in_transit">in transit</option>
                        <option value="out_for_delivery">out for delivery</option>
                        <option value="delivered">delivered</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                        Courier Partner
                      </label>
                      <input
                        type="text"
                        value={courierName}
                        onChange={(e) => setCourierName(e.target.value)}
                        placeholder="e.g. Delhivery"
                        className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                        Tracking Number
                      </label>
                      <input
                        type="text"
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="AWB / Tracking ID"
                        className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                        Tracking URL
                      </label>
                      <input
                        type="url"
                        value={trackingUrl}
                        onChange={(e) => setTrackingUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                      Handling / Dispatch Notes
                    </label>
                    <textarea
                      rows={2}
                      value={handlingNotes}
                      onChange={(e) => setHandlingNotes(e.target.value)}
                      placeholder="Internal packing or courier dispatch notes..."
                      className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingOrder}
                      onClick={() => setSelectedOrder(null)}
                      className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingOrder || !canOrderStaffEditOrder(selectedOrder)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-60"
                    >
                      <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                      {savingOrder ? 'Saving...' : 'Save Fulfillment'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
