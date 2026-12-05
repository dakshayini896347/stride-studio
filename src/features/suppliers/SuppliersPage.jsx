import { useCallback, useEffect, useState } from 'react';
import { Archive, Edit2, Plus, RotateCcw, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { recordAdminActivity } from '../../utils/activityLogger';

const PAGE_SIZE = 10;

const INITIAL_FORM = {
  name: '',
  code: '',
  contact_person: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  gstin: '',
  notes: '',
  is_active: true,
};

export function SuppliersPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      let query = supabase
        .from('suppliers')
        .select('*', { count: 'exact' })
        .eq('is_archived', showArchived)
        .order('name', { ascending: true })
        .range(from, to);

      if (debouncedSearch.trim()) {
        query = query.or(
          `name.ilike.%${debouncedSearch.trim()}%,code.ilike.%${debouncedSearch.trim()}%,city.ilike.%${debouncedSearch.trim()}%`
        );
      }

      const { data, count, error: qErr } = await query;
      if (qErr) throw qErr;
      setRows(data || []);
      setTotal(count || 0);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load suppliers.'));
    } finally {
      setLoading(false);
    }
  }, [page, showArchived, debouncedSearch]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  function openCreate() {
    setEditing(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  }

  function openEdit(row) {
    setEditing(row);
    setForm({
      name: row.name || '',
      code: row.code || '',
      contact_person: row.contact_person || '',
      email: row.email || '',
      phone: row.phone || '',
      address: row.address || '',
      city: row.city || '',
      state: row.state || '',
      gstin: row.gstin || '',
      notes: row.notes || '',
      is_active: Boolean(row.is_active),
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.name.trim()) return showToast('Supplier name is required.', 'error');

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim() || null,
        contact_person: form.contact_person.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        gstin: form.gstin.trim() || null,
        notes: form.notes.trim() || null,
        is_active: form.is_active,
      };

      if (editing) {
        const { error: uErr } = await supabase
          .from('suppliers')
          .update(payload)
          .eq('id', editing.id);
        if (uErr) throw uErr;
        await recordAdminActivity({
          action: 'update',
          entityType: 'supplier',
          entityId: editing.id,
          summary: `Updated internal supplier "${payload.name}"`,
        });
        showToast('Supplier updated.', 'success');
      } else {
        const { data: inserted, error: iErr } = await supabase
          .from('suppliers')
          .insert(payload)
          .select('id')
          .single();
        if (iErr) throw iErr;
        await recordAdminActivity({
          action: 'create',
          entityType: 'supplier',
          entityId: inserted?.id,
          summary: `Added internal supplier "${payload.name}"`,
        });
        showToast('Supplier added.', 'success');
      }
      setModalOpen(false);
      loadSuppliers();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save supplier.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive(row) {
    const nextArchived = !row.is_archived;
    try {
      const { error: uErr } = await supabase
        .from('suppliers')
        .update({ is_archived: nextArchived, is_active: nextArchived ? false : row.is_active })
        .eq('id', row.id);
      if (uErr) throw uErr;
      await recordAdminActivity({
        action: nextArchived ? 'archive' : 'restore',
        entityType: 'supplier',
        entityId: row.id,
        summary: `${nextArchived ? 'Archived' : 'Restored'} supplier "${row.name}"`,
      });
      showToast(nextArchived ? 'Supplier archived.' : 'Supplier restored.', 'success');
      loadSuppliers();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to update supplier status.'), 'error');
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Supplier / Dealer',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink">{row.name}</p>
          <p className="text-xs text-ink-muted">{row.code ? `Code: ${row.code}` : 'No code'}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'Contact',
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-ink">{row.contact_person || '—'}</p>
          <p className="text-ink-muted">{[row.phone, row.email].filter(Boolean).join(' · ') || '—'}</p>
        </div>
      ),
    },
    {
      key: 'location',
      label: 'Location',
      render: (row) => (
        <span className="text-xs text-ink-muted">
          {[row.city, row.state].filter(Boolean).join(', ') || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <StatusBadge
          status={row.is_archived ? 'archived' : row.is_active ? 'active' : 'inactive'}
        />
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={() => openEdit(row)}
            className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium hover:bg-surface-subtle"
          >
            <Edit2 className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => toggleArchive(row)}
            className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            {row.is_archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
            {row.is_archived ? 'Restore' : 'Archive'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Suppliers & Dealers"
        subtitle="Private internal sourcing register for third-party brands, wholesalers, and authorized distributors. Not a public seller portal."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Suppliers' }]}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
          >
            <Plus className="h-4 w-4" />
            Add Supplier
          </button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm w-full">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by name, code, or city..."
            aria-label="Search suppliers"
            className="w-full rounded-lg border border-surface-border bg-surface pl-9 pr-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => {
              setPage(1);
              setShowArchived(e.target.checked);
            }}
          />
          Show archived suppliers
        </label>
      </div>

      {loading ? (
        <LoadingState message="Loading suppliers..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadSuppliers} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            emptyComponent={
              <EmptyState
                title={showArchived ? 'No archived suppliers' : 'No suppliers recorded yet'}
                description="Suppliers are internal business contacts only. Add verified wholesalers or authorized distributors as partnerships are confirmed."
              />
            }
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Supplier: ${editing.name}` : 'Add Internal Supplier'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Supplier Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Internal Code
              </label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                placeholder="e.g. SUP-001"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Contact Person
              </label>
              <input
                type="text"
                value={form.contact_person}
                onChange={(e) => setForm((f) => ({ ...f, contact_person: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Phone
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                City
              </label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                State
              </label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Supplier GSTIN
              </label>
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
              Address
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
              Sourcing Notes
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
            />
            Supplier is active
          </label>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
