import { useCallback, useEffect, useState } from 'react';
import { ArrowUpDown, History, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StockIndicator, StatusBadge } from '../../components/StatusBadge';
import { formatDateTime } from '../../utils/formatters';
import { recordAdminActivity } from '../../utils/activityLogger';

export function InventoryPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('stock'); // 'stock' | 'movements'
  const [stockRows, setStockRows] = useState([]);
  const [movements, setMovements] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [onlyLow, setOnlyLow] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [delta, setDelta] = useState('');
  const [movementType, setMovementType] = useState('restock');
  const [reason, setReason] = useState('');
  const [thresholdInput, setThresholdInput] = useState('5');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [varRes, movRes] = await Promise.all([
        supabase
          .from('product_variants')
          .select(
            'id, sku, size, color, is_active, products(id, name, brands(name)), inventory(id, quantity, low_stock_threshold)'
          )
          .order('sku', { ascending: true }),
        supabase
          .from('stock_movements')
          .select(
            'id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source, created_at, product_variants(sku, size, color, products(name)), profiles(email, full_name)'
          )
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (varRes.error) throw varRes.error;
      if (movRes.error) throw movRes.error;
      setStockRows(varRes.data || []);
      setMovements(movRes.data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load inventory data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredStock = stockRows.filter((row) => {
    const qty = row.inventory?.quantity ?? 0;
    const threshold = row.inventory?.low_stock_threshold ?? 5;
    if (onlyLow && qty > threshold) return false;
    if (!debouncedSearch.trim()) return true;
    const q = debouncedSearch.trim().toLowerCase();
    return (
      row.sku?.toLowerCase().includes(q) ||
      row.products?.name?.toLowerCase().includes(q) ||
      row.color?.toLowerCase().includes(q)
    );
  });

  function openAdjust(row) {
    setAdjustTarget(row);
    setDelta('');
    setMovementType('restock');
    setReason('');
    setThresholdInput(String(row.inventory?.low_stock_threshold ?? 5));
  }

  async function handleAdjustSubmit(e) {
    e.preventDefault();
    if (!adjustTarget) return;

    const parsedDelta = Number(delta);
    const parsedThreshold = Number(thresholdInput);
    if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0) {
      return showToast('Low-stock threshold must be a whole number >= 0.', 'error');
    }

    setSaving(true);
    try {
      if (parsedDelta !== 0) {
        if (!Number.isInteger(parsedDelta)) {
          throw new Error('Quantity adjustment must be a whole integer.');
        }
        if (!reason.trim()) {
          throw new Error('Provide an audit reason for the stock change.');
        }
        const { error: rpcErr } = await supabase.rpc('adjust_variant_stock', {
          p_variant_id: adjustTarget.id,
          p_quantity_delta: parsedDelta,
          p_movement_type: movementType,
          p_reason: reason.trim(),
          p_source: 'admin_inventory',
        });
        if (rpcErr) throw rpcErr;

        await recordAdminActivity({
          action: 'stock_adjust',
          entityType: 'product_variant',
          entityId: adjustTarget.id,
          summary: `Adjusted SKU ${adjustTarget.sku} by ${parsedDelta > 0 ? '+' : ''}${parsedDelta} (${movementType})`,
        });
      }

      if (parsedThreshold !== (adjustTarget.inventory?.low_stock_threshold ?? 5)) {
        if (adjustTarget.inventory?.id) {
          const { error: tErr } = await supabase
            .from('inventory')
            .update({ low_stock_threshold: parsedThreshold })
            .eq('variant_id', adjustTarget.id);
          if (tErr) throw tErr;
        } else {
          const { error: iErr } = await supabase
            .from('inventory')
            .insert({ variant_id: adjustTarget.id, quantity: 0, low_stock_threshold: parsedThreshold });
          if (iErr) throw iErr;
        }
      }

      showToast('Inventory updated with movement log.', 'success');
      setAdjustTarget(null);
      loadData();
    } catch (err) {
      showToast(normalizeSupabaseError(err, err.message || 'Stock adjustment failed.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  const stockColumns = [
    {
      key: 'sku',
      label: 'SKU / Variant',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-ink">{row.sku}</p>
          <p className="text-xs text-ink-muted">
            Size {row.size} · {row.color}
          </p>
        </div>
      ),
    },
    {
      key: 'product',
      label: 'Product',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink">{row.products?.name || '—'}</p>
          <p className="text-xs text-ink-muted">{row.products?.brands?.name || '—'}</p>
        </div>
      ),
    },
    {
      key: 'stock',
      label: 'Stock Level',
      render: (row) => (
        <StockIndicator
          quantity={row.inventory?.quantity ?? 0}
          threshold={row.inventory?.low_stock_threshold ?? 5}
        />
      ),
    },
    {
      key: 'threshold',
      label: 'Low Alert At',
      render: (row) => (
        <span className="text-xs tabular-nums text-ink-muted">
          ≤ {row.inventory?.low_stock_threshold ?? 5}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => openAdjust(row)}
          className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-semibold text-ink hover:bg-surface-subtle"
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          Adjust Stock
        </button>
      ),
    },
  ];

  const movementColumns = [
    {
      key: 'created_at',
      label: 'Timestamp',
      render: (row) => <span className="text-xs text-ink-muted">{formatDateTime(row.created_at)}</span>,
    },
    {
      key: 'variant',
      label: 'Variant',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-ink">{row.product_variants?.sku}</p>
          <p className="text-xs text-ink-muted">{row.product_variants?.products?.name}</p>
        </div>
      ),
    },
    {
      key: 'type',
      label: 'Movement',
      render: (row) => <StatusBadge status="info" label={row.movement_type} />,
    },
    {
      key: 'delta',
      label: 'Change',
      render: (row) => (
        <span
          className={`font-mono text-xs font-bold tabular-nums ${
            row.quantity_delta > 0 ? 'text-emerald-700' : 'text-red-700'
          }`}
        >
          {row.quantity_delta > 0 ? `+${row.quantity_delta}` : row.quantity_delta} ({row.quantity_before} →{' '}
          {row.quantity_after})
        </span>
      ),
    },
    {
      key: 'reason',
      label: 'Reason & Actor',
      render: (row) => (
        <div className="text-xs">
          <p className="text-ink">{row.reason}</p>
          <p className="text-ink-muted">{row.profiles?.email || 'Admin'}</p>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Inventory & Stock Movements"
        subtitle="Track variant-level stock quantities and append-only movement history."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Inventory' }]}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-surface-border">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('stock')}
            className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 ${
              tab === 'stock'
                ? 'border-brand-orange text-ink'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            Variant Stock ({stockRows.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 ${
              tab === 'movements'
                ? 'border-brand-orange text-ink'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Movement Audit Log ({movements.length})
          </button>
        </div>
      </div>

      {tab === 'stock' && (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm w-full">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by SKU, product, or color..."
              className="w-full rounded-lg border border-surface-border bg-surface pl-9 pr-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted cursor-pointer">
            <input
              type="checkbox"
              checked={onlyLow}
              onChange={(e) => setOnlyLow(e.target.checked)}
            />
            Low / out-of-stock only
          </label>
        </div>
      )}

      {loading ? (
        <LoadingState message="Loading inventory..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : tab === 'stock' ? (
        <DataTable
          columns={stockColumns}
          rows={filteredStock}
          emptyComponent={
            <EmptyState
              title="No variant stock records"
              description="Add size and color variants under Products to begin tracking inventory."
            />
          }
        />
      ) : (
        <DataTable
          columns={movementColumns}
          rows={movements}
          emptyComponent={
            <EmptyState
              title="No stock movements logged"
              description="Every stock adjustment via the atomic RPC is recorded permanently here."
            />
          }
        />
      )}

      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        size="md"
        title={`Adjust Stock: ${adjustTarget?.sku || ''}`}
        subtitle={`Current stock: ${adjustTarget?.inventory?.quantity ?? 0} unit(s)`}
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                Movement Type
              </label>
              <select
                value={movementType}
                onChange={(e) => setMovementType(e.target.value)}
                className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"
              >
                <option value="restock">Restock (+)</option>
                <option value="adjustment">Manual Adjustment (+/-)</option>
                <option value="damage_loss">Damage / Loss (-)</option>
                <option value="return_restock">Return Restock (+)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                Quantity Change (e.g. +10 or -2)
              </label>
              <input
                type="number"
                step="1"
                value={delta}
                onChange={(e) => setDelta(e.target.value)}
                placeholder="0 (leave 0 to update threshold only)"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
              Audit Reason (required when changing stock)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Supplier invoice #INV-42 stock intake"
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
              Low-Stock Alert Threshold
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              onClick={() => setAdjustTarget(null)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink disabled:opacity-50"
            >
              {saving ? 'Applying...' : 'Apply Stock Update'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
