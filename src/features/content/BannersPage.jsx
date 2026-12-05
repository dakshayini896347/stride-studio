import { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { deleteCatalogImage, getCatalogMediaUrl } from '../../lib/supabase/storage';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { SingleImageUploader } from '../../components/ImageUploader';
import { recordAdminActivity } from '../../utils/activityLogger';

const INITIAL_FORM = {
  slot: 'hero',
  title: '',
  subtitle: '',
  cta_label: '',
  cta_url: '',
  image_path: '',
  sort_order: 0,
  starts_at: '',
  ends_at: '',
  is_active: true,
};

export function BannersPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const loadBanners = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: qErr } = await supabase
        .from('banners')
        .select('*')
        .order('slot')
        .order('sort_order');
      if (qErr) throw qErr;
      setRows(data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load banners.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  function openCreate() {
    setEditing(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  }

  function openEdit(row) {
    setEditing(row);
    setForm({
      slot: row.slot || 'hero',
      title: row.title || '',
      subtitle: row.subtitle || '',
      cta_label: row.cta_label || '',
      cta_url: row.cta_url || '',
      image_path: row.image_path || '',
      sort_order: row.sort_order ?? 0,
      starts_at: row.starts_at ? row.starts_at.slice(0, 16) : '',
      ends_at: row.ends_at ? row.ends_at.slice(0, 16) : '',
      is_active: Boolean(row.is_active),
    });
    setModalOpen(true);
  }

  async function saveBanner(e) {
    e.preventDefault();
    if (!form.title.trim()) return showToast('Banner title is required.', 'error');
    setSaving(true);
    try {
      const payload = {
        slot: form.slot,
        title: form.title.trim(),
        subtitle: form.subtitle.trim() || null,
        cta_label: form.cta_label.trim() || null,
        cta_url: form.cta_url.trim() || null,
        image_path: form.image_path || null,
        sort_order: Number(form.sort_order) || 0,
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        is_active: Boolean(form.is_active),
      };
      if (editing) {
        const { error: uErr } = await supabase.from('banners').update(payload).eq('id', editing.id);
        if (uErr) throw uErr;
        await recordAdminActivity({
          action: 'update',
          entityType: 'banner',
          entityId: editing.id,
          summary: `Updated ${payload.slot} banner "${payload.title}"`,
        });
        showToast('Banner updated.', 'success');
      } else {
        const { data: inserted, error: iErr } = await supabase
          .from('banners')
          .insert(payload)
          .select('id')
          .single();
        if (iErr) throw iErr;
        await recordAdminActivity({
          action: 'create',
          entityType: 'banner',
          entityId: inserted?.id,
          summary: `Created ${payload.slot} banner "${payload.title}"`,
        });
        showToast('Banner created.', 'success');
      }
      setModalOpen(false);
      loadBanners();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save banner.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function deleteBanner(row) {
    if (!window.confirm(`Delete banner "${row.title}"?`)) return;
    try {
      const { error: dErr } = await supabase.from('banners').delete().eq('id', row.id);
      if (dErr) throw dErr;
      if (row.image_path) {
        try {
          await deleteCatalogImage(row.image_path);
        } catch {
          // Non-fatal storage cleanup
        }
      }
      await recordAdminActivity({
        action: 'delete',
        entityType: 'banner',
        entityId: row.id,
        summary: `Deleted banner "${row.title}"`,
      });
      showToast('Banner deleted.', 'info');
      loadBanners();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to delete banner.'), 'error');
    }
  }

  return (
    <div>
      <PageHeader
        title="Banners & Homepage Content"
        subtitle="Manage announcement bar, hero, and promotional banner slots for STRIDE STUDIO."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Banners & Content' }]}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover"
          >
            <Plus className="h-4 w-4" />
            Add Banner
          </button>
        }
      />

      {loading ? (
        <LoadingState message="Loading banners..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadBanners} />
      ) : (
        <DataTable
          columns={[
            {
              key: 'banner',
              label: 'Banner',
              render: (r) => {
                const imgUrl = getCatalogMediaUrl(r.image_path);
                return (
                  <div className="flex items-center gap-3">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={r.title}
                        className="h-10 w-16 rounded border border-surface-border bg-surface-subtle object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-16 items-center justify-center rounded border border-surface-border bg-surface-subtle text-[10px] text-ink-muted">
                        TEXT
                      </div>
                    )}
                    <div>
                      <p className="font-semibold text-ink">{r.title}</p>
                      <p className="text-xs text-ink-muted">{r.subtitle || '—'}</p>
                    </div>
                  </div>
                );
              },
            },
            {
              key: 'slot',
              label: 'Slot',
              render: (r) => <span className="text-xs font-semibold uppercase">{r.slot.replace(/_/g, ' ')}</span>,
            },
            { key: 'sort_order', label: 'Order' },
            {
              key: 'status',
              label: 'Status',
              render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} />,
            },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              render: (r) => (
                <div className="inline-flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(r)}
                    className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium hover:bg-surface-subtle"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteBanner(r)}
                    className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              ),
            },
          ]}
          rows={rows}
          emptyComponent={
            <EmptyState
              title="No homepage banners yet"
              description="Add original STRIDE STUDIO promotional banners when creative assets are ready."
            />
          }
        />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Banner' : 'Add Banner'}>
        <form onSubmit={saveBanner} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Slot</label>
              <select
                value={form.slot}
                onChange={(e) => setForm((f) => ({ ...f, slot: e.target.value }))}
                className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"
              >
                <option value="announcement">Announcement Bar</option>
                <option value="hero">Hero Banner</option>
                <option value="promo_left">Promo Left</option>
                <option value="promo_right">Promo Right</option>
                <option value="secondary">Secondary</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Sort Order</label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Subtitle</label>
            <input
              type="text"
              value={form.subtitle}
              onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">CTA Label</label>
              <input
                type="text"
                value={form.cta_label}
                onChange={(e) => setForm((f) => ({ ...f, cta_label: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">CTA Target URL / Route</label>
              <input
                type="text"
                value={form.cta_url}
                onChange={(e) => setForm((f) => ({ ...f, cta_url: e.target.value }))}
                placeholder="/men/running-shoes"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <SingleImageUploader
            label="Banner Graphic (optional)"
            folder="banners"
            value={form.image_path}
            onChange={(path) => setForm((f) => ({ ...f, image_path: path }))}
          />

          <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
            />
            Banner is active
          </label>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink">{saving ? 'Saving...' : 'Save Banner'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
