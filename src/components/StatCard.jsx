export function StatCard({ label, value, hint, icon: Icon, highlight = false }) {
  return (
    <div
      className={`rounded-lg border p-4 transition-colors ${
        highlight
          ? 'border-brand-orange/40 bg-brand-orange-soft/50'
          : 'border-surface-border bg-surface'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
        {Icon && (
          <span
            className={`rounded-md p-1.5 ${
              highlight ? 'bg-brand-orange text-ink' : 'bg-surface-subtle text-ink-secondary'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-2 font-display text-3xl font-bold tabular-nums text-ink">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}
