import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDate } from '../../utils/formatters';
import {
  ROLE_META,
  STAFF_ROLES,
  canManageStaff,
  getRoleLabel,
  isAssignableStaffRole,
  summarizeStaffCounts,
  validateStaffCreateInput,
  validateStaffUpdateInput,
} from './staffPermissions';
import {
  createStaffAccount,
  fetchStaffDirectory,
  sendStaffPasswordReset,
  setStaffActiveStatus,
  updateStaffAccount,
} from './staffService';

const INITIAL_CREATE_FORM = {
  full_name: '',
  email: '',
  phone: '',
  role: 'order_staff',
  mode: 'password',
  temporary_password: '',
  is_active: true,
};

function RoleBadge({ role }) {
  const styles = {
    manager: 'bg-brand-orange-soft text-brand-orange-text border-orange-200',
    inventory_staff: 'bg-blue-50 text-blue-800 border-blue-200',
    order_staff: 'bg-purple-50 text-purple-800 border-purple-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${
        styles[role] || 'bg-surface-subtle text-ink-muted border-surface-border'
      }`}
    >
      {getRoleLabel(role)}
    </span>
  );
}

export function StaffManagementPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const isAuthorizedAdmin = canManageStaff(profile);

  const [staffRows, setStaffRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Create Staff modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [showTempPassword, setShowTempPassword] = useState(false);
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit Staff modal state
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ full_name: '', phone: '', role: 'order_staff' });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Activate / Deactivate confirmation modal state
  const [statusTarget, setStatusTarget] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Password reset confirmation modal state
  const [resetTarget, setResetTarget] = useState(null);
  const [sendingReset, setSendingReset] = useState(false);

  const loadStaff = useCallback(async () => {
    if (!isAuthorizedAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { staff } = await fetchStaffDirectory();
      // Keep this page strictly scoped to the 3 assignable staff roles (never admin/customer).
      setStaffRows((staff || []).filter((row) => isAssignableStaffRole(row.role)));
    } catch (err) {
      setError(err?.message || 'Unable to load staff accounts.');
    } finally {
      setLoading(false);
    }
  }, [isAuthorizedAdmin]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const counts = useMemo(() => summarizeStaffCounts(staffRows), [staffRows]);

  const filteredStaff = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    return staffRows.filter((row) => {
      if (roleFilter !== 'all' && row.role !== roleFilter) return false;
      if (statusFilter === 'active' && row.is_active !== true) return false;
      if (statusFilter === 'inactive' && row.is_active !== false) return false;

      if (!query) return true;
      return (
        String(row.full_name || '').toLowerCase().includes(query) ||
        String(row.email || '').toLowerCase().includes(query) ||
        String(row.phone || '').toLowerCase().includes(query)
      );
    });
  }, [staffRows, debouncedSearch, roleFilter, statusFilter]);

  const hasActiveFilters = Boolean(search.trim() || roleFilter !== 'all' || statusFilter !== 'all');

  function clearFilters() {
    setSearch('');
    setRoleFilter('all');
    setStatusFilter('all');
  }

  function openCreateModal() {
    setCreateForm(INITIAL_CREATE_FORM);
    setShowTempPassword(false);
    setCreateError('');
    setCreateOpen(true);
  }

  function openEditModal(member) {
    if (!member || !isAssignableStaffRole(member.role)) return;
    setEditTarget(member);
    setEditForm({
      full_name: member.full_name || '',
      phone: member.phone || '',
      role: member.role,
    });
    setEditError('');
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setCreateError('');

    const validationErr = validateStaffCreateInput(createForm);
    if (validationErr) {
      setCreateError(validationErr);
      return;
    }

    setCreating(true);
    try {
      const created = await createStaffAccount(createForm);
      showToast(
        `${getRoleLabel(created.role)} account created for ${created.email}.`,
        'success'
      );
      setCreateOpen(false);
      await loadStaff();
    } catch (err) {
      const msg = err?.message || 'Unable to create staff account.';
      setCreateError(msg);
      showToast(msg, 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    if (!editTarget) return;
    setEditError('');

    const validationErr = validateStaffUpdateInput(editForm);
    if (validationErr) {
      setEditError(validationErr);
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await updateStaffAccount(editTarget.id, editForm);
      showToast(`Updated ${updated.full_name || updated.email}.`, 'success');
      setEditTarget(null);
      await loadStaff();
    } catch (err) {
      const msg = err?.message || 'Unable to update staff account.';
      setEditError(msg);
      showToast(msg, 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmStatusChange() {
    if (!statusTarget) return;
    const nextActive = !statusTarget.is_active;
    setUpdatingStatus(true);
    try {
      await setStaffActiveStatus(statusTarget.id, nextActive);
      showToast(
        `${statusTarget.full_name || statusTarget.email} has been ${
          nextActive ? 'activated' : 'deactivated'
        }.`,
        'success'
      );
      setStatusTarget(null);
      await loadStaff();
    } catch (err) {
      showToast(err?.message || 'Unable to update staff account status.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleConfirmPasswordReset() {
    if (!resetTarget) return;
    setSendingReset(true);
    try {
      await sendStaffPasswordReset(resetTarget.id);
      showToast(`Password reset email sent to ${resetTarget.email}.`, 'success');
      setResetTarget(null);
    } catch (err) {
      showToast(err?.message || 'Unable to send password reset email.', 'error');
    } finally {
      setSendingReset(false);
    }
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="rounded-xl border border-red-200 bg-surface p-6 text-center">
        <ShieldAlert className="mx-auto h-9 w-9 text-red-700" aria-hidden="true" />
        <h2 className="mt-3 font-display text-xl font-bold uppercase text-ink">
          Administrator Access Required
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Only active store administrators can view or manage staff accounts.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Staff Management"
        subtitle="Create, edit, assign operational roles, and activate or deactivate store staff accounts via secure Edge provisioning."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Staff Management' }]}
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Staff Member
          </button>
        }
      />

      {/* Summary Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Staff"
          value={counts.total}
          hint="Manager, Inventory & Order roles"
          icon={Users}
          highlight
        />
        <StatCard
          label="Active Staff"
          value={counts.active}
          hint="Permitted to sign in & access operations"
          icon={UserCheck}
        />
        <StatCard
          label="Inactive Staff"
          value={counts.inactive}
          hint="Blocked across Auth & database RLS"
          icon={UserMinus}
        />
        <StatCard
          label="Role Breakdown"
          value={`${counts.byRole.manager} / ${counts.byRole.inventory_staff} / ${counts.byRole.order_staff}`}
          hint="Manager · Inventory · Order"
          icon={ShieldCheck}
        />
      </div>

      {/* Search & Filters */}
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
            placeholder="Search staff by name, email, or phone..."
            aria-label="Search staff members"
            className="w-full rounded-md border border-surface-border bg-surface pl-9 pr-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand-orange focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
            className="rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
          >
            <option value="all">All Roles</option>
            {STAFF_ROLES.map((roleKey) => (
              <option key={roleKey} value={roleKey}>
                {ROLE_META[roleKey].label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by account status"
            className="rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-md border border-surface-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Staff Table */}
      {loading ? (
        <LoadingState message="Loading staff directory..." />
      ) : error ? (
        <ErrorState title="Unable to load staff accounts" message={error} onRetry={loadStaff} />
      ) : (
        <DataTable
          rows={filteredStaff}
          columns={[
            {
              key: 'member',
              label: 'Staff Member',
              render: (r) => (
                <div>
                  <p className="font-semibold text-ink">{r.full_name || 'Unnamed Staff'}</p>
                  <p className="text-xs text-ink-muted">{r.email || '—'}</p>
                </div>
              ),
            },
            {
              key: 'phone',
              label: 'Phone',
              render: (r) => <span className="text-ink-body">{r.phone || '—'}</span>,
            },
            {
              key: 'role',
              label: 'Role',
              render: (r) => <RoleBadge role={r.role} />,
            },
            {
              key: 'status',
              label: 'Status',
              render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} />,
            },
            {
              key: 'created_at',
              label: 'Created',
              render: (r) => <span className="text-ink-muted">{formatDate(r.created_at)}</span>,
            },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              render: (r) => (
                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(r)}
                    title="Edit staff details and role"
                    className="inline-flex items-center gap-1 rounded-md border border-surface-border px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
                  >
                    <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => setResetTarget(r)}
                    disabled={!r.is_active}
                    title={
                      r.is_active
                        ? 'Send password reset email'
                        : 'Activate account before sending a password reset email'
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-surface-border px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusTarget(r)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                      r.is_active
                        ? 'border-red-200 text-red-700 hover:bg-red-50'
                        : 'border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                    }`}
                  >
                    {r.is_active ? (
                      <>
                        <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                        Deactivate
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Activate
                      </>
                    )}
                  </button>
                </div>
              ),
            },
          ]}
          emptyComponent={
            hasActiveFilters ? (
              <EmptyState
                title="No staff members match your filters"
                description="Try adjusting your search keywords, role filter, or account status filter."
                action={
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle"
                  >
                    Clear Filters
                  </button>
                }
              />
            ) : (
              <EmptyState
                title="No staff accounts yet"
                description="Create Manager, Inventory Staff, or Order Staff accounts to delegate daily store operations safely without sharing Administrator access."
                action={
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-2 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add First Staff Member
                  </button>
                }
              />
            )
          }
        />
      )}

      {/* Create Staff Modal */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Add Staff Member"
        subtitle="Provisions a new staff login via the privileged Edge Function. Existing customer or admin emails cannot be converted."
        size="md"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {createError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              {createError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Full Name *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={createForm.full_name}
                onChange={(e) => setCreateForm((f) => ({ ...f, full_name: e.target.value }))}
                placeholder="e.g. Riya Kapoor"
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Work Email *
              </label>
              <input
                type="email"
                required
                value={createForm.email}
                onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="staff@stridestudio.in"
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Phone Number
              </label>
              <input
                type="tel"
                value={createForm.phone}
                onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+91 98765 43210"
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Assigned Role *
              </label>
              <select
                value={createForm.role}
                onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))}
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              >
                {STAFF_ROLES.map((roleKey) => (
                  <option key={roleKey} value={roleKey}>
                    {ROLE_META[roleKey].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-surface-border bg-surface-subtle p-3 text-xs text-ink-muted">
            <p className="font-semibold text-ink">{ROLE_META[createForm.role]?.label} Permissions</p>
            <p className="mt-0.5">{ROLE_META[createForm.role]?.description}</p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink">
              Onboarding Method
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCreateForm((f) => ({ ...f, mode: 'password' }))}
                className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                  createForm.mode === 'password'
                    ? 'border-brand-orange bg-brand-orange-soft/60 text-ink font-semibold'
                    : 'border-surface-border bg-surface text-ink-muted hover:bg-surface-subtle'
                }`}
              >
                Set Temporary Password
              </button>
              <button
                type="button"
                onClick={() =>
                  setCreateForm((f) => ({ ...f, mode: 'invite', temporary_password: '' }))
                }
                className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                  createForm.mode === 'invite'
                    ? 'border-brand-orange bg-brand-orange-soft/60 text-ink font-semibold'
                    : 'border-surface-border bg-surface text-ink-muted hover:bg-surface-subtle'
                }`}
              >
                Send Email Invitation
              </button>
            </div>
          </div>

          {createForm.mode === 'password' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Temporary Password *
              </label>
              <div className="relative">
                <input
                  type={showTempPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  value={createForm.temporary_password}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, temporary_password: e.target.value }))
                  }
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 pr-10 text-sm text-ink focus:border-brand-orange focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowTempPassword((v) => !v)}
                  aria-label={showTempPassword ? 'Hide temporary password' : 'Show temporary password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                >
                  {showTempPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-ink-muted">
                Share this temporary password securely and advise the staff member to reset it after signing in.
              </p>
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Supabase Auth will email an invitation link to confirm the account and set a password.
            </p>
          )}

          <label className="flex items-center gap-2 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={createForm.is_active}
              onChange={(e) => setCreateForm((f) => ({ ...f, is_active: e.target.checked }))}
              className="h-4 w-4 rounded border-surface-border accent-brand-orange"
            />
            Account active immediately upon creation
          </label>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              disabled={creating}
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-60"
            >
              {creating ? 'Creating Staff...' : 'Create Staff Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Staff Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => !savingEdit && setEditTarget(null)}
        title="Edit Staff Account"
        subtitle={editTarget?.email || ''}
        size="md"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {editError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              {editError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
              Email Address
            </label>
            <input
              type="email"
              value={editTarget?.email || ''}
              disabled
              className="w-full rounded-md border border-surface-border bg-surface-subtle px-3 py-2 text-sm text-ink-muted"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Full Name *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={editForm.full_name}
                onChange={(e) => setEditForm((f) => ({ ...f, full_name: e.target.value }))}
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Phone Number
              </label>
              <input
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+91 98765 43210"
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
              Assigned Role *
            </label>
            <select
              value={editForm.role}
              onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))}
              className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
            >
              {STAFF_ROLES.map((roleKey) => (
                <option key={roleKey} value={roleKey}>
                  {ROLE_META[roleKey].label}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-lg border border-surface-border bg-surface-subtle p-3 text-xs text-ink-muted">
            <p className="font-semibold text-ink">{ROLE_META[editForm.role]?.label} Permissions</p>
            <p className="mt-0.5">{ROLE_META[editForm.role]?.description}</p>
          </div>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              disabled={savingEdit}
              onClick={() => setEditTarget(null)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-lg bg-ink px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white hover:bg-ink-secondary disabled:opacity-60"
            >
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => !updatingStatus && setStatusTarget(null)}
        title={statusTarget?.is_active ? 'Deactivate Staff Account' : 'Activate Staff Account'}
        subtitle={statusTarget?.email || ''}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-body">
            {statusTarget?.is_active
              ? `Deactivating ${statusTarget?.full_name || statusTarget?.email} will immediately block Supabase Auth sign-ins and revoke operational database permissions.`
              : `Activating ${statusTarget?.full_name || statusTarget?.email} will remove their Auth login restriction and restore ${getRoleLabel(
                  statusTarget?.role
                )} access.`}
          </p>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => setStatusTarget(null)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={updatingStatus}
              onClick={handleConfirmStatusChange}
              className={`rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white disabled:opacity-60 ${
                statusTarget?.is_active
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {updatingStatus
                ? 'Updating...'
                : statusTarget?.is_active
                  ? 'Confirm Deactivate'
                  : 'Confirm Activate'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Password Reset Email Confirmation Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => !sendingReset && setResetTarget(null)}
        title="Send Password Reset Email"
        subtitle={resetTarget?.email || ''}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-body">
            Send a password recovery email to{' '}
            <span className="font-semibold text-ink">{resetTarget?.email}</span>? The link will
            allow them to set a new password at{' '}
            <code className="rounded bg-surface-subtle px-1 py-0.5 text-xs">/reset-password</code>.
          </p>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              disabled={sendingReset}
              onClick={() => setResetTarget(null)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={sendingReset}
              onClick={handleConfirmPasswordReset}
              className="rounded-lg bg-ink px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white hover:bg-ink-secondary disabled:opacity-60"
            >
              {sendingReset ? 'Sending...' : 'Send Reset Email'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
