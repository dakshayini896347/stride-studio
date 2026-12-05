import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';

export function LoadingState({ message = 'Loading data...' }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-surface-border bg-surface p-10 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-brand-orange" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium text-ink-muted">{message}</p>
    </div>
  );
}

export function EmptyState({ title = 'No records found', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-surface-border bg-surface p-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-subtle text-ink-muted">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 font-sans text-base font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Unable to load data', message, onRetry }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-red-200 bg-red-50/70 p-8 text-center"
    >
      <AlertTriangle className="h-7 w-7 text-red-700" aria-hidden="true" />
      <h3 className="mt-3 font-sans text-base font-semibold text-red-900">{title}</h3>
      {message && <p className="mt-1 max-w-lg text-sm text-red-800">{message}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-md bg-ink px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white hover:bg-ink-secondary"
        >
          Retry
        </button>
      )}
    </div>
  );
}
