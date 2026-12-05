import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  ClipboardList,
  History,
  RefreshCw,
  Warehouse,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { PageHeader } from '../../../components/PageHeader';
import { StatCard } from '../../../components/StatCard';
import { DataTable } from '../../../components/DataTable';
import { StatusBadge, StockIndicator } from '../../../components/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { formatDateTime } from '../../../utils/formatters';

export function InventoryDashboardPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metrics, setMetrics] = useState({
    activeSkus: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    openTasksCount: 0,
  });
  const [lowStockRows, setLowStockRows] = useState([]);
  const [recentMovements, setRecentMovements] = useState([]);
  const [assignedTasks, setAssignedTasks] = useState([]);

  const loadDashboard = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      const [variantsRes, inventoryRes, movementsRes, tasksRes] = await Promise.all([
        supabase
          .from('product_variants')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true),
        supabase
          .from('inventory')
          .select(
            'id, variant_id, quantity, low_stock_threshold, updated_at, product_variants(sku, size, color, products(name))'
          )
          .order('quantity', { ascending: true }),
        supabase
          .from('stock_movements')
          .select(
            'id, movement_type, quantity_delta, quantity_after, reason, created_at, product_variants(sku)'
          )
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('staff_tasks')
          .select('id, title, priority, status, created_at')
          .in('status', ['open', 'in_progress'])
          .order('created_at', { ascending: false })
          .limit(6),
      ]);

      const firstError =
        variantsRes.error || inventoryRes.error || movementsRes.error || tasksRes.error;
      if (firstError) throw firstError;

      const allInventory = inventoryRes.data || [];
      const outOfStockCount = allInventory.filter((r) => Number(r.quantity) <= 0).length;
      const lowStockFiltered = allInventory.filter(
        (r) => Number(r.quantity) > 0 && Number(r.quantity) <= Number(r.low_stock_threshold)
      );
      const alertItems = allInventory
        .filter((r) => Number(r.quantity) <= Number(r.low_stock_threshold))
        .slice(0, 8);
      const tasks = tasksRes.data || [];

      setMetrics({
        activeSkus: variantsRes.count || 0,
        lowStockCount: lowStockFiltered.length,
        outOfStockCount,
        openTasksCount: tasks.length,
      });
      setLowStockRows(alertItems);
      setRecentMovements(movementsRes.data || []);
      setAssignedTasks(tasks);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load inventory dashboard data.'));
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
        title="Inventory Staff Dashboard"
        subtitle={`Welcome back, ${profile?.full_name || 'Inventory Staff'}. Monitor SKU levels, stock alerts, movements, and assigned tasks.`}
        breadcrumbs={[{ label: 'Staff Portal' }, { label: 'Inventory Dashboard' }]}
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
        <LoadingState message="Loading stock health and movements..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDashboard} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Active SKUs"
              value={metrics.activeSkus}
              hint="Enabled size/color variants"
              icon={Boxes}
              highlight
            />
            <StatCard
              label="Low Stock Alerts"
              value={metrics.lowStockCount}
              hint="Above 0 and at/below threshold"
              icon={AlertTriangle}
            />
            <StatCard
              label="Out of Stock"
              value={metrics.outOfStockCount}
              hint="SKUs requiring restock"
              icon={Warehouse}
            />
            <StatCard
              label="Assigned Open Tasks"
              value={metrics.openTasksCount}
              hint="Inventory tasks assigned to you"
              icon={ClipboardList}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-wide text-ink">
                Low & Out-of-Stock SKUs
              </h2>
              <DataTable
                rows={lowStockRows}
                columns={[
                  {
                    key: 'sku',
                    label: 'Product / SKU',
                    render: (r) => (
                      <div>
                        <p className="font-semibold text-ink">
                          {r.product_variants?.products?.name || 'Footwear Variant'}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {r.product_variants?.sku || '—'} · Size {r.product_variants?.size || '—'} ·{' '}
                          {r.product_variants?.color || '—'}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'stock',
                    label: 'Status',
                    render: (r) => (
                      <StockIndicator
                        quantity={r.quantity}
                        threshold={r.low_stock_threshold}
                      />
                    ),
                  },
                ]}
                emptyComponent={
                  <EmptyState
                    title="All SKUs are above threshold"
                    description="No low-stock or out-of-stock footwear variants detected."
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
                    title="No assigned inventory tasks"
                    description="Tasks assigned to you or the Inventory Staff role will appear here."
                  />
                }
              />
            </div>
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2">
              <History className="h-4 w-4 text-brand-orange-text" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold uppercase tracking-wide text-ink">
                Recent Stock Movements
              </h2>
            </div>
            <DataTable
              rows={recentMovements}
              columns={[
                {
                  key: 'sku',
                  label: 'SKU',
                  render: (m) => (
                    <span className="font-semibold text-ink">
                      {m.product_variants?.sku || '—'}
                    </span>
                  ),
                },
                {
                  key: 'movement_type',
                  label: 'Type',
                  render: (m) => <StatusBadge status="info" label={m.movement_type.replace(/_/g, ' ')} />,
                },
                {
                  key: 'delta',
                  label: 'Delta / After',
                  render: (m) => (
                    <span className="tabular-nums font-medium text-ink">
                      {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta} →{' '}
                      {m.quantity_after}
                    </span>
                  ),
                },
                {
                  key: 'reason',
                  label: 'Reason',
                  render: (m) => <span className="text-xs text-ink-muted">{m.reason}</span>,
                },
                {
                  key: 'created_at',
                  label: 'Time',
                  render: (m) => (
                    <span className="text-xs text-ink-muted">{formatDateTime(m.created_at)}</span>
                  ),
                },
              ]}
              emptyComponent={
                <EmptyState
                  title="No stock movements recorded yet"
                  description="Stock receipts, sales deductions, and adjustments appear here."
                />
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
