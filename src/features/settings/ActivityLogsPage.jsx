import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime } from '../../utils/formatters';

export function ActivityLogsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: qErr } = await supabase
        .from('activity_logs')
        .select('*, profiles(email, full_name)')
        .order('created_at', { ascending: false })
        .limit(100);
      if (qErr) throw qErr;
      setRows(data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load activity logs.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div>
      <PageHeader
        title="Activity Logs"
        subtitle="Append-only administrator audit trail (no secrets or sensitive credentials logged)."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Activity Logs' }]}
      />

      {loading ? (
        <LoadingState message="Loading activity logs..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadLogs} />
      ) : (
        <DataTable
          columns={[
            {
              key: 'created_at',
              label: 'Timestamp',
              render: (r) => <span className="text-xs text-ink-muted whitespace-nowrap">{formatDateTime(r.created_at)}</span>,
            },
            {
              key: 'action',
              label: 'Action',
              render: (r) => <StatusBadge status="info" label={r.action} />,
            },
            { key: 'entity_type', label: 'Entity' },
            { key: 'summary', label: 'Summary' },
            {
              key: 'actor',
              label: 'Actor',
              render: (r) => <span className="text-xs text-ink-muted">{r.profiles?.email || 'Admin'}</span>,
            },
          ]}
          rows={rows}
          emptyComponent={
            <EmptyState
              title="No admin activity logged yet"
              description="Mutations performed in the admin panel are recorded here permanently."
            />
          }
        />
      )}
    </div>
  );
}
