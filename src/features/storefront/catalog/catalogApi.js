import { supabase } from '../../../lib/supabase/client';
import { resolveCategoryFilter } from './footwearTaxonomy';

const CATALOG_PRODUCT_SELECT =
  'id, name, slug, mrp, selling_price, is_featured, is_trending, created_at, brands(id, name, slug), product_images(storage_path, alt_text, color, is_primary, sort_order), product_variants(id, sku, size, color, color_hex, mrp_override, selling_price_override, is_active), product_categories(category_id), product_collections(collection_id)';

const TAXONOMY_TTL_MS = 5 * 60 * 1000;
const PRODUCT_QUERY_TTL_MS = 90 * 1000;
const AVAILABILITY_TTL_MS = 45 * 1000;

let taxonomyCache = null;
let taxonomyFetchedAt = 0;
let taxonomyInFlight = null;

const productQueryCache = new Map();
const productInFlight = new Map();

const availabilityCache = new Map();
const availabilityInFlight = new Map();

export async function getStoreTaxonomy() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const now = Date.now();
  if (taxonomyCache && now - taxonomyFetchedAt < TAXONOMY_TTL_MS) {
    return taxonomyCache;
  }

  if (taxonomyInFlight) {
    return taxonomyInFlight;
  }

  taxonomyInFlight = (async () => {
    const [brandRes, catRes, colRes] = await Promise.all([
      supabase
        .from('brands')
        .select('id, name, slug')
        .eq('is_active', true)
        .eq('is_archived', false)
        .order('name'),
      supabase
        .from('categories')
        .select('id, parent_id, name, slug, kind, sort_order')
        .eq('is_active', true)
        .order('sort_order'),
      supabase
        .from('collections')
        .select('id, name, slug, group_name')
        .eq('is_active', true)
        .order('sort_order'),
    ]);

    const err = brandRes.error || catRes.error || colRes.error;
    if (err) throw err;

    taxonomyCache = {
      brands: brandRes.data || [],
      categories: catRes.data || [],
      collections: colRes.data || [],
    };
    taxonomyFetchedAt = Date.now();
    return taxonomyCache;
  })().finally(() => {
    taxonomyInFlight = null;
  });

  return taxonomyInFlight;
}

async function fetchProductIdsForCategories(categoryIds) {
  if (!categoryIds || categoryIds.length === 0) return new Set();
  const { data, error } = await supabase
    .from('product_categories')
    .select('product_id')
    .in('category_id', categoryIds);
  if (error) throw error;
  return new Set((data || []).map((row) => row.product_id));
}

async function fetchProductIdsForCollection(collectionId) {
  const { data, error } = await supabase
    .from('product_collections')
    .select('product_id')
    .eq('collection_id', collectionId);
  if (error) throw error;
  return new Set((data || []).map((row) => row.product_id));
}

function intersectSets(baseSet, nextSet) {
  if (!baseSet) return new Set(nextSet);
  const out = new Set();
  for (const id of baseSet) {
    if (nextSet.has(id)) out.add(id);
  }
  return out;
}

export function getCatalogQueryCacheKey({
  audience = 'all',
  typeSlug = 'all',
  subSlug = 'all',
  brandSlug = 'all',
  collectionSlug = 'all',
} = {}) {
  return `${audience}|${typeSlug}|${subSlug}|${brandSlug}|${collectionSlug}`;
}

export function getCachedCatalogResult(queryKey) {
  const hit = productQueryCache.get(queryKey);
  if (!hit) return null;
  if (Date.now() - hit.timestamp > PRODUCT_QUERY_TTL_MS) {
    productQueryCache.delete(queryKey);
    return null;
  }
  return hit.data;
}

/**
 * Fetches ONLY active products matching the current route/category/subcategory/brand/collection.
 * Uses cached taxonomy + set intersection over lightweight link tables before querying `products`.
 */
export async function fetchScopedCatalogProducts({
  audience = 'all',
  typeSlug = 'all',
  subSlug = 'all',
  brandSlug = 'all',
  collectionSlug = 'all',
  taxonomy,
} = {}) {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const resolvedTaxonomy = taxonomy || (await getStoreTaxonomy());
  const cacheKey = getCatalogQueryCacheKey({
    audience,
    typeSlug,
    subSlug,
    brandSlug,
    collectionSlug,
  });

  const cached = getCachedCatalogResult(cacheKey);
  if (cached) {
    return cached;
  }

  if (productInFlight.has(cacheKey)) {
    return productInFlight.get(cacheKey);
  }

  const run = (async () => {
    const resolved = resolveCategoryFilter({
      audience,
      typeSlug,
      subSlug,
      categories: resolvedTaxonomy.categories,
    });

    if (resolved.unmatchedFilter) {
      const emptyPayload = { products: [], resolved };
      productQueryCache.set(cacheKey, { timestamp: Date.now(), data: emptyPayload });
      return emptyPayload;
    }

    let brandId = null;
    if (brandSlug && brandSlug !== 'all') {
      const brand = resolvedTaxonomy.brands.find((b) => b.slug === brandSlug);
      if (!brand) {
        const emptyPayload = { products: [], resolved };
        productQueryCache.set(cacheKey, { timestamp: Date.now(), data: emptyPayload });
        return emptyPayload;
      }
      brandId = brand.id;
    }

    let collectionId = null;
    if (collectionSlug && collectionSlug !== 'all') {
      const col = resolvedTaxonomy.collections.find((c) => c.slug === collectionSlug);
      if (!col) {
        const emptyPayload = { products: [], resolved };
        productQueryCache.set(cacheKey, { timestamp: Date.now(), data: emptyPayload });
        return emptyPayload;
      }
      collectionId = col.id;
    }

    // Run lightweight junction-table lookups in parallel to narrow down matching product IDs
    const lookupTasks = [];
    if (resolved.audienceCategoryIds.length > 0) {
      lookupTasks.push(fetchProductIdsForCategories(resolved.audienceCategoryIds));
    }
    if (resolved.categoryMatchIds.length > 0) {
      lookupTasks.push(fetchProductIdsForCategories(resolved.categoryMatchIds));
    }
    if (collectionId) {
      lookupTasks.push(fetchProductIdsForCollection(collectionId));
    }

    let scopedIds = null;
    if (lookupTasks.length > 0) {
      const idSets = await Promise.all(lookupTasks);
      for (const s of idSets) {
        scopedIds = intersectSets(scopedIds, s);
      }
      if (!scopedIds || scopedIds.size === 0) {
        const emptyPayload = { products: [], resolved };
        productQueryCache.set(cacheKey, { timestamp: Date.now(), data: emptyPayload });
        return emptyPayload;
      }
    }

    let query = supabase
      .from('products')
      .select(CATALOG_PRODUCT_SELECT)
      .eq('status', 'active')
      .order('created_at', { ascending: false });

    if (brandId) {
      query = query.eq('brand_id', brandId);
    }
    if (scopedIds) {
      query = query.in('id', Array.from(scopedIds));
    }

    const { data, error } = await query;
    if (error) throw error;

    const payload = {
      products: data || [],
      resolved,
    };

    if (productQueryCache.size > 40) {
      const oldestKey = productQueryCache.keys().next().value;
      productQueryCache.delete(oldestKey);
    }
    productQueryCache.set(cacheKey, { timestamp: Date.now(), data: payload });
    return payload;
  })().finally(() => {
    productInFlight.delete(cacheKey);
  });

  productInFlight.set(cacheKey, run);
  return run;
}

export async function fetchVariantAvailability(variantIds = []) {
  if (!supabase || !variantIds || variantIds.length === 0) return {};
  const now = Date.now();
  const cachedMap = {};
  const missingIds = [];

  for (const id of variantIds) {
    const entry = availabilityCache.get(id);
    if (entry && now - entry.timestamp < AVAILABILITY_TTL_MS) {
      cachedMap[id] = entry.value;
    } else {
      missingIds.push(id);
    }
  }

  if (missingIds.length === 0) {
    return cachedMap;
  }

  const sortedKey = [...new Set(missingIds)].sort().join(',');
  if (availabilityInFlight.has(sortedKey)) {
    const sharedFresh = await availabilityInFlight.get(sortedKey);
    return { ...cachedMap, ...sharedFresh };
  }

  const rpcPromise = (async () => {
    const { data, error } = await supabase.rpc('get_public_variant_availability', {
      p_variant_ids: missingIds,
    });
    if (error) return {};

    const freshOnly = {};
    const stamp = Date.now();
    for (const row of data || []) {
      freshOnly[row.variant_id] = row;
      availabilityCache.set(row.variant_id, { timestamp: stamp, value: row });
    }
    return freshOnly;
  })().finally(() => {
    availabilityInFlight.delete(sortedKey);
  });

  availabilityInFlight.set(sortedKey, rpcPromise);
  const freshOnly = await rpcPromise;
  return { ...cachedMap, ...freshOnly };
}
