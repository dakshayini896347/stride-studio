import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, History, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useDebounce } from '../../../hooks/useDebounce';
import { useToast } from '../../../hooks/useToast';
import { PageHeader } from '../../../components/PageHeader';
import { DataTable } from '../../../components/DataTable';
import { Modal } from '../../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { StatusBadge, StockIndicator } from '../../../components/StatusBadge';
import { formatDateTime } from '../../../utils/formatters';
import { recordAdminActivity } from '../../../utils/activityLogger';
import { INVENTORY_MOVEMENT_TYPES, validateStockAdjustmentInput } from '../workspaceHelpers';

export function InventoryWorkspacePage() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('stock'); // 'stock' | 'movements'
  const [variants, setVariants] = useState([]);
  const [movements, setMovements] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Stock adjustment modal state
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [delta, setDelta] = useState('');
  const [movementType, setMovementType] = useState('restock');
  const [reason, setReason] = useState('');
  const [thresholdInput, setThresholdInput] = useState('5');
  const [saving, setSaving] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      // Strictly query Inventory Staff RLS-authorized tables only (no orders/profiles/payments).
      const [varRes, movRes] = await Promise.all([
        supabase
          .from('product_variants')
          .select(
            'id, sku, size, color, is_active, products(id, name, status, brands(name)), inventory(id, quantity, low_stock_threshold)'
          )
          .order('sku', { ascending: true }),
        supabase
          .from('stock_movements')
          .select(
            'id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source, created_at, product_variants(sku, size, color, products(name))'
          )
          .order('created_at', { ascending: false })
          .limit(60),
      ]);

      if (varRes.error) throw varRes.error;
      if (movRes.error) throw movRes.error;
      setVariants(varRes.data || []);
      setMovements(movRes.data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load inventory workspace data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const filteredStock = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return variants.filter((row) => {
      const qty = row.inventory?.quantity ?? 0;
      const threshold = row.inventory?.low_stock_threshold ?? 5;
      if (onlyLowStock && qty > threshold) return false;

      if (!q) return true;
      return (
        String(row.sku || '').toLowerCase().includes(q) ||
        String(row.products?.name || '').toLowerCase().includes(q) ||
        String(row.products?.brands?.name || '').toLowerCase().includes(q) ||
        String(row.color || '').toLowerCase().includes(q)
      );
    });
  }, [variants, onlyLowStock, debouncedSearch]);

  function openAdjustModal(row) {
    setAdjustTarget(row);
    setDelta('');
    setMovementType('restock');
    setReason('');
    setThresholdInput(String(row.inventory?.low_stock_threshold ?? 5));
  }

  async function handleAdjustSubmit(e) {
    e.preventDefault();
    if (!adjustTarget || !supabase) return;

    const validationErr = validateStockAdjustmentInput({
      delta,
      movementType,
      reason,
      threshold: thresholdInput,
    });
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }

    const parsedThreshold = Number(thresholdInput);
    const hasDelta = delta !== '' && delta !== null && delta !== undefined;
    const parsedDelta = hasDelta ? Number(delta) : 0;

    if (!hasDelta && parsedThreshold === (adjustTarget.inventory?.low_stock_threshold ?? 5)) {
      showToast('Enter a quantity delta or change the low-stock threshold.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (hasDelta && parsedDelta !== 0) {
        // Authorized stock quantity mutation strictly via adjust_variant_stock() RPC.
        const { error: rpcErr } = await supabase.rpc('adjust_variant_stock', {
          p_variant_id: adjustTarget.id,
          p_quantity_delta: parsedDelta,
          p_movement_type: movementType,
          p_reason: reason.trim(),
          p_source: 'staff_inventory',
        });
        if (rpcErr) throw rpcErr;

        await recordAdminActivity({
          actorId: profile?.id || null,
          action: 'staff_stock_adjust',
          entityType: 'product_variant',
          entityId: adjustTarget.id,
          summary: `Inventory Staff adjusted SKU ${adjustTarget.sku} by ${
            parsedDelta > 0 ? '+' : ''
          }${parsedDelta} (${movementType})`,
        });
      }

      if (parsedThreshold !== (adjustTarget.inventory?.low_stock_threshold ?? 5)) {
        if (adjustTarget.inventory?.id) {
          const { error: thrErr } = await supabase
            .from('inventory')
            .update({ low_stock_threshold: parsedThreshold })
            .eq('variant_id', adjustTarget.id);
          if (thrErr) throw thrErr;
        } else {
          const { error: insErr } = await supabase.from('inventory').insert({
            variant_id: adjustTarget.id,
            quantity: 0,
            low_stock_threshold: parsedThreshold,
          });
          if (insErr) throw insErr;
        }
      }

      showToast('Stock and movement history updated.', 'success');
      setAdjustTarget(null);
      await loadWorkspace();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Stock adjustment failed.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Stock & Movements Workspace"
        subtitle="Inspect product SKUs, adjust live stock strictly through adjust_variant_stock(), and audit stock movements."
        breadcrumbs={[
          { label: 'Inventory Dashboard', to: '/staff/inventory' },
          { label: 'Stock & Movements' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadWorkspace}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setTab('stock')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wide ${
                tab === 'stock'
                  ? 'bg-ink text-white'
                  : 'border border-surface-border bg-surface text-ink hover:bg-surface-subtle'
              }`}
            >
              SKU Stock ({variants.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('movements')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wide ${
                tab === 'movements'
                  ? 'bg-ink text-white'
                  : 'border border-surface-border bg-surface text-ink hover:bg-surface-subtle'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Movement Log ({movements.length})
            </button>
          </div>
        }
      />

      {tab === 'stock' && (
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
              placeholder="Search SKU, product name, brand, or colour..."
              aria-label="Search inventory variants"
              className="w-full rounded-md border border-surface-border bg-surface pl-9 pr-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand-orange focus:outline-none"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
            <input
              type="checkbox"
              checked={onlyLowStock}
              onChange={(e) => setOnlyLowStock(e.target.checked)}
              className="h-4 w-4 rounded border-surface-border accent-brand-orange"
            />
            Show low & out-of-stock SKUs only
          </label>
        </div>
      )}

      {loading ? (
        <LoadingState message="Loading SKU inventory and stock movements..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadWorkspace} />
      ) : tab === 'stock' ? (
        <DataTable
          rows={filteredStock}
          columns={[
            {
              key: 'product',
              label: 'Footwear / Variant',
              render: (r) => (
                <div>
                  <p className="font-semibold text-ink">{r.products?.name || 'Footwear Product'}</p>
                  <p className="text-xs text-ink-muted">
                    {r.products?.brands?.name || 'Brand'} · Size {r.size} · {r.color}
                  </p>
                </div>
              ),
            },
            {
              key: 'sku',
              label: 'SKU',
              render: (r) => (
                <div className="space-y-1">
                  <p className="font-mono text-xs font-bold text-ink">{r.sku}</p>
                  {!r.is_active && <StatusBadge status="inactive" label="Disabled" />}
                </div>
              ),
            },
            {
              key: 'stock',
              label: 'Stock Level',
              render: (r) => (
                <StockIndicator
                  quantity={r.inventory?.quantity ?? 0}
                  threshold={r.inventory?.low_stock_threshold ?? 5}
                />
              ),
            },
            {
              key: 'threshold',
              label: 'Threshold',
              render: (r) => (
                <span className="tabular-nums text-xs text-ink-muted">
                  Alert ≤ {r.inventory?.low_stock_threshold ?? 5}
                </span>
              ),
            },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              render: (r) => (
                <button
                  type="button"
                  onClick={() => openAdjustModal(r)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-brand-orange px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Adjust Stock
                </button>
              ),
            },
          ]}
          emptyComponent={
            <EmptyState
              title="No matching variants found"
              description="Try clearing your search filter or low-stock filter."
            />
          }
        />
      ) : (
        <DataTable
          rows={movements}
          columns={[
            {
              key: 'sku',
              label: 'Product / SKU',
              render: (m) => (
                <div>
                  <p className="font-semibold text-ink">
                    {m.product_variants?.products?.name || 'Footwear Variant'}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {m.product_variants?.sku || '—'} · Size {m.product_variants?.size || '—'} ·{' '}
                    {m.product_variants?.color || '—'}
                  </p>
                </div>
              ),
            },
            {
              key: 'type',
              label: 'Movement Type',
              render: (m) => (
                <StatusBadge status="info" label={String(m.movement_type).replace(/_/g, ' ')} />
              ),
            },
            {
              key: 'delta',
              label: 'Before → After',
              render: (m) => (
                <span className="tabular-nums text-xs font-semibold text-ink">
                  {m.quantity_before} → {m.quantity_after} (
                  {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta})
                </span>
              ),
            },
            {
              key: 'reason',
              label: 'Reason / Source',
              render: (m) => (
                <div className="text-xs">
                  <p className="text-ink">{m.reason}</p>
                  <p className="text-[11px] text-ink-muted">{m.source}</p>
                </div>
              ),
            },
            {
              key: 'created_at',
              label: 'Recorded',
              render: (m) => (
                <span className="text-xs text-ink-muted">{formatDateTime(m.created_at)}</span>
              ),
            },
          ]}
          emptyComponent={
            <EmptyState
              title="No stock movements yet"
              description="Every adjustment recorded via adjust_variant_stock() appears here in append-only order."
            />
          }
        />
      )}

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => !saving && setAdjustTarget(null)}
        title={`Adjust Stock · ${adjustTarget?.sku || ''}`}
        subtitle={`${adjustTarget?.products?.name || ''} (Size ${adjustTarget?.size || ''} · ${
          adjustTarget?.color || ''
        })`}
        size="md"
      >
        {adjustTarget && (
          <form onSubmit={handleAdjustSubmit} className="space-y-4">
            <div className="rounded-lg border border-surface-border bg-surface-subtle p-3 text-xs text-ink-body">
              Current Stock:{' '}
              <strong className="text-ink tabular-nums">
                {adjustTarget.inventory?.quantity ?? 0} unit(s)
              </strong>{' '}
              · Current Alert Threshold:{' '}
              <strong className="text-ink tabular-nums">
                {adjustTarget.inventory?.low_stock_threshold ?? 5}
              </strong>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                  Quantity Delta (+ / -)
                </label>
                <input
                  type="number"
                  step="1"
                  value={delta}
                  onChange={(e) => setDelta(e.target.value)}
                  placeholder="e.g. 12 or -2"
                  className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-ink-muted">
                  Leave blank to update only the low-stock threshold.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                  Movement Type
                </label>
                <select
                  value={movementType}
                  onChange={(e) => setMovementType(e.target.value)}
                  className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                >
                  {INVENTORY_MOVEMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Audit Reason * (Required when changing quantity)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Supplier delivery batch #42 received"
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Low-Stock Alert Threshold
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={thresholdInput}
                onChange={(e) => setThresholdInput(e.target.value)}
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => setAdjustTarget(null)}
                className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-60"
              >
                {saving ? 'Applying...' : 'Apply Adjustment'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
