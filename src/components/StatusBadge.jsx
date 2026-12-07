export function StatusBadge({ status, label }) {
  const normalized = String(status || '').toLowerCase();
  let cls = 'bg-surface-subtle text-ink-muted border-surface-border';

  if (['active', 'approved', 'delivered', 'captured', 'cod_collected', 'issued', 'verified'].includes(normalized)) {
    cls = 'bg-emerald-50 text-emerald-800 border-emerald-200';
  } else if (['draft', 'pending', 'cod_pending', 'processing', 'confirmed', 'requested', 'info'].includes(normalized)) {
    cls = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (['ready_to_ship', 'shipped', 'authorized', 'exchanged', 'featured'].includes(normalized)) {
    cls = 'bg-brand-orange-soft text-brand-orange-text border-orange-200';
  } else if (['archived', 'inactive', 'rejected', 'cancelled', 'failed', 'void', 'critical', 'out_of_stock'].includes(normalized)) {
    cls = 'bg-red-50 text-red-800 border-red-200';
  } else if (['warning', 'low_stock', 'return_requested', 'refunded', 'partial'].includes(normalized)) {
    cls = 'bg-orange-50 text-orange-800 border-orange-200';
  } else if (normalized === 'full') {
    cls = 'bg-orange-50 text-orange-800 border-orange-200';
  }

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${cls}`}
    >
      {label || String(status || 'unknown').replace(/_/g, ' ')}
    </span>
  );
}

export function StockIndicator({ quantity, threshold = 5 }) {
  const q = Number(quantity ?? 0);
  const t = Number(threshold ?? 5);
  if (q <= 0) {
    return <StatusBadge status="out_of_stock" label="Out of Stock (0)" />;
  }
  if (q <= t) {
    return <StatusBadge status="low_stock" label={`Low Stock (${q})`} />;
  }
  return <StatusBadge status="active" label={`In Stock (${q})`} />;
}
