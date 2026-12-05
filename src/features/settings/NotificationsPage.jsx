import { useCallback, useEffect, useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime } from '../../utils/formatters';

export function NotificationsPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: qErr } = await supabase
        .from('admin_notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (qErr) throw qErr;
      setRows(data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  async function markRead(id) {
    try {
      const { error: uErr } = await supabase
        .from('admin_notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('id', id);
      if (uErr) throw uErr;
      setRows((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to mark notification read.'), 'error');
    }
  }

  async function markAllRead() {
    try {
      const { error: uErr } = await supabase
        .from('admin_notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('is_read', false);
      if (uErr) throw uErr;
      setRows((prev) => prev.map((n) => ({ ...n, is_read: true })));
      showToast('All notifications marked read.', 'success');
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to update notifications.'), 'error');
    }
  }

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Genuine operational alerts (such as low-stock and out-of-stock triggers from inventory movements)."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Notifications' }]}
        actions={
          rows.some((r) => !r.is_read) && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-semibold uppercase text-ink hover:bg-surface-subtle"
            >
              <CheckCheck className="h-4 w-4" />
              Mark All Read
            </button>
          )
        }
      />

      {loading ? (
        <LoadingState message="Loading notifications..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadNotifications} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          description="Alerts are generated automatically by real events such as crossing low-stock thresholds."
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((item) => (
            <li
              key={item.id}
              className={`rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                item.is_read ? 'border-surface-border bg-surface' : 'border-brand-orange/50 bg-brand-orange-soft/30'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={item.severity} />
                  <h3 className="font-sans text-sm font-bold text-ink">{item.title}</h3>
                </div>
                <p className="mt-1 text-sm text-ink-body">{item.message}</p>
                <p className="mt-1 text-xs text-ink-muted">{formatDateTime(item.created_at)}</p>
              </div>
              {!item.is_read && (
                <button
                  type="button"
                  onClick={() => markRead(item.id)}
                  className="self-start sm:self-center rounded border border-surface-border bg-surface px-3 py-1.5 text-xs font-semibold hover:bg-surface-subtle"
                >
                  Mark Read
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
