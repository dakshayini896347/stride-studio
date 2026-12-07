import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  FolderTree,
  Package,
  ReceiptIndianRupee,
  ShoppingBag,
  Truck,
  Warehouse,
} from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge, StockIndicator } from '../../components/StatusBadge';
import { formatDateTime, formatINR } from '../../utils/formatters';

export function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metrics, setMetrics] = useState({
    totalProducts: 0,
    activeProducts: 0,
    totalBrands: 0,
    totalCategories: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    totalOrders: 0,
    capturedRevenue: 0,
    taxConfigured: false,
    shippingConfigured: false,
  });
  const [lowStockItems, setLowStockItems] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [
        productsRes,
        activeProductsRes,
        brandsRes,
        categoriesRes,
        inventoryRes,
        ordersRes,
        settingsRes,
        activityRes,
      ] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }),
        supabase
          .from('products')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'active'),
        supabase
          .from('brands')
          .select('id', { count: 'exact', head: true })
          .eq('is_archived', false),
        supabase.from('categories').select('id', { count: 'exact', head: true }),
        supabase
          .from('inventory')
          .select(
            'id, quantity, low_stock_threshold, product_variants(id, sku, size, color, products(id, name))'
          ),
        supabase
          .from('orders')
          .select('id, total_amount, payment_status, fulfillment_status'),
        supabase
          .from('store_settings')
          .select('*')
          .eq('id', 1)
          .maybeSingle(),
        supabase
          .from('activity_logs')
          .select('id, action, entity_type, summary, created_at')
          .order('created_at', { ascending: false })
          .limit(8),
      ]);

      const firstError =
        productsRes.error ||
        activeProductsRes.error ||
        brandsRes.error ||
        categoriesRes.error ||
        inventoryRes.error ||
        ordersRes.error ||
        settingsRes.error ||
        activityRes.error;

      if (firstError) throw firstError;

      const invRows = inventoryRes.data || [];
      const lowOrOut = invRows.filter((r) => r.quantity <= r.low_stock_threshold);
      const outCount = invRows.filter((r) => r.quantity === 0).length;

      const orderRows = ordersRes.data || [];
      // Only count orders with confirmed/collected payment and non-cancelled fulfillment as revenue
      const validRevenue = orderRows
        .filter(
          (o) =>
            ['captured', 'cod_collected'].includes(o.payment_status) &&
            o.fulfillment_status !== 'cancelled' &&
            o.fulfillment_status !== 'refunded'
        )
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

      setMetrics({
        totalProducts: productsRes.count || 0,
        activeProducts: activeProductsRes.count || 0,
        totalBrands: brandsRes.count || 0,
        totalCategories: categoriesRes.count || 0,
        lowStockCount: lowOrOut.length,
        outOfStockCount: outCount,
        totalOrders: orderRows.length,
        capturedRevenue: validRevenue,
        taxConfigured: Boolean(settingsRes.data?.tax_configured),
        demoTaxMode: Boolean(settingsRes.data?.demo_tax_mode),
        shippingConfigured: Boolean(settingsRes.data?.shipping_configured),
      });

      setLowStockItems(lowOrOut.slice(0, 6));
      setRecentActivity(activityRes.data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load dashboard metrics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) return <LoadingState message="Loading live store metrics..." />;
  if (error) return <ErrorState message={error} onRetry={fetchDashboard} />;

  return (
    <div>
      <PageHeader
        title="Dashboard Overview"
        subtitle="Live operational metrics queried directly from Supabase PostgreSQL."
        actions={
          <Link
            to="/admin/products"
            className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
          >
            Manage Products
          </Link>
        }
      />

      {(!metrics.taxConfigured || !metrics.shippingConfigured) && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          {!metrics.taxConfigured && (
            <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <ReceiptIndianRupee className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {metrics.demoTaxMode
                    ? 'College Demo Tax Mode Active (0% Tax)'
                    : 'Tax configuration incomplete'}
                </p>
                <p className="mt-0.5 text-amber-900">
                  {metrics.demoTaxMode
                    ? 'COLLEGE DEMO — NOT A GST TAX INVOICE. Disable demo mode and configure GSTIN/GST rates before commercial launch. '
                    : 'GSTIN, seller legal identity, and verified GST rates are required before issuing live invoices. '}
                  <Link to="/admin/tax" className="font-semibold underline">
                    Review Tax Setup
                  </Link>
                </p>
              </div>
            </div>
          )}
          {!metrics.shippingConfigured && (
            <div className="flex items-start gap-3 rounded-lg border border-surface-border bg-surface p-3.5 text-xs text-ink-body">
              <Truck className="h-4 w-4 shrink-0 text-ink-muted mt-0.5" />
              <div>
                <p className="font-semibold text-ink">Shipping settings unconfigured</p>
                <p className="mt-0.5 text-ink-muted">
                  Courier partners, PIN coverage, and rates are not yet set.{' '}
                  <Link to="/admin/shipping" className="font-semibold text-brand-orange-text underline">
                    Configure Shipping
                  </Link>
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Products"
          value={metrics.totalProducts}
          hint={`${metrics.activeProducts} active · ${metrics.totalProducts - metrics.activeProducts} draft/archived`}
          icon={Package}
        />
        <StatCard
          label="Brands & Categories"
          value={`${metrics.totalBrands} / ${metrics.totalCategories}`}
          hint="Active brands / taxonomy nodes"
          icon={Award}
        />
        <StatCard
          label="Low / Out of Stock Variants"
          value={metrics.lowStockCount}
          hint={`${metrics.outOfStockCount} out of stock`}
          icon={Warehouse}
          highlight={metrics.lowStockCount > 0}
        />
        <StatCard
          label="Orders & Captured Revenue"
          value={metrics.totalOrders === 0 ? '0' : formatINR(metrics.capturedRevenue)}
          hint={
            metrics.totalOrders === 0
              ? 'No orders yet (customer checkout is a later phase)'
              : `${metrics.totalOrders} total order(s); paid & non-cancelled revenue only`
          }
          icon={ShoppingBag}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-surface-border bg-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-ink flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-brand-orange-text" />
              Low-Stock & Out-of-Stock Variants
            </h2>
            <Link to="/admin/inventory" className="text-xs font-semibold text-brand-orange-text hover:underline">
              Open Inventory
            </Link>
          </div>
          {lowStockItems.length === 0 ? (
            <EmptyState
              title="No low-stock alerts"
              description="Variants at or below their low-stock threshold will appear here."
            />
          ) : (
            <ul className="divide-y divide-surface-border">
              {lowStockItems.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">
                      {item.product_variants?.products?.name || 'Product'}
                    </p>
                    <p className="text-xs text-ink-muted">
                      SKU: {item.product_variants?.sku} · Size {item.product_variants?.size} ·{' '}
                      {item.product_variants?.color}
                    </p>
                  </div>
                  <StockIndicator quantity={item.quantity} threshold={item.low_stock_threshold} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-surface-border bg-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-ink flex items-center gap-2">
              <FolderTree className="h-4 w-4 text-ink-muted" />
              Recent Admin Activity
            </h2>
            <Link to="/admin/activity-logs" className="text-xs font-semibold text-brand-orange-text hover:underline">
              View All
            </Link>
          </div>
          {recentActivity.length === 0 ? (
            <EmptyState
              title="No activity recorded yet"
              description="Create a brand, product, or stock adjustment to populate the audit log."
            />
          ) : (
            <ul className="divide-y divide-surface-border">
              {recentActivity.map((log) => (
                <li key={log.id} className="py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink">{log.summary}</span>
                    <StatusBadge status="info" label={log.action} />
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {log.entity_type} · {formatDateTime(log.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
