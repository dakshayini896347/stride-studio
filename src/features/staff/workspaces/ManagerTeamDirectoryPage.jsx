import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, ShieldCheck, UserCheck, UserMinus, Users } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { useDebounce } from '../../../hooks/useDebounce';
import { PageHeader } from '../../../components/PageHeader';
import { StatCard } from '../../../components/StatCard';
import { DataTable } from '../../../components/DataTable';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { StatusBadge } from '../../../components/StatusBadge';
import { formatDate } from '../../../utils/formatters';
import {
  INTERNAL_ROLES,
  ROLE_META,
  getRoleLabel,
  summarizeStaffCounts,
} from '../staffPermissions';
import { fetchStaffDirectory } from '../staffService';

export function ManagerTeamDirectoryPage() {
  const { profile } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { staff } = await fetchStaffDirectory();
      setRows(staff || []);
    } catch (err) {
      setError(err?.message || 'Unable to load internal staff directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const counts = useMemo(() => summarizeStaffCounts(rows), [rows]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return rows.filter((row) => {
      if (roleFilter !== 'all' && row.role !== roleFilter) return false;
      if (statusFilter === 'active' && row.is_active !== true) return false;
      if (statusFilter === 'inactive' && row.is_active !== false) return false;
      if (!q) return true;
      return (
        String(row.full_name || '').toLowerCase().includes(q) ||
        String(row.email || '').toLowerCase().includes(q) ||
        String(row.phone || '').toLowerCase().includes(q)
      );
    });
  }, [rows, debouncedSearch, roleFilter, statusFilter]);

  return (
    <div>
      <PageHeader
        title="Staff Directory (Read-Only)"
        subtitle="View internal team roles and availability for task assignment. Account creation, role edits, and status changes are strictly Admin-only."
        breadcrumbs={[
          { label: 'Manager Dashboard', to: '/staff/manager' },
          { label: 'Staff Directory' },
        ]}
        actions={
          <button
            type="button"
            onClick={loadDirectory}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      <div className="mb-4 rounded-lg border border-surface-border bg-surface px-4 py-3 text-xs text-ink-muted">
        Signed in as <strong className="text-ink">{profile?.full_name || 'Manager'}</strong>.
        Manager view provides read-only visibility into active/inactive team members within Phase 3A
        RLS boundaries.
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Internal Team" value={counts.total} icon={Users} highlight />
        <StatCard label="Active Accounts" value={counts.active} icon={UserCheck} />
        <StatCard label="Inactive Accounts" value={counts.inactive} icon={UserMinus} />
        <StatCard
          label="Ops Staff Split"
          value={`${counts.byRole.manager} / ${counts.byRole.inventory_staff} / ${counts.byRole.order_staff}`}
          hint="Manager · Inventory · Order"
          icon={ShieldCheck}
        />
      </div>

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
            placeholder="Search team by name, email, or phone..."
            aria-label="Search internal staff"
            className="w-full rounded-md border border-surface-border bg-surface pl-9 pr-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand-orange focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter directory by role"
            className="rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
          >
            <option value="all">All Internal Roles</option>
            {INTERNAL_ROLES.map((roleKey) => (
              <option key={roleKey} value={roleKey}>
                {ROLE_META[roleKey].label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter directory by status"
            className="rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Loading internal staff directory..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDirectory} />
      ) : (
        <DataTable
          rows={filtered}
          columns={[
            {
              key: 'member',
              label: 'Team Member',
              render: (r) => (
                <div>
                  <p className="font-semibold text-ink">{r.full_name || 'Team Member'}</p>
                  <p className="text-xs text-ink-muted">{r.email || '—'}</p>
                </div>
              ),
            },
            { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
            {
              key: 'role',
              label: 'Role',
              render: (r) => <StatusBadge status="info" label={getRoleLabel(r.role)} />,
            },
            {
              key: 'status',
              label: 'Status',
              render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} />,
            },
            {
              key: 'created_at',
              label: 'Added',
              render: (r) => <span className="text-xs text-ink-muted">{formatDate(r.created_at)}</span>,
            },
          ]}
          emptyComponent={
            <EmptyState
              title="No matching team members"
              description="No internal staff accounts match your current search or filters."
            />
          }
        />
      )}
    </div>
  );
}
