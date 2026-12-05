import { useCallback, useEffect, useState } from 'react';
import { Archive, Edit2, Plus, RotateCcw, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { getCatalogMediaUrl } from '../../lib/supabase/storage';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { SingleImageUploader } from '../../components/ImageUploader';
import { slugify } from '../../utils/formatters';
import { validateSlug } from '../../utils/validators';
import { recordAdminActivity } from '../../utils/activityLogger';

const PAGE_SIZE = 10;

const INITIAL_FORM = {
  name: '',
  slug: '',
  description: '',
  logo_path: '',
  website_url: '',
  is_active: true,
};

export function BrandsPage() {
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

  const loadBrands = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      let query = supabase
        .from('brands')
        .select('*', { count: 'exact' })
        .eq('is_archived', showArchived)
        .order('name', { ascending: true })
        .range(from, to);

      if (debouncedSearch.trim()) {
        query = query.ilike('name', `%${debouncedSearch.trim()}%`);
      }

      const { data, count, error: qErr } = await query;
      if (qErr) throw qErr;
      setRows(data || []);
      setTotal(count || 0);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load brands.'));
    } finally {
      setLoading(false);
    }
  }, [page, showArchived, debouncedSearch]);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  function openCreate() {
    setEditing(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  }

  function openEdit(row) {
    setEditing(row);
    setForm({
      name: row.name || '',
      slug: row.slug || '',
      description: row.description || '',
      logo_path: row.logo_path || '',
      website_url: row.website_url || '',
      is_active: Boolean(row.is_active),
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast('Brand name is required.', 'error');
      return;
    }
    const cleanSlug = slugify(form.slug || form.name);
    const slugErr = validateSlug(cleanSlug);
    if (slugErr) {
      showToast(slugErr, 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug: cleanSlug,
        description: form.description.trim() || null,
        logo_path: form.logo_path || null,
        website_url: form.website_url.trim() || null,
        is_active: form.is_active,
      };

      if (editing) {
        const { error: uErr } = await supabase.from('brands').update(payload).eq('id', editing.id);
        if (uErr) throw uErr;
        await recordAdminActivity({
          action: 'update',
          entityType: 'brand',
          entityId: editing.id,
          summary: `Updated brand "${payload.name}"`,
        });
        showToast('Brand updated.', 'success');
      } else {
        const { data: inserted, error: iErr } = await supabase
          .from('brands')
          .insert(payload)
          .select('id')
          .single();
        if (iErr) throw iErr;
        await recordAdminActivity({
          action: 'create',
          entityType: 'brand',
          entityId: inserted?.id,
          summary: `Created brand "${payload.name}"`,
        });
        showToast('Brand created.', 'success');
      }
      setModalOpen(false);
      loadBrands();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save brand.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive(row) {
    const nextArchived = !row.is_archived;
    try {
      const { error: uErr } = await supabase
        .from('brands')
        .update({ is_archived: nextArchived, is_active: nextArchived ? false : row.is_active })
        .eq('id', row.id);
      if (uErr) throw uErr;
      await recordAdminActivity({
        action: nextArchived ? 'archive' : 'restore',
        entityType: 'brand',
        entityId: row.id,
        summary: `${nextArchived ? 'Archived' : 'Restored'} brand "${row.name}"`,
      });
      showToast(nextArchived ? 'Brand archived.' : 'Brand restored.', 'success');
      loadBrands();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to update brand archive state.'), 'error');
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Brand',
      render: (row) => {
        const logoUrl = getCatalogMediaUrl(row.logo_path);
        return (
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={row.name}
                className="h-9 w-9 rounded border border-surface-border bg-surface-subtle object-contain p-0.5"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded border border-surface-border bg-surface-subtle text-xs font-bold text-ink-muted">
                {row.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <p className="font-semibold text-ink">{row.name}</p>
              <p className="text-xs text-ink-muted">/{row.slug}</p>
            </div>
          </div>
        );
      },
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
            className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-subtle"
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
        title="Brands"
        subtitle="Manage footwear brands offered in STRIDE STUDIO. Only add licensed or authorized brands."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Brands' }]}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
          >
            <Plus className="h-4 w-4" />
            Add Brand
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
            placeholder="Search brands..."
            aria-label="Search brands"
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
            className="rounded border-surface-border text-brand-orange focus:ring-brand-orange"
          />
          Show archived brands
        </label>
      </div>

      {loading ? (
        <LoadingState message="Loading brands..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadBrands} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            emptyComponent={
              <EmptyState
                title={showArchived ? 'No archived brands' : 'No brands added yet'}
                description={
                  showArchived
                    ? 'Archived brands will appear here.'
                    : 'Add your first authorized footwear brand to begin building products.'
                }
                action={
                  !showArchived && (
                    <button
                      type="button"
                      onClick={openCreate}
                      className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink"
                    >
                      Add Brand
                    </button>
                  )
                }
              />
            }
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Brand: ${editing.name}` : 'Add Brand'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Brand Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((f) => ({
                    ...f,
                    name,
                    slug: editing ? f.slug : slugify(name),
                  }));
                }}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Slug *
              </label>
              <input
                type="text"
                required
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
              Website URL (optional)
            </label>
            <input
              type="url"
              value={form.website_url}
              onChange={(e) => setForm((f) => ({ ...f, website_url: e.target.value }))}
              placeholder="https://"
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
            />
          </div>

          <SingleImageUploader
            label="Brand Logo (optional)"
            folder="brands"
            value={form.logo_path}
            onChange={(path) => setForm((f) => ({ ...f, logo_path: path }))}
          />

          <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              className="rounded border-surface-border"
            />
            Brand is active
          </label>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase text-ink hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Brand'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
