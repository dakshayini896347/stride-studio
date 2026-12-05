import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDate } from '../../utils/formatters';

export function CustomersPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: qErr } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, is_active, created_at')
        .eq('role', 'customer')
        .order('created_at', { ascending: false })
        .limit(50);
      if (qErr) throw qErr;
      setRows(data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load customer records.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Least-privilege view of registered customer profiles. Customer storefront registration is a later phase."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Customers' }]}
      />

      {loading ? (
        <LoadingState message="Loading customers..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCustomers} />
      ) : (
        <DataTable
          columns={[
            {
              key: 'name',
              label: 'Customer',
              render: (r) => (
                <div>
                  <p className="font-semibold text-ink">{r.full_name || 'Unnamed Customer'}</p>
                  <p className="text-xs text-ink-muted">{r.email || '—'}</p>
                </div>
              ),
            },
            { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
            { key: 'created_at', label: 'Joined', render: (r) => formatDate(r.created_at) },
            {
              key: 'status',
              label: 'Status',
              render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} />,
            },
          ]}
          rows={rows}
          emptyComponent={
            <EmptyState
              title="No customer accounts yet"
              description="Customer registration and storefront accounts are excluded from Phase 1 and will populate this view in later phases."
            />
          }
        />
      )}
    </div>
  );
}
