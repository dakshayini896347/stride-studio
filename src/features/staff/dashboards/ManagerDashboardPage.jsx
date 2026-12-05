import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  ClipboardList,
  Package,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { PageHeader } from '../../../components/PageHeader';
import { StatCard } from '../../../components/StatCard';
import { DataTable } from '../../../components/DataTable';
import { StatusBadge } from '../../../components/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { formatDateTime, formatINR } from '../../../utils/formatters';

export function ManagerDashboardPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metrics, setMetrics] = useState({
    activeProducts: 0,
    lowStockCount: 0,
    activeOrdersCount: 0,
    openReturnsCount: 0,
    openTasksCount: 0,
  });
  const [recentOrders, setRecentOrders] = useState([]);
  const [openTasks, setOpenTasks] = useState([]);
  const [alerts, setAlerts] = useState([]);

  const loadDashboard = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      const [
        productsRes,
        inventoryRes,
        activeOrdersRes,
        recentOrdersRes,
        returnsRes,
        tasksRes,
        alertsRes,
      ] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'active'),
        supabase.from('inventory').select('quantity, low_stock_threshold'),
        supabase
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .in('fulfillment_status', ['pending', 'confirmed', 'processing', 'ready_to_ship']),
        supabase
          .from('orders')
          .select('id, order_number, fulfillment_status, total_amount, placed_at')
          .order('placed_at', { ascending: false })
          .limit(6),
        supabase
          .from('return_requests')
          .select('id', { count: 'exact', head: true })
          .in('status', ['requested', 'approved', 'received']),
        supabase
          .from('staff_tasks')
          .select('id, title, priority, status, assigned_role, due_at, created_at')
          .in('status', ['open', 'in_progress'])
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('admin_notifications')
          .select('id, title, message, severity, created_at')
          .eq('is_read', false)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      const firstError =
        productsRes.error ||
        inventoryRes.error ||
        activeOrdersRes.error ||
        recentOrdersRes.error ||
        returnsRes.error ||
        tasksRes.error ||
        alertsRes.error;
      if (firstError) throw firstError;

      const lowStockCount = (inventoryRes.data || []).filter(
        (row) => Number(row.quantity) <= Number(row.low_stock_threshold)
      ).length;

      const taskRows = tasksRes.data || [];

      setMetrics({
        activeProducts: productsRes.count || 0,
        lowStockCount,
        activeOrdersCount: activeOrdersRes.count || 0,
        openReturnsCount: returnsRes.count || 0,
        openTasksCount: taskRows.length,
      });
      setRecentOrders(recentOrdersRes.data || []);
      setOpenTasks(taskRows);
      setAlerts(alertsRes.data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load Manager dashboard metrics.'));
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
        title="Manager Dashboard"
        subtitle={`Welcome back, ${profile?.full_name || 'Store Manager'}. Operational overview across catalog, inventory, orders, and team tasks.`}
        breadcrumbs={[{ label: 'Staff Portal' }, { label: 'Manager Dashboard' }]}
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
        <LoadingState message="Loading manager operational overview..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDashboard} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Active Orders Queue"
              value={metrics.activeOrdersCount}
              hint={`${metrics.openReturnsCount} open return/exchange request(s)`}
              icon={ShoppingBag}
              highlight
            />
            <StatCard
              label="Low / Out-of-Stock SKUs"
              value={metrics.lowStockCount}
              hint="Variants at or below threshold"
              icon={AlertTriangle}
            />
            <StatCard
              label="Active Products"
              value={metrics.activeProducts}
              hint="Published catalog items"
              icon={Package}
            />
            <StatCard
              label="Open Staff Tasks"
              value={metrics.openTasksCount}
              hint="Active open & in-progress items"
              icon={ClipboardList}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-wide text-ink">
                Recent Orders
              </h2>
              <DataTable
                rows={recentOrders}
                columns={[
                  {
                    key: 'order_number',
                    label: 'Order',
                    render: (r) => <span className="font-semibold text-ink">{r.order_number}</span>,
                  },
                  {
                    key: 'status',
                    label: 'Fulfillment',
                    render: (r) => <StatusBadge status={r.fulfillment_status} />,
                  },
                  {
                    key: 'total',
                    label: 'Total',
                    render: (r) => formatINR(r.total_amount),
                  },
                  {
                    key: 'placed_at',
                    label: 'Placed',
                    render: (r) => (
                      <span className="text-xs text-ink-muted">{formatDateTime(r.placed_at)}</span>
                    ),
                  },
                ]}
                emptyComponent={
                  <EmptyState
                    title="No recent orders"
                    description="Customer orders placed in the storefront will appear here."
                  />
                }
              />
            </div>

            <div>
              <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-wide text-ink">
                Open Team Tasks
              </h2>
              <DataTable
                rows={openTasks}
                columns={[
                  {
                    key: 'title',
                    label: 'Task',
                    render: (t) => (
                      <div>
                        <p className="font-semibold text-ink">{t.title}</p>
                        <p className="text-xs text-ink-muted capitalize">
                          {t.assigned_role ? t.assigned_role.replace(/_/g, ' ') : 'Direct assignee'}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'priority',
                    label: 'Priority',
                    render: (t) => <StatusBadge status={t.priority === 'urgent' ? 'critical' : t.priority} label={t.priority} />,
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
                    title="No open staff tasks"
                    description="Operational tasks assigned to staff roles will appear here."
                  />
                }
              />
            </div>
          </div>

          <div className="rounded-lg border border-surface-border bg-surface p-5">
            <div className="mb-3 flex items-center gap-2">
              <Bell className="h-4 w-4 text-brand-orange-text" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold uppercase tracking-wide text-ink">
                Unread Operational Alerts
              </h2>
            </div>
            {alerts.length === 0 ? (
              <p className="text-sm text-ink-muted">No unread operational notifications.</p>
            ) : (
              <ul className="divide-y divide-surface-border">
                {alerts.map((alert) => (
                  <li key={alert.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-ink">{alert.title}</p>
                      <p className="text-xs text-ink-muted">{alert.message}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={alert.severity} />
                      <span className="text-xs text-ink-muted">{formatDateTime(alert.created_at)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
