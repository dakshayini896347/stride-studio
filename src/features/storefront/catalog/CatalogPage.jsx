import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Filter, Search, X } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useDebounce } from '../../../hooks/useDebounce';
import { Pagination } from '../../../components/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { ProductCard } from '../components/ProductCard';
import { QuickViewModal } from '../components/QuickViewModal';

const PAGE_SIZE = 12;

export function CatalogPage({ fixedAudience = null }) {
  const { slug: routeSlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [availabilityMap, setAvailabilityMap] = useState({});

  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const debouncedQuery = useDebounce(searchInput, 250);

  const [audienceFilter, setAudienceFilter] = useState(
    fixedAudience || searchParams.get('audience') || 'all'
  );
  const [typeFilter, setTypeFilter] = useState(searchParams.get('type') || 'all');
  const [brandFilter, setBrandFilter] = useState(searchParams.get('brand') || 'all');
  const [collectionFilter, setCollectionFilter] = useState(
    searchParams.get('collection') || 'all'
  );
  const [sizeFilter, setSizeFilter] = useState(searchParams.get('size') || 'all');
  const [colorFilter, setColorFilter] = useState(searchParams.get('color') || 'all');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [onlyInStock, setOnlyInStock] = useState(searchParams.get('inStock') === 'true');
  const [sortBy, setSortBy] = useState(searchParams.get('sort') || 'newest');
  const [page, setPage] = useState(1);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  // Sync route-driven filters (/men, /women, /kids, /brands/:slug, /collections/:slug)
  useEffect(() => {
    const pathname = window.location.pathname;
    if (fixedAudience) {
      setAudienceFilter(fixedAudience);
    } else {
      setAudienceFilter(searchParams.get('audience') || 'all');
    }
    if (pathname.startsWith('/brands/') && routeSlug) {
      setBrandFilter(routeSlug);
    } else {
      setBrandFilter(searchParams.get('brand') || 'all');
    }
    if (pathname.startsWith('/collections/') && routeSlug) {
      setCollectionFilter(routeSlug);
    } else {
      setCollectionFilter(searchParams.get('collection') || 'all');
    }
    setTypeFilter(searchParams.get('type') || 'all');
    setSearchInput(searchParams.get('q') || '');
    setSortBy(searchParams.get('sort') || 'newest');
    setPage(1);
  }, [fixedAudience, routeSlug, searchParams]);

  const loadCatalog = useCallback(async () => {
    if (!supabase) {
      setError('Supabase client is not configured.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [prodRes, brandRes, catRes, colRes] = await Promise.all([
        supabase
          .from('products')
          .select(
            'id, name, slug, mrp, selling_price, is_featured, is_trending, created_at, brands(id, name, slug), product_images(storage_path, alt_text, color, is_primary, sort_order), product_variants(id, sku, size, color, color_hex, mrp_override, selling_price_override, is_active), product_categories(category_id), product_collections(collection_id)'
          )
          .eq('status', 'active')
          .order('created_at', { ascending: false }),
        supabase
          .from('brands')
          .select('id, name, slug')
          .eq('is_active', true)
          .eq('is_archived', false)
          .order('name'),
        supabase.from('categories').select('id, name, slug, kind').eq('is_active', true).order('sort_order'),
        supabase.from('collections').select('id, name, slug, group_name').eq('is_active', true).order('sort_order'),
      ]);

      const err = prodRes.error || brandRes.error || catRes.error || colRes.error;
      if (err) throw err;

      const loadedProducts = prodRes.data || [];
      setProducts(loadedProducts);
      setBrands(brandRes.data || []);
      setCategories(catRes.data || []);
      setCollections(colRes.data || []);

      const allVariantIds = loadedProducts.flatMap((p) =>
        (p.product_variants || []).filter((v) => v.is_active).map((v) => v.id)
      );
      if (allVariantIds.length > 0) {
        const { data: availData } = await supabase.rpc('get_public_variant_availability', {
          p_variant_ids: allVariantIds,
        });
        const map = {};
        (availData || []).forEach((a) => {
          map[a.variant_id] = a;
        });
        setAvailabilityMap(map);
      }
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load footwear catalogue.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const catBySlug = useMemo(() => {
    const m = {};
    categories.forEach((c) => {
      m[c.slug] = c;
    });
    return m;
  }, [categories]);

  const colBySlug = useMemo(() => {
    const m = {};
    collections.forEach((c) => {
      m[c.slug] = c;
    });
    return m;
  }, [collections]);

  const allSizes = useMemo(() => {
    const s = new Set();
    products.forEach((p) =>
      (p.product_variants || []).forEach((v) => {
        if (v.is_active && v.size) s.add(v.size);
      })
    );
    return Array.from(s).sort();
  }, [products]);

  const allColors = useMemo(() => {
    const c = new Set();
    products.forEach((p) =>
      (p.product_variants || []).forEach((v) => {
        if (v.is_active && v.color) c.add(v.color);
      })
    );
    return Array.from(c).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const minP = minPrice !== '' ? Number(minPrice) : null;
    const maxP = maxPrice !== '' ? Number(maxPrice) : null;

    const list = products.filter((p) => {
      const catIds = (p.product_categories || []).map((pc) => pc.category_id);
      const colIds = (p.product_collections || []).map((pc) => pc.collection_id);
      const activeVars = (p.product_variants || []).filter((v) => v.is_active);

      if (audienceFilter !== 'all') {
        const audCat = catBySlug[audienceFilter];
        if (audCat && !catIds.includes(audCat.id)) return false;
      }

      if (typeFilter !== 'all') {
        const tCat = catBySlug[typeFilter];
        if (tCat && !catIds.includes(tCat.id)) return false;
      }

      if (brandFilter !== 'all') {
        if (p.brands?.slug !== brandFilter) return false;
      }

      if (collectionFilter !== 'all') {
        const col = colBySlug[collectionFilter];
        if (col && !colIds.includes(col.id)) return false;
      }

      if (sizeFilter !== 'all') {
        if (!activeVars.some((v) => v.size === sizeFilter)) return false;
      }

      if (colorFilter !== 'all') {
        if (!activeVars.some((v) => v.color === colorFilter)) return false;
      }

      if (minP !== null && Number.isFinite(minP) && Number(p.selling_price) < minP) return false;
      if (maxP !== null && Number.isFinite(maxP) && Number(p.selling_price) > maxP) return false;

      if (onlyInStock) {
        const hasStock = activeVars.some((v) => availabilityMap[v.id]?.in_stock);
        if (!hasStock) return false;
      }

      if (q) {
        const catNames = catIds
          .map((id) => categories.find((c) => c.id === id)?.name || '')
          .join(' ')
          .toLowerCase();
        const hay = `${p.name} ${p.brands?.name || ''} ${catNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => Number(a.selling_price) - Number(b.selling_price));
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => Number(b.selling_price) - Number(a.selling_price));
    } else if (sortBy === 'name_asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'featured') {
      sorted.sort((a, b) => Number(b.is_featured) - Number(a.is_featured));
    } else {
      sorted.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    return sorted;
  }, [
    products,
    debouncedQuery,
    audienceFilter,
    typeFilter,
    brandFilter,
    collectionFilter,
    sizeFilter,
    colorFilter,
    minPrice,
    maxPrice,
    onlyInStock,
    sortBy,
    catBySlug,
    colBySlug,
    categories,
    availabilityMap,
  ]);

  const paginatedProducts = filteredProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function clearFilters() {
    setSearchInput('');
    if (!fixedAudience) setAudienceFilter('all');
    setTypeFilter('all');
    setBrandFilter('all');
    setCollectionFilter('all');
    setSizeFilter('all');
    setColorFilter('all');
    setMinPrice('');
    setMaxPrice('');
    setOnlyInStock(false);
    setPage(1);
    setSearchParams({});
  }

  const audienceCategories = categories.filter((c) => c.kind === 'audience');
  const typeCategories = categories.filter((c) => c.kind === 'footwear_type');

  const headingTitle = fixedAudience
    ? `${fixedAudience.charAt(0).toUpperCase() + fixedAudience.slice(1)}'s Footwear`
    : brandFilter !== 'all'
    ? brands.find((b) => b.slug === brandFilter)?.name || 'Brand Catalogue'
    : collectionFilter !== 'all'
    ? colBySlug[collectionFilter]?.name || 'Collection'
    : 'All Footwear';

  const filterPanelContent = (
    <div className="space-y-5 text-sm">
      {!fixedAudience && (
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1.5">
            Audience
          </label>
          <select
            value={audienceFilter}
            onChange={(e) => {
              setPage(1);
              setAudienceFilter(e.target.value);
            }}
            className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs"
          >
            <option value="all">All Audiences</option>
            {audienceCategories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1.5">
          Footwear Type
        </label>
        <select
          value={typeFilter}
          onChange={(e) => {
            setPage(1);
            setTypeFilter(e.target.value);
          }}
          className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs"
        >
          <option value="all">All Footwear Types</option>
          {typeCategories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1.5">
          Brand
        </label>
        <select
          value={brandFilter}
          onChange={(e) => {
            setPage(1);
            setBrandFilter(e.target.value);
          }}
          className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs"
        >
          <option value="all">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1.5">
          Collection
        </label>
        <select
          value={collectionFilter}
          onChange={(e) => {
            setPage(1);
            setCollectionFilter(e.target.value);
          }}
          className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs"
        >
          <option value="all">All Collections</option>
          {collections.map((col) => (
            <option key={col.id} value={col.slug}>
              {col.name} ({col.group_name})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-bold uppercase text-ink-muted mb-1">
            Min INR
          </label>
          <input
            type="number"
            min="0"
            value={minPrice}
            onChange={(e) => {
              setPage(1);
              setMinPrice(e.target.value);
            }}
            placeholder="0"
            className="w-full rounded-lg border border-surface-border px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-ink-muted mb-1">
            Max INR
          </label>
          <input
            type="number"
            min="0"
            value={maxPrice}
            onChange={(e) => {
              setPage(1);
              setMaxPrice(e.target.value);
            }}
            placeholder="Any"
            className="w-full rounded-lg border border-surface-border px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-bold uppercase text-ink-muted mb-1">
            Size
          </label>
          <select
            value={sizeFilter}
            onChange={(e) => {
              setPage(1);
              setSizeFilter(e.target.value);
            }}
            className="w-full rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
          >
            <option value="all">All</option>
            {allSizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-ink-muted mb-1">
            Color
          </label>
          <select
            value={colorFilter}
            onChange={(e) => {
              setPage(1);
              setColorFilter(e.target.value);
            }}
            className="w-full rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
          >
            <option value="all">All</option>
            {allColors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
        <input
          type="checkbox"
          checked={onlyInStock}
          onChange={(e) => {
            setPage(1);
            setOnlyInStock(e.target.checked);
          }}
        />
        In-stock products only
      </label>

      <button
        type="button"
        onClick={clearFilters}
        className="w-full rounded-lg border border-surface-border px-3 py-2 text-xs font-bold uppercase text-ink hover:bg-surface-subtle"
      >
        Reset All Filters
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-col gap-4 border-b border-surface-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-ink sm:text-4xl">
            {headingTitle}
          </h1>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'} available
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => {
                setPage(1);
                setSearchInput(e.target.value);
              }}
              placeholder="Search name, brand, category..."
              aria-label="Filter catalogue by keyword"
              className="w-full rounded-lg border border-surface-border bg-surface pl-9 pr-3 py-2 text-xs focus:border-brand-orange focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs font-bold uppercase text-ink lg:hidden"
          >
            <Filter className="h-3.5 w-3.5" />
            Filters
          </button>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort products"
            className="rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs font-semibold text-ink"
          >
            <option value="newest">Sort: Newest</option>
            <option value="featured">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="name_asc">Name: A to Z</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Loading footwear catalogue..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCatalog} />
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside className="hidden lg:block lg:col-span-3">
            <div className="sticky top-28 rounded-xl border border-surface-border bg-surface p-5">
              <h2 className="mb-4 font-display text-lg font-bold uppercase text-ink">Filters</h2>
              {filterPanelContent}
            </div>
          </aside>

          <div className="lg:col-span-9">
            {paginatedProducts.length === 0 ? (
              <EmptyState
                title="No footwear matches your filters"
                description="Try clearing a filter or broadening your price/size search."
                action={
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink"
                  >
                    Clear All Filters
                  </button>
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {paginatedProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onQuickAdd={setQuickViewProduct}
                    />
                  ))}
                </div>
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={filteredProducts.length}
                  onPageChange={setPage}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/55 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Catalog Filters"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileFiltersOpen(false);
          }}
        >
          <div className="h-full w-80 max-w-[85vw] overflow-y-auto bg-surface p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-surface-border pb-3">
              <h2 className="font-display text-xl font-bold uppercase text-ink">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="rounded-md p-1.5 text-ink-muted hover:bg-surface-subtle"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {filterPanelContent}
          </div>
        </div>
      )}

      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
