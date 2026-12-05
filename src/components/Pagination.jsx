export function Pagination({ page, pageSize, total, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-surface-border pt-3 text-xs text-ink-muted">
      <p className="tabular-nums">
        Showing <span className="font-semibold text-ink">{start}</span>–
        <span className="font-semibold text-ink">{end}</span> of{' '}
        <span className="font-semibold text-ink">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-md border border-surface-border bg-surface px-3 py-1.5 font-medium text-ink hover:bg-surface-subtle disabled:opacity-40"
        >
          Previous
        </button>
        <span className="tabular-nums font-medium text-ink">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-md border border-surface-border bg-surface px-3 py-1.5 font-medium text-ink hover:bg-surface-subtle disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
