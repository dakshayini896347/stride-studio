import { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { slugify } from '../../utils/formatters';
import { validateSlug } from '../../utils/validators';
import { recordAdminActivity } from '../../utils/activityLogger';

export function CategoriesPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('categories'); // 'categories' | 'collections'
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState({
    name: '',
    slug: '',
    parent_id: '',
    kind: 'footwear_type',
    sort_order: 0,
    description: '',
    is_active: true,
  });

  // Collection modal
  const [colModalOpen, setColModalOpen] = useState(false);
  const [editingCol, setEditingCol] = useState(null);
  const [colForm, setColForm] = useState({
    name: '',
    slug: '',
    group_name: 'Sports & Performance',
    sort_order: 0,
    description: '',
    is_active: true,
  });

  const [saving, setSaving] = useState(false);

  const loadTaxonomy = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catRes, colRes] = await Promise.all([
        supabase.from('categories').select('*').order('sort_order').order('name'),
        supabase.from('collections').select('*').order('group_name').order('sort_order').order('name'),
      ]);
      if (catRes.error) throw catRes.error;
      if (colRes.error) throw colRes.error;
      setCategories(catRes.data || []);
      setCollections(colRes.data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load categories and collections.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTaxonomy();
  }, [loadTaxonomy]);

  const categoryMap = useMemo(() => {
    const map = {};
    categories.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [categories]);

  function openCreateCat() {
    setEditingCat(null);
    setCatForm({
      name: '',
      slug: '',
      parent_id: '',
      kind: 'footwear_type',
      sort_order: 0,
      description: '',
      is_active: true,
    });
    setCatModalOpen(true);
  }

  function openEditCat(cat) {
    setEditingCat(cat);
    setCatForm({
      name: cat.name,
      slug: cat.slug,
      parent_id: cat.parent_id || '',
      kind: cat.kind,
      sort_order: cat.sort_order ?? 0,
      description: cat.description || '',
      is_active: Boolean(cat.is_active),
    });
    setCatModalOpen(true);
  }

  async function saveCategory(e) {
    e.preventDefault();
    if (!catForm.name.trim()) return showToast('Category name is required.', 'error');
    const cleanSlug = slugify(catForm.slug || catForm.name);
    const slugErr = validateSlug(cleanSlug);
    if (slugErr) return showToast(slugErr, 'error');
    if (editingCat && catForm.parent_id === editingCat.id) {
      return showToast('A category cannot be its own parent.', 'error');
    }

    setSaving(true);
    try {
      const payload = {
        name: catForm.name.trim(),
        slug: cleanSlug,
        parent_id: catForm.parent_id || null,
        kind: catForm.kind,
        sort_order: Number(catForm.sort_order) || 0,
        description: catForm.description.trim() || null,
        is_active: catForm.is_active,
      };
      if (editingCat) {
        const { error: uErr } = await supabase
          .from('categories')
          .update(payload)
          .eq('id', editingCat.id);
        if (uErr) throw uErr;
        await recordAdminActivity({
          action: 'update',
          entityType: 'category',
          entityId: editingCat.id,
          summary: `Updated category "${payload.name}"`,
        });
        showToast('Category updated.', 'success');
      } else {
        const { data: inserted, error: iErr } = await supabase
          .from('categories')
          .insert(payload)
          .select('id')
          .single();
        if (iErr) throw iErr;
        await recordAdminActivity({
          action: 'create',
          entityType: 'category',
          entityId: inserted?.id,
          summary: `Created category "${payload.name}"`,
        });
        showToast('Category created.', 'success');
      }
      setCatModalOpen(false);
      loadTaxonomy();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save category.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function deleteCategory(cat) {
    if (!window.confirm(`Delete category "${cat.name}"? Referenced categories cannot be deleted.`)) return;
    try {
      const { error: dErr } = await supabase.from('categories').delete().eq('id', cat.id);
      if (dErr) throw dErr;
      await recordAdminActivity({
        action: 'delete',
        entityType: 'category',
        entityId: cat.id,
        summary: `Deleted category "${cat.name}"`,
      });
      showToast('Category deleted.', 'success');
      loadTaxonomy();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Cannot delete category.'), 'error');
    }
  }

  function openCreateCol() {
    setEditingCol(null);
    setColForm({
      name: '',
      slug: '',
      group_name: 'Sports & Performance',
      sort_order: 0,
      description: '',
      is_active: true,
    });
    setColModalOpen(true);
  }

  function openEditCol(col) {
    setEditingCol(col);
    setColForm({
      name: col.name,
      slug: col.slug,
      group_name: col.group_name,
      sort_order: col.sort_order ?? 0,
      description: col.description || '',
      is_active: Boolean(col.is_active),
    });
    setColModalOpen(true);
  }

  async function saveCollection(e) {
    e.preventDefault();
    if (!colForm.name.trim() || !colForm.group_name.trim()) {
      return showToast('Collection name and group are required.', 'error');
    }
    const cleanSlug = slugify(colForm.slug || colForm.name);
    const slugErr = validateSlug(cleanSlug);
    if (slugErr) return showToast(slugErr, 'error');

    setSaving(true);
    try {
      const payload = {
        name: colForm.name.trim(),
        slug: cleanSlug,
        group_name: colForm.group_name.trim(),
        sort_order: Number(colForm.sort_order) || 0,
        description: colForm.description.trim() || null,
        is_active: colForm.is_active,
      };
      if (editingCol) {
        const { error: uErr } = await supabase
          .from('collections')
          .update(payload)
          .eq('id', editingCol.id);
        if (uErr) throw uErr;
        await recordAdminActivity({
          action: 'update',
          entityType: 'collection',
          entityId: editingCol.id,
          summary: `Updated collection "${payload.name}"`,
        });
        showToast('Collection updated.', 'success');
      } else {
        const { data: inserted, error: iErr } = await supabase
          .from('collections')
          .insert(payload)
          .select('id')
          .single();
        if (iErr) throw iErr;
        await recordAdminActivity({
          action: 'create',
          entityType: 'collection',
          entityId: inserted?.id,
          summary: `Created collection "${payload.name}"`,
        });
        showToast('Collection created.', 'success');
      }
      setColModalOpen(false);
      loadTaxonomy();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save collection.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function deleteCollection(col) {
    if (!window.confirm(`Delete collection "${col.name}"?`)) return;
    try {
      const { error: dErr } = await supabase.from('collections').delete().eq('id', col.id);
      if (dErr) throw dErr;
      await recordAdminActivity({
        action: 'delete',
        entityType: 'collection',
        entityId: col.id,
        summary: `Deleted collection "${col.name}"`,
      });
      showToast('Collection deleted.', 'success');
      loadTaxonomy();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Cannot delete collection.'), 'error');
    }
  }

  return (
    <div>
      <PageHeader
        title="Categories & Collections"
        subtitle="Manage Men, Women, and Kids footwear hierarchies alongside reusable Sports & Lifestyle collections without duplicating products."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Categories & Collections' }]}
        actions={
          <button
            type="button"
            onClick={tab === 'categories' ? openCreateCat : openCreateCol}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
          >
            <Plus className="h-4 w-4" />
            {tab === 'categories' ? 'Add Category' : 'Add Collection'}
          </button>
        }
      />

      <div className="mb-5 flex gap-2 border-b border-surface-border">
        <button
          type="button"
          onClick={() => setTab('categories')}
          className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors ${
            tab === 'categories'
              ? 'border-brand-orange text-ink'
              : 'border-transparent text-ink-muted hover:text-ink'
          }`}
        >
          Categories ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('collections')}
          className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors ${
            tab === 'collections'
              ? 'border-brand-orange text-ink'
              : 'border-transparent text-ink-muted hover:text-ink'
          }`}
        >
          Collections ({collections.length})
        </button>
      </div>

      {loading ? (
        <LoadingState message="Loading taxonomy..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTaxonomy} />
      ) : tab === 'categories' ? (
        categories.length === 0 ? (
          <EmptyState title="No categories found" description="Create Men, Women, Kids, and footwear subcategories." />
        ) : (
          <div className="overflow-hidden rounded-lg border border-surface-border bg-surface">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-surface-border text-left text-sm">
                <thead className="bg-surface-subtle text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Parent</th>
                    <th className="px-4 py-3">Kind</th>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {categories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">
                          {cat.parent_id ? '↳ ' : ''}
                          {cat.name}
                        </p>
                        <p className="text-xs text-ink-muted">/{cat.slug}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-muted">
                        {cat.parent_id ? categoryMap[cat.parent_id]?.name || 'Parent' : 'Top Level'}
                      </td>
                      <td className="px-4 py-3 text-xs uppercase text-ink-muted">{cat.kind.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">{cat.sort_order}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={cat.is_active ? 'active' : 'inactive'} />
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditCat(cat)}
                          className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium hover:bg-surface-subtle"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCategory(cat)}
                          className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : collections.length === 0 ? (
        <EmptyState title="No collections found" description="Create Sports & Performance or Lifestyle & Fashion collections." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-surface-border bg-surface">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-surface-border text-left text-sm">
              <thead className="bg-surface-subtle text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Collection</th>
                  <th className="px-4 py-3">Group</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {collections.map((col) => (
                  <tr key={col.id} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{col.name}</p>
                      <p className="text-xs text-ink-muted">/{col.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-ink">{col.group_name}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{col.sort_order}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={col.is_active ? 'active' : 'inactive'} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditCol(col)}
                        className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium hover:bg-surface-subtle"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCollection(col)}
                        className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? `Edit Category: ${editingCat.name}` : 'Add Category'}
      >
        <form onSubmit={saveCategory} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Name *
              </label>
              <input
                type="text"
                required
                value={catForm.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setCatForm((f) => ({ ...f, name, slug: editingCat ? f.slug : slugify(name) }));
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
                value={catForm.slug}
                onChange={(e) => setCatForm((f) => ({ ...f, slug: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Parent Category
              </label>
              <select
                value={catForm.parent_id}
                onChange={(e) => setCatForm((f) => ({ ...f, parent_id: e.target.value }))}
                className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              >
                <option value="">None (Top Level)</option>
                {categories
                  .filter((c) => !editingCat || c.id !== editingCat.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Kind
              </label>
              <select
                value={catForm.kind}
                onChange={(e) => setCatForm((f) => ({ ...f, kind: e.target.value }))}
                className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              >
                <option value="audience">Audience (Men/Women/Kids)</option>
                <option value="footwear_type">Footwear Type</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Sort Order
              </label>
              <input
                type="number"
                value={catForm.sort_order}
                onChange={(e) => setCatForm((f) => ({ ...f, sort_order: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={catForm.is_active}
              onChange={(e) => setCatForm((f) => ({ ...f, is_active: e.target.checked }))}
            />
            Category is active
          </label>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Category'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={colModalOpen}
        onClose={() => setColModalOpen(false)}
        title={editingCol ? `Edit Collection: ${editingCol.name}` : 'Add Collection'}
      >
        <form onSubmit={saveCollection} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Name *
              </label>
              <input
                type="text"
                required
                value={colForm.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setColForm((f) => ({ ...f, name, slug: editingCol ? f.slug : slugify(name) }));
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
                value={colForm.slug}
                onChange={(e) => setColForm((f) => ({ ...f, slug: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Group *
              </label>
              <input
                type="text"
                required
                value={colForm.group_name}
                onChange={(e) => setColForm((f) => ({ ...f, group_name: e.target.value }))}
                placeholder="Sports & Performance or Lifestyle & Fashion"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1">
                Sort Order
              </label>
              <input
                type="number"
                value={colForm.sort_order}
                onChange={(e) => setColForm((f) => ({ ...f, sort_order: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={colForm.is_active}
              onChange={(e) => setColForm((f) => ({ ...f, is_active: e.target.checked }))}
            />
            Collection is active
          </label>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              onClick={() => setColModalOpen(false)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Collection'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
