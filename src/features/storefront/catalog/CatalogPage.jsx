import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, Filter, Search, X } from 'lucide-react';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useDebounce } from '../../../hooks/useDebounce';
import { Pagination } from '../../../components/Pagination';
import { EmptyState, ErrorState } from '../../../components/States';
import { ProductCard } from '../components/ProductCard';
import { ProductCardSkeleton } from '../components/ProductCardSkeleton';
import { QuickViewModal } from '../components/QuickViewModal';
import {
  AUDIENCE_META,
  buildCategoryBrowseUrl,
  getMainCategoriesForAudience,
  getSubcategoriesForSelection,
  resolveCategoryFilter,
} from './footwearTaxonomy';
import {
  fetchScopedCatalogProducts,
  fetchVariantAvailability,
  getCachedCatalogResult,
  getCatalogQueryCacheKey,
  getStoreTaxonomy,
} from './catalogApi';

const PAGE_SIZE = 12;

export function CatalogPage({ fixedAudience = null }) {
  const { slug: routeSlug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isBrandRoute = location.pathname.startsWith('/brands/') && Boolean(routeSlug);
  const isCollectionRoute = location.pathname.startsWith('/collections/') && Boolean(routeSlug);

  const audienceFilter = fixedAudience || searchParams.get('audience') || 'all';
  const typeFilter = searchParams.get('type') || 'all';
  const subFilter = searchParams.get('sub') || 'all';
  const brandFilter = isBrandRoute ? routeSlug : searchParams.get('brand') || 'all';
  const collectionFilter = isCollectionRoute
    ? routeSlug
    : searchParams.get('collection') || 'all';
  const sizeFilter = searchParams.get('size') || 'all';
  const colorFilter = searchParams.get('color') || 'all';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const onlyInStock = searchParams.get('inStock') === 'true';
  const sortBy = searchParams.get('sort') || 'newest';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
  const urlQuery = searchParams.get('q') || '';

  const [searchInput, setSearchInput] = useState(urlQuery);
  const debouncedQuery = useDebounce(searchInput, 220);

  const [taxonomy, setTaxonomy] = useState({ brands: [], categories: [], collections: [] });
  const [products, setProducts] = useState([]);
  const [availabilityMap, setAvailabilityMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  const requestIdRef = useRef(0);
  const searchDirtyRef = useRef(false);
  const checkedVariantIdsRef = useRef(new Set());

  // Sync local search input when URL changes via navigation / browser back-forward
  useEffect(() => {
    searchDirtyRef.current = false;
    setSearchInput(urlQuery);
  }, [urlQuery]);

  // Write debounced keyword search cleanly into URL params ONLY after deliberate user typing
  useEffect(() => {
    if (!searchDirtyRef.current || debouncedQuery !== searchInput) return;
    const trimmed = debouncedQuery.trim();
    searchDirtyRef.current = false;
    if (trimmed === urlQuery) return;

    const next = new URLSearchParams(searchParams);
    if (trimmed) {
      next.set('q', trimmed);
    } else {
      next.delete('q');
    }
    next.delete('page');
    setSearchParams(next, { replace: true });
  }, [debouncedQuery, searchInput, urlQuery, searchParams, setSearchParams]);

  const buildPreservedCategoryUrl = useCallback(
    ({ audience = 'all', type = 'all', sub = 'all' } = {}) => {
      const base = buildCategoryBrowseUrl({ audience, type, sub });
      const [pathname, existingQuery = ''] = base.split('?');
      const params = new URLSearchParams(existingQuery);
      for (const key of ['q', 'sort', 'brand', 'collection', 'size', 'color', 'minPrice', 'maxPrice', 'inStock']) {
        if ((isBrandRoute && key === 'brand') || (isCollectionRoute && key === 'collection')) {
          continue;
        }
        const val = searchParams.get(key);
        if (val) params.set(key, val);
      }
      const qs = params.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [searchParams, isBrandRoute, isCollectionRoute]
  );

  const updateUrlParam = useCallback(
    (updates, { replace = false } = {}) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, val] of Object.entries(updates)) {
        if (val === null || val === undefined || val === '' || val === 'all' || val === false) {
          next.delete(key);
        } else {
          next.set(key, String(val));
        }
      }
      if (!Object.prototype.hasOwnProperty.call(updates, 'page')) {
        next.delete('page');
      }

      // Leaving dedicated /brands/:slug or /collections/:slug when resetting that filter via dropdown
      if (isBrandRoute && Object.prototype.hasOwnProperty.call(updates, 'brand')) {
        const nextBrand = updates.brand;
        next.delete('brand');
        if (!nextBrand || nextBrand === 'all') {
          const qs = next.toString();
          navigate(qs ? `/shop?${qs}` : '/shop', { replace });
          return;
        }
        const qs = next.toString();
        navigate(qs ? `/brands/${nextBrand}?${qs}` : `/brands/${nextBrand}`, { replace });
        return;
      }

      if (isCollectionRoute && Object.prototype.hasOwnProperty.call(updates, 'collection')) {
        const nextCol = updates.collection;
        next.delete('collection');
        if (!nextCol || nextCol === 'all') {
          const qs = next.toString();
          navigate(qs ? `/shop?${qs}` : '/shop', { replace });
          return;
        }
        const qs = next.toString();
        navigate(qs ? `/collections/${nextCol}?${qs}` : `/collections/${nextCol}`, { replace });
        return;
      }

      if (next.toString() === searchParams.toString()) return;
      setSearchParams(next, { replace });
    },
    [searchParams, setSearchParams, isBrandRoute, isCollectionRoute, navigate]
  );

  const loadScopedCatalog = useCallback(async () => {
    const activeRequestId = ++requestIdRef.current;
    const queryKey = getCatalogQueryCacheKey({
      audience: audienceFilter,
      typeSlug: typeFilter,
      subSlug: subFilter,
      brandSlug: brandFilter,
      collectionSlug: collectionFilter,
    });

    const cachedPayload = getCachedCatalogResult(queryKey);
    if (!cachedPayload) {
      // Clear stale results immediately so old category items never flash while loading a new category
      setProducts([]);
      setLoading(true);
    } else {
      const nextProducts = cachedPayload.products || [];
      setProducts((prev) => (prev === nextProducts ? prev : nextProducts));
      setLoading(false);
    }
    setError('');

    try {
      const storeTax = await getStoreTaxonomy();
      if (requestIdRef.current !== activeRequestId) return;
      setTaxonomy((prev) => (prev === storeTax ? prev : storeTax));

      const payload = await fetchScopedCatalogProducts({
        audience: audienceFilter,
        typeSlug: typeFilter,
        subSlug: subFilter,
        brandSlug: brandFilter,
        collectionSlug: collectionFilter,
        taxonomy: storeTax,
      });

      if (requestIdRef.current !== activeRequestId) return;
      const nextProducts = payload.products || [];
      setProducts((prev) => (prev === nextProducts ? prev : nextProducts));
      setLoading(false);
    } catch (err) {
      if (requestIdRef.current !== activeRequestId) return;
      setError(normalizeSupabaseError(err, 'Unable to load footwear catalogue.'));
      setLoading(false);
    }
  }, [audienceFilter, typeFilter, subFilter, brandFilter, collectionFilter]);

  useEffect(() => {
    loadScopedCatalog();
  }, [loadScopedCatalog]);

  const resolvedCategory = useMemo(
    () =>
      resolveCategoryFilter({
        audience: audienceFilter,
        typeSlug: typeFilter,
        subSlug: subFilter,
        categories: taxonomy.categories,
      }),
    [audienceFilter, typeFilter, subFilter, taxonomy.categories]
  );

  const categoryNameById = useMemo(() => {
    const map = new Map();
    for (const c of taxonomy.categories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [taxonomy.categories]);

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

  const activeAvailabilityMap = onlyInStock ? availabilityMap : null;

  const filteredProducts = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const minP = minPrice !== '' ? Number(minPrice) : null;
    const maxP = maxPrice !== '' ? Number(maxPrice) : null;

    const list = products.filter((p) => {
      const catIds = (p.product_categories || []).map((pc) => pc.category_id);
      const activeVars = (p.product_variants || []).filter((v) => v.is_active);

      if (sizeFilter !== 'all' && !activeVars.some((v) => v.size === sizeFilter)) {
        return false;
      }
      if (colorFilter !== 'all' && !activeVars.some((v) => v.color === colorFilter)) {
        return false;
      }
      if (minP !== null && Number.isFinite(minP) && Number(p.selling_price) < minP) {
        return false;
      }
      if (maxP !== null && Number.isFinite(maxP) && Number(p.selling_price) > maxP) {
        return false;
      }
      if (activeAvailabilityMap && !activeVars.some((v) => activeAvailabilityMap[v.id]?.in_stock)) {
        return false;
      }
      if (q) {
        const catNames = catIds
          .map((id) => categoryNameById.get(id) || '')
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
    sizeFilter,
    colorFilter,
    minPrice,
    maxPrice,
    activeAvailabilityMap,
    sortBy,
    categoryNameById,
  ]);

  const paginatedProducts = useMemo(
    () => filteredProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredProducts, page]
  );

  // Hydrate missing variant stock once per rendered set without creating circular dependency loops
  const missingVariantKey = useMemo(() => {
    const source = onlyInStock ? products : paginatedProducts;
    const missing = [];
    for (const p of source) {
      for (const v of p.product_variants || []) {
        if (
          v.is_active &&
          !Object.prototype.hasOwnProperty.call(availabilityMap, v.id) &&
          !checkedVariantIdsRef.current.has(v.id)
        ) {
          missing.push(v.id);
        }
      }
    }
    return missing.join(',');
  }, [onlyInStock, products, paginatedProducts, availabilityMap]);

  useEffect(() => {
    if (!missingVariantKey) return undefined;
    let active = true;
    let completed = false;
    const checkedSet = checkedVariantIdsRef.current;
    const idsToFetch = missingVariantKey.split(',');
    idsToFetch.forEach((id) => checkedSet.add(id));

    fetchVariantAvailability(idsToFetch).then((map) => {
      completed = true;
      if (!active || !map || Object.keys(map).length === 0) return;

      setAvailabilityMap((prev) => {
        let changed = false;
        for (const [key, nextVal] of Object.entries(map)) {
          const prevVal = prev[key];
          if (
            !prevVal ||
            prevVal.in_stock !== nextVal?.in_stock ||
            prevVal.max_orderable_qty !== nextVal?.max_orderable_qty ||
            prevVal.stock_status !== nextVal?.stock_status
          ) {
            changed = true;
            break;
          }
        }
        return changed ? { ...prev, ...map } : prev;
      });
    });

    return () => {
      active = false;
      if (!completed) {
        idsToFetch.forEach((id) => checkedSet.delete(id));
      }
    };
  }, [missingVariantKey]);

  function clearFilters() {
    searchDirtyRef.current = false;
    setSearchInput('');
    if (isBrandRoute || isCollectionRoute) {
      navigate('/shop');
      return;
    }
    if (searchParams.toString() === '') return;
    setSearchParams({});
  }

  const effectiveAudience =
    resolvedCategory.effectiveAudience !== 'all'
      ? resolvedCategory.effectiveAudience
      : audienceFilter;

  const availableMainCategories = useMemo(
    () => getMainCategoriesForAudience(effectiveAudience),
    [effectiveAudience]
  );

  const selectedMainSlug =
    resolvedCategory.resolvedMainSlug !== 'all'
      ? resolvedCategory.resolvedMainSlug
      : typeFilter;

  const availableSubcategories = useMemo(
    () => getSubcategoriesForSelection(effectiveAudience, selectedMainSlug),
    [effectiveAudience, selectedMainSlug]
  );

  const audienceMeta = AUDIENCE_META[effectiveAudience] || null;
  const activeBrand = taxonomy.brands.find((b) => b.slug === brandFilter);
  const activeCollection = taxonomy.collections.find((c) => c.slug === collectionFilter);

  const headingParts = [];
  if (audienceMeta) headingParts.push(audienceMeta.label);
  if (resolvedCategory.mainLabel) headingParts.push(resolvedCategory.mainLabel);
  if (resolvedCategory.subLabel) headingParts.push(resolvedCategory.subLabel);

  const headingTitle =
    headingParts.length > 0
      ? headingParts.join(' · ')
      : activeBrand?.name || activeCollection?.name || 'All Footwear';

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
              const nextAud = e.target.value;
              updateUrlParam({ audience: nextAud, type: null, sub: null });
            }}
            className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs"
          >
            <option value="all">All Audiences</option>
            <option value="men">Men</option>
            <option value="women">Women</option>
            <option value="kids">Kids</option>
          </select>
        </div>
      )}

      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1.5">
          Category
        </label>
        <select
          value={selectedMainSlug}
          onChange={(e) => {
            updateUrlParam({ type: e.target.value, sub: null });
          }}
          className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs"
        >
          <option value="all">All Footwear Categories</option>
          {availableMainCategories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.displayName || c.name}
            </option>
          ))}
        </select>
      </div>

      {availableSubcategories.length > 0 && (
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1.5">
            Subcategory
          </label>
          <select
            value={
              resolvedCategory.resolvedSubSlug !== 'all'
                ? resolvedCategory.resolvedSubSlug
                : subFilter
            }
            onChange={(e) => updateUrlParam({ sub: e.target.value })}
            className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs"
          >
            <option value="all">All {resolvedCategory.mainLabel || 'Subcategories'}</option>
            {availableSubcategories.map((sub) => (
              <option key={sub.slug} value={sub.slug}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1.5">
          Brand
        </label>
        <select
          value={brandFilter}
          onChange={(e) => updateUrlParam({ brand: e.target.value })}
          className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs"
        >
          <option value="all">All Brands</option>
          {taxonomy.brands.map((b) => (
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
          onChange={(e) => updateUrlParam({ collection: e.target.value })}
          className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs"
        >
          <option value="all">All Collections</option>
          {taxonomy.collections.map((col) => (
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
            onChange={(e) => updateUrlParam({ minPrice: e.target.value }, { replace: true })}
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
            onChange={(e) => updateUrlParam({ maxPrice: e.target.value }, { replace: true })}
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
            onChange={(e) => updateUrlParam({ size: e.target.value })}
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
            onChange={(e) => updateUrlParam({ color: e.target.value })}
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
          onChange={(e) => updateUrlParam({ inStock: e.target.checked ? 'true' : null })}
        />
        In-stock products only
      </label>

      <button
        type="button"
        onClick={clearFilters}
        className="w-full rounded-lg border border-surface-border px-3 py-2 text-xs font-bold uppercase text-ink hover:bg-surface-subtle transition-colors"
      >
        Reset All Filters
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Breadcrumb Hierarchy */}
      <nav
        aria-label="Category breadcrumb"
        className="mb-4 flex flex-wrap items-center gap-1.5 text-xs sm:text-[13px] text-ink-muted"
      >
        <Link to="/" className="font-medium hover:text-brand-orange-text transition-colors">
          Home
        </Link>
        {audienceMeta ? (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {resolvedCategory.mainLabel ? (
              <Link
                to={`/${audienceMeta.slug}`}
                className="font-semibold hover:text-brand-orange-text transition-colors"
              >
                {audienceMeta.label}
              </Link>
            ) : (
              <span aria-current="page" className="font-bold text-ink">
                {audienceMeta.label}
              </span>
            )}
            {resolvedCategory.mainLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {resolvedCategory.subLabel ? (
                  <Link
                    to={buildCategoryBrowseUrl({
                      audience: effectiveAudience,
                      type: selectedMainSlug,
                    })}
                    className="font-semibold hover:text-brand-orange-text transition-colors"
                  >
                    {resolvedCategory.mainLabel}
                  </Link>
                ) : (
                  <span aria-current="page" className="font-bold text-ink">
                    {resolvedCategory.mainLabel}
                  </span>
                )}
              </>
            )}
            {resolvedCategory.subLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span aria-current="page" className="font-bold text-ink">
                  {resolvedCategory.subLabel}
                </span>
              </>
            )}
          </>
        ) : resolvedCategory.mainLabel ||
          resolvedCategory.subLabel ||
          activeBrand ||
          activeCollection ? (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <Link to="/shop" className="font-medium hover:text-brand-orange-text transition-colors">
              Shop
            </Link>
            {activeBrand && !resolvedCategory.mainLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span aria-current="page" className="font-bold text-ink">
                  {activeBrand.name}
                </span>
              </>
            )}
            {activeCollection && !activeBrand && !resolvedCategory.mainLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span aria-current="page" className="font-bold text-ink">
                  {activeCollection.name}
                </span>
              </>
            )}
            {resolvedCategory.mainLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {resolvedCategory.subLabel ? (
                  <Link
                    to={buildCategoryBrowseUrl({
                      audience: effectiveAudience,
                      type: selectedMainSlug,
                    })}
                    className="font-semibold hover:text-brand-orange-text transition-colors"
                  >
                    {resolvedCategory.mainLabel}
                  </Link>
                ) : (
                  <span aria-current="page" className="font-bold text-ink">
                    {resolvedCategory.mainLabel}
                  </span>
                )}
              </>
            )}
            {resolvedCategory.subLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span aria-current="page" className="font-bold text-ink">
                  {resolvedCategory.subLabel}
                </span>
              </>
            )}
          </>
        ) : (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span aria-current="page" className="font-bold text-ink">
              All Footwear
            </span>
          </>
        )}
      </nav>

      {/* Header + Search + Sort */}
      <div className="mb-5 flex flex-col gap-4 border-b border-surface-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-ink sm:text-4xl">
            {headingTitle}
          </h1>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {loading
              ? 'Loading matching footwear...'
              : `${filteredProducts.length} product${filteredProducts.length === 1 ? '' : 's'} available`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => {
                searchDirtyRef.current = true;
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
            onChange={(e) => updateUrlParam({ sort: e.target.value })}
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

      {/* Audience Main Category Pills + Active Subcategory Pills */}
      {effectiveAudience !== 'all' && (
        <div className="mb-6 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              to={buildPreservedCategoryUrl({ audience: effectiveAudience })}
              onClick={(e) => {
                if (typeFilter === 'all') e.preventDefault();
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                typeFilter === 'all'
                  ? 'bg-ink text-white'
                  : 'border border-surface-border bg-surface text-ink hover:border-ink'
              }`}
            >
              All {audienceMeta?.label}
            </Link>
            {availableMainCategories.map((cat) => {
              const active = selectedMainSlug === cat.slug;
              return (
                <Link
                  key={cat.slug}
                  to={buildPreservedCategoryUrl({
                    audience: effectiveAudience,
                    type: cat.slug,
                  })}
                  onClick={(e) => {
                    if (active && subFilter === 'all') e.preventDefault();
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                    active
                      ? 'bg-brand-orange text-ink'
                      : 'border border-surface-border bg-surface text-ink hover:border-ink'
                  }`}
                >
                  {cat.name}
                </Link>
              );
            })}
          </div>

          {availableSubcategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pl-0.5">
              <Link
                to={buildPreservedCategoryUrl({
                  audience: effectiveAudience,
                  type: selectedMainSlug,
                })}
                onClick={(e) => {
                  if (subFilter === 'all') e.preventDefault();
                }}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide transition-colors ${
                  subFilter === 'all'
                    ? 'bg-ink text-white'
                    : 'bg-surface-subtle text-ink-muted hover:text-ink'
                }`}
              >
                All {resolvedCategory.mainLabel}
              </Link>
              {availableSubcategories.map((sub) => {
                const active = resolvedCategory.resolvedSubSlug === sub.slug || subFilter === sub.slug;
                return (
                  <Link
                    key={sub.slug}
                    to={buildPreservedCategoryUrl({
                      audience: effectiveAudience,
                      type: selectedMainSlug,
                      sub: sub.slug,
                    })}
                    onClick={(e) => {
                      if (active) e.preventDefault();
                    }}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide transition-colors ${
                      active
                        ? 'bg-brand-orange-soft text-brand-orange-text border border-brand-orange/40'
                        : 'bg-surface-subtle text-ink-muted hover:bg-surface-alt hover:text-ink'
                    }`}
                  >
                    {sub.name}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Main Content States: Loading Skeletons / Error / Scoped Products + Empty State */}
      {error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            checkedVariantIdsRef.current.clear();
            loadScopedCatalog();
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside className="hidden lg:block lg:col-span-3">
            <div className="sticky top-28 rounded-xl border border-surface-border bg-surface p-5">
              <h2 className="mb-4 font-display text-lg font-bold uppercase text-ink">Filters</h2>
              {filterPanelContent}
            </div>
          </aside>

          <div className="lg:col-span-9">
            {loading ? (
              <ProductCardSkeleton count={6} />
            ) : paginatedProducts.length === 0 ? (
              <EmptyState
                title={`No ${headingTitle} match your filters`}
                description={
                  resolvedCategory.subLabel || resolvedCategory.mainLabel
                    ? `There are currently no active items listed under ${headingTitle}. Browse the broader ${
                        resolvedCategory.subLabel && resolvedCategory.mainLabel
                          ? resolvedCategory.mainLabel
                          : audienceMeta?.label || 'footwear'
                      } collection or reset filters.`
                    : 'Try clearing a filter or broadening your price/size search.'
                }
                action={
                  <div className="flex flex-wrap justify-center gap-2.5">
                    {resolvedCategory.subLabel && resolvedCategory.mainLabel && (
                      <Link
                        to={buildCategoryBrowseUrl({
                          audience: effectiveAudience,
                          type: selectedMainSlug,
                        })}
                        className="rounded-lg border border-ink px-4 py-2 text-xs font-bold uppercase text-ink hover:bg-ink hover:text-white transition-colors"
                      >
                        Back to {resolvedCategory.mainLabel}
                      </Link>
                    )}
                    {audienceMeta && typeFilter !== 'all' && (
                      <Link
                        to={`/${audienceMeta.slug}`}
                        className="rounded-lg border border-surface-border px-4 py-2 text-xs font-bold uppercase text-ink hover:border-ink transition-colors"
                      >
                        Browse All {audienceMeta.label}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover"
                    >
                      Clear All Filters
                    </button>
                  </div>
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
                  onPageChange={(nextPage) => updateUrlParam({ page: nextPage })}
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
