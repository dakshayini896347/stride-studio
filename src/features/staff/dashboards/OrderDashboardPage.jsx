import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { PageHeader } from '../../../components/PageHeader';
import { StatCard } from '../../../components/StatCard';
import { DataTable } from '../../../components/DataTable';
import { StatusBadge } from '../../../components/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { formatDateTime } from '../../../utils/formatters';

export function OrderDashboardPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metrics, setMetrics] = useState({
    pendingFulfillment: 0,
    shippedOrders: 0,
    openReturns: 0,
    openTasksCount: 0,
  });
  const [fulfillmentQueue, setFulfillmentQueue] = useState([]);
  const [assignedTasks, setAssignedTasks] = useState([]);

  const loadDashboard = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      // Queries strictly respect Phase 3A Order Staff RLS (no profiles/payments/customer_addresses).
      const [pendingRes, shippedRes, returnsRes, queueRes, tasksRes] = await Promise.all([
        supabase
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .in('fulfillment_status', ['pending', 'confirmed', 'processing', 'ready_to_ship']),
        supabase
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('fulfillment_status', 'shipped'),
        supabase
          .from('return_requests')
          .select('id', { count: 'exact', head: true })
          .in('status', ['requested', 'approved', 'received']),
        supabase
          .from('orders')
          .select('id, order_number, fulfillment_status, shipping_address_snapshot, placed_at')
          .in('fulfillment_status', [
            'pending',
            'confirmed',
            'processing',
            'ready_to_ship',
            'shipped',
            'return_requested',
          ])
          .order('placed_at', { ascending: false })
          .limit(8),
        supabase
          .from('staff_tasks')
          .select('id, title, priority, status, created_at')
          .in('status', ['open', 'in_progress'])
          .order('created_at', { ascending: false })
          .limit(6),
      ]);

      const firstError =
        pendingRes.error ||
        shippedRes.error ||
        returnsRes.error ||
        queueRes.error ||
        tasksRes.error;
      if (firstError) throw firstError;

      const tasks = tasksRes.data || [];

      setMetrics({
        pendingFulfillment: pendingRes.count || 0,
        shippedOrders: shippedRes.count || 0,
        openReturns: returnsRes.count || 0,
        openTasksCount: tasks.length,
      });
      setFulfillmentQueue(queueRes.data || []);
      setAssignedTasks(tasks);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load Order Staff dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <div>
      <PageHeader
        title="Order Staff Dashboard"
        subtitle={`Welcome back, ${profile?.full_name || 'Order Staff'}. Track active orders awaiting packing, dispatch, and return handling.`}
        breadcrumbs={[{ label: 'Staff Portal' }, { label: 'Orders Dashboard' }]}
        actions={
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {loading ? (
        <LoadingState message="Loading fulfillment queue..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDashboard} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="To Pack / Dispatch"
              value={metrics.pendingFulfillment}
              hint="Pending through ready-to-ship"
              icon={ShoppingBag}
              highlight
            />
            <StatCard
              label="In Transit"
              value={metrics.shippedOrders}
              hint="Orders currently marked shipped"
              icon={Truck}
            />
            <StatCard
              label="Open Return Requests"
              value={metrics.openReturns}
              hint="Requested, approved, or received"
              icon={RotateCcw}
            />
            <StatCard
              label="Assigned Open Tasks"
              value={metrics.openTasksCount}
              hint="Fulfillment tasks assigned to you"
              icon={ClipboardList}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <div className="mb-3 flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-brand-orange-text" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold uppercase tracking-wide text-ink">
                  Active Fulfillment Queue
                </h2>
              </div>
              <DataTable
                rows={fulfillmentQueue}
                columns={[
                  {
                    key: 'order_number',
                    label: 'Order / Destination',
                    render: (o) => {
                      const city = o.shipping_address_snapshot?.city;
                      const state = o.shipping_address_snapshot?.state;
                      return (
                        <div>
                          <p className="font-semibold text-ink">{o.order_number}</p>
                          <p className="text-xs text-ink-muted">
                            {city || state ? [city, state].filter(Boolean).join(', ') : 'Delivery order'}
                          </p>
                        </div>
                      );
                    },
                  },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (o) => <StatusBadge status={o.fulfillment_status} />,
                  },
                  {
                    key: 'placed_at',
                    label: 'Placed',
                    render: (o) => (
                      <span className="text-xs text-ink-muted">{formatDateTime(o.placed_at)}</span>
                    ),
                  },
                ]}
                emptyComponent={
                  <EmptyState
                    title="Fulfillment queue is clear"
                    description="No active orders currently require packing or dispatch."
                  />
                }
              />
            </div>

            <div>
              <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-wide text-ink">
                Assigned Tasks
              </h2>
              <DataTable
                rows={assignedTasks}
                columns={[
                  {
                    key: 'title',
                    label: 'Task',
                    render: (t) => <span className="font-semibold text-ink">{t.title}</span>,
                  },
                  {
                    key: 'priority',
                    label: 'Priority',
                    render: (t) => (
                      <StatusBadge
                        status={t.priority === 'urgent' ? 'critical' : t.priority}
                        label={t.priority}
                      />
                    ),
                  },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (t) => (
                      <StatusBadge
                        status={t.status === 'completed' ? 'delivered' : t.status}
                        label={t.status.replace(/_/g, ' ')}
                      />
                    ),
                  },
                ]}
                emptyComponent={
                  <EmptyState
                    title="No assigned fulfillment tasks"
                    description="Tasks assigned to you or the Order Staff role will appear here."
                  />
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
