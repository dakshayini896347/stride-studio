import { useCallback, useEffect, useState } from 'react';
import { Archive, Edit2, Plus, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { getCatalogMediaUrl } from '../../lib/supabase/storage';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { PriceDisplay } from '../../components/PriceDisplay';
import { ProductEditorModal } from './ProductEditorModal';
import { recordAdminActivity } from '../../utils/activityLogger';

const PAGE_SIZE = 10;

export function ProductsPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [sortBy, setSortBy] = useState('created_at_desc');

  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [taxClasses, setTaxClasses] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const loadLookups = useCallback(async () => {
    const [bRes, catRes, colRes, supRes, taxRes] = await Promise.all([
      supabase.from('brands').select('id, name').eq('is_archived', false).order('name'),
      supabase.from('categories').select('id, name, kind').eq('is_active', true).order('sort_order'),
      supabase.from('collections').select('id, name, group_name').eq('is_active', true).order('sort_order'),
      supabase.from('suppliers').select('id, name').eq('is_archived', false).order('name'),
      supabase.from('tax_classes').select('id, name, hsn_code').eq('is_active', true).order('name'),
    ]);
    setBrands(bRes.data || []);
    setCategories(catRes.data || []);
    setCollections(colRes.data || []);
    setSuppliers(supRes.data || []);
    setTaxClasses(taxRes.data || []);
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      let query = supabase
        .from('products')
        .select(
          'id, name, slug, mrp, selling_price, status, created_at, brands(name), product_images(storage_path, is_primary), product_variants(id, is_active)',
          { count: 'exact' }
        )
        .range(from, to);

      if (statusFilter !== 'all') query = query.eq('status', statusFilter);
      if (brandFilter !== 'all') query = query.eq('brand_id', brandFilter);
      if (debouncedSearch.trim()) {
        query = query.or(`name.ilike.%${debouncedSearch.trim()}%,slug.ilike.%${debouncedSearch.trim()}%`);
      }

      if (sortBy === 'price_asc') query = query.order('selling_price', { ascending: true });
      else if (sortBy === 'price_desc') query = query.order('selling_price', { ascending: false });
      else if (sortBy === 'name_asc') query = query.order('name', { ascending: true });
      else query = query.order('created_at', { ascending: false });

      const { data, count, error: qErr } = await query;
      if (qErr) throw qErr;
      setRows(data || []);
      setTotal(count || 0);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load products.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, brandFilter, sortBy, debouncedSearch]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  async function archiveProduct(row) {
    if (!window.confirm(`Archive product "${row.name}"?`)) return;
    try {
      const { error: uErr } = await supabase
        .from('products')
        .update({ status: 'archived' })
        .eq('id', row.id);
      if (uErr) throw uErr;
      await recordAdminActivity({
        action: 'archive',
        entityType: 'product',
        entityId: row.id,
        summary: `Archived product "${row.name}"`,
      });
      showToast('Product archived.', 'success');
      loadProducts();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to archive product.'), 'error');
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Product',
      render: (row) => {
        const primaryImg =
          row.product_images?.find((i) => i.is_primary) || row.product_images?.[0];
        const imgUrl = getCatalogMediaUrl(primaryImg?.storage_path);
        return (
          <div className="flex items-center gap-3">
            {imgUrl ? (
              <img
                src={imgUrl}
                alt={row.name}
                className="h-11 w-11 rounded border border-surface-border bg-surface-subtle object-contain p-0.5 shrink-0"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded border border-surface-border bg-surface-subtle text-[10px] font-bold text-ink-muted shrink-0">
                NO IMG
              </div>
            )}
            <div className="min-w-0">
              <p className="font-semibold text-ink truncate max-w-[220px]">{row.name}</p>
              <p className="text-xs text-ink-muted">{row.brands?.name || '—'}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'price',
      label: 'Pricing (INR)',
      render: (row) => <PriceDisplay mrp={row.mrp} sellingPrice={row.selling_price} />,
    },
    {
      key: 'variants',
      label: 'Variants',
      render: (row) => {
        const totalV = row.product_variants?.length || 0;
        const activeV = row.product_variants?.filter((v) => v.is_active).length || 0;
        return (
          <span className="text-xs tabular-nums text-ink-muted">
            {activeV} active / {totalV} total
          </span>
        );
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingId(row.id);
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium hover:bg-surface-subtle"
          >
            <Edit2 className="h-3.5 w-3.5" />
            Edit
          </button>
          {row.status !== 'archived' && (
            <button
              type="button"
              onClick={() => archiveProduct(row)}
              className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              <Archive className="h-3.5 w-3.5" />
              Archive
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Manage STRIDE STUDIO multi-brand footwear catalog, galleries, pricing, and variants."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Products' }]}
        actions={
          <button
            type="button"
            onClick={() => {
              if (brands.length === 0) {
                showToast('Create at least one active brand before adding products.', 'warning');
                return;
              }
              setEditingId(null);
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search products..."
            aria-label="Search products"
            className="w-full rounded-lg border border-surface-border bg-surface pl-9 pr-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          aria-label="Filter by status"
          className="rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>

        <select
          value={brandFilter}
          onChange={(e) => {
            setPage(1);
            setBrandFilter(e.target.value);
          }}
          aria-label="Filter by brand"
          className="rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
        >
          <option value="all">All brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort products"
          className="rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
        >
          <option value="created_at_desc">Newest first</option>
          <option value="name_asc">Name (A–Z)</option>
          <option value="price_asc">Selling price (Low to High)</option>
          <option value="price_desc">Selling price (High to Low)</option>
        </select>
      </div>

      {loading ? (
        <LoadingState message="Loading products..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadProducts} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            emptyComponent={
              <EmptyState
                title="No products found"
                description="Add a footwear product once at least one authorized brand is configured."
              />
            }
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
        </>
      )}

      <ProductEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        productId={editingId}
        brands={brands}
        categories={categories}
        collections={collections}
        suppliers={suppliers}
        taxClasses={taxClasses}
        onSaved={loadProducts}
      />
    </div>
  );
}
