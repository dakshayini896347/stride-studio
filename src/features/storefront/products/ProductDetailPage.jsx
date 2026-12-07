import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Check,
  ChevronRight,
  Heart,
  Minus,
  Plus,
  Ruler,
  ShoppingBag,
  ZoomIn,
} from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { getCatalogMediaUrl } from '../../../lib/supabase/storage';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { Modal } from '../../../components/Modal';
import { EmptyState, ErrorState } from '../../../components/States';
import { ProductCard } from '../components/ProductCard';
import { SizeGuideModal } from '../components/SizeGuideModal';
import { useCart } from '../cart/CartContext';
import { useWishlist } from '../wishlist/WishlistContext';
import { useStoreConfig } from '../components/StoreConfigContext';
import { getEffectiveVariantPrices } from '../utils/pricing';
import { formatINR } from '../../../utils/formatters';
import { ProductReviewsSection } from '../reviews/ProductReviewsSection';
import { fetchVariantAvailability } from '../catalog/catalogApi';
import { AUDIENCE_META, buildCategoryBrowseUrl } from '../catalog/footwearTaxonomy';

export function ProductDetailPage() {
  const { slug } = useParams();
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { config } = useStoreConfig();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [availability, setAvailability] = useState({});

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const [selectedColor, setSelectedColor] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const requestIdRef = useRef(0);
  const userSelectedVariantRef = useRef(false);

  const loadProduct = useCallback(async () => {
    if (!supabase || !slug) return;
    const reqId = ++requestIdRef.current;
    userSelectedVariantRef.current = false;
    setLoading(true);
    setError('');
    setRelated([]);
    setAvailability({});

    try {
      const { data, error: qErr } = await supabase
        .from('products')
        .select(
          '*, brands(id, name, slug), product_images(id, storage_path, alt_text, color, sort_order, is_primary), product_variants(id, sku, size, color, color_hex, mrp_override, selling_price_override, is_active), product_categories(category_id, categories(id, name, slug, kind, parent_id)), product_collections(collection_id, collections(id, name, slug))'
        )
        .eq('slug', slug)
        .eq('status', 'active')
        .maybeSingle();

      if (reqId !== requestIdRef.current) return;
      if (qErr) throw qErr;
      if (!data) {
        setProduct(null);
        setLoading(false);
        return;
      }

      setProduct(data);
      const activeVars = (data.product_variants || []).filter((v) => v.is_active);
      const firstColor = activeVars[0]?.color || '';
      setSelectedColor(firstColor);
      setSelectedVariantId(activeVars.find((v) => v.color === firstColor)?.id || activeVars[0]?.id || '');
      setActiveImageIdx(0);
      setQuantity(1);
      setLoading(false);

      // Parallelize non-blocking stock check + related footwear so the product renders immediately
      const availPromise =
        activeVars.length > 0
          ? fetchVariantAvailability(activeVars.map((v) => v.id))
          : Promise.resolve({});

      const relatedPromise = supabase
        .from('products')
        .select(
          'id, name, slug, mrp, selling_price, is_featured, is_trending, brands(id, name, slug), product_images(storage_path, alt_text, is_primary, sort_order), product_variants(id, size, color, is_active)'
        )
        .eq('status', 'active')
        .neq('id', data.id)
        .limit(4)
        .then((res) => res.data || []);

      const [availMap, relData] = await Promise.all([availPromise, relatedPromise]);
      if (reqId !== requestIdRef.current) return;

      setAvailability(availMap || {});
      if (!userSelectedVariantRef.current && availMap) {
        const firstInStock = activeVars.find((v) => availMap[v.id]?.in_stock);
        if (firstInStock) {
          setSelectedColor(firstInStock.color);
          setSelectedVariantId(firstInStock.id);
        }
      }
      setRelated(relData || []);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(normalizeSupabaseError(err, 'Unable to load product details.'));
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  const images = useMemo(() => {
    return (product?.product_images || [])
      .slice()
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  }, [product]);

  const activeVariants = useMemo(
    () => (product?.product_variants || []).filter((v) => v.is_active),
    [product]
  );

  const colors = useMemo(
    () => Array.from(new Set(activeVariants.map((v) => v.color))),
    [activeVariants]
  );

  const variantsForColor = useMemo(
    () => activeVariants.filter((v) => !selectedColor || v.color === selectedColor),
    [activeVariants, selectedColor]
  );

  // Associate gallery focus with product_images.color when matching image exists
  useEffect(() => {
    if (!selectedColor || images.length === 0) return;
    const matchIdx = images.findIndex(
      (im) => im.color && im.color.toLowerCase() === selectedColor.toLowerCase()
    );
    if (matchIdx >= 0) setActiveImageIdx(matchIdx);
  }, [selectedColor, images]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 animate-pulse" aria-busy="true" aria-label="Loading product details">
        <div className="mb-6 h-4 w-56 rounded bg-surface-subtle" />
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-3">
            <div className="aspect-square rounded-xl border border-surface-border bg-surface-subtle" />
            <div className="grid grid-cols-5 gap-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="aspect-square rounded-lg bg-surface-subtle" />
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 space-y-5">
            <div className="h-3.5 w-24 rounded bg-surface-subtle" />
            <div className="h-8 w-3/4 rounded bg-surface-subtle" />
            <div className="h-7 w-32 rounded bg-surface-subtle" />
            <div className="space-y-2 pt-2">
              <div className="h-4 w-28 rounded bg-surface-subtle" />
              <div className="grid grid-cols-5 gap-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-10 rounded-lg bg-surface-subtle" />
                ))}
              </div>
            </div>
            <div className="h-12 w-full rounded-lg bg-surface-subtle" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <ErrorState message={error} onRetry={loadProduct} />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <EmptyState
          title="Product not found"
          description="This footwear item may have been archived or is unavailable."
          action={
            <Link
              to="/shop"
              className="rounded-lg bg-brand-orange px-5 py-2.5 text-xs font-bold uppercase text-ink"
            >
              Browse Footwear
            </Link>
          }
        />
      </div>
    );
  }

  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) || variantsForColor[0] || null;
  const avail = selectedVariant ? availability[selectedVariant.id] : null;
  const inStock = avail ? avail.in_stock : true;
  const maxQty = avail ? Math.max(0, avail.max_orderable_qty) : 10;

  const { mrp, sellingPrice, discountPercent } = getEffectiveVariantPrices(
    product,
    selectedVariant
  );

  const mainImage = images[activeImageIdx] || images[0];
  const mainImageUrl = getCatalogMediaUrl(mainImage?.storage_path);
  const wishlisted = isWishlisted(product.id);

  function handleAddToCart() {
    if (!selectedVariant || !inStock) return;
    addItem({
      product,
      variant: selectedVariant,
      quantity,
      maxQty,
      imageUrl: mainImageUrl,
    });
  }

  const productCats = (product.product_categories || [])
    .map((pc) => pc.categories)
    .filter(Boolean);
  const audienceCat = productCats.find(
    (c) => c.kind === 'audience' && AUDIENCE_META[c.slug]
  );
  const typeCat = productCats.find((c) => c.kind === 'footwear_type');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
        <Link to="/" className="hover:text-ink">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        {audienceCat ? (
          <Link to={buildCategoryBrowseUrl({ audience: audienceCat.slug })} className="hover:text-ink">
            {AUDIENCE_META[audienceCat.slug]?.label || audienceCat.name}
          </Link>
        ) : (
          <Link to="/shop" className="hover:text-ink">Shop</Link>
        )}
        {typeCat && (
          <>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <Link
              to={buildCategoryBrowseUrl({
                audience: audienceCat?.slug,
                type: typeCat.slug,
              })}
              className="hover:text-ink"
            >
              {typeCat.name}
            </Link>
          </>
        )}
        {product.brands && (
          <>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <Link to={`/brands/${product.brands.slug}`} className="hover:text-ink">
              {product.brands.name}
            </Link>
          </>
        )}
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="font-semibold text-ink">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Image gallery */}
        <div className="lg:col-span-7 space-y-3">
          <div className="relative aspect-square rounded-xl border border-surface-border bg-surface-subtle overflow-hidden">
            {mainImageUrl ? (
              <>
                <img
                  src={mainImageUrl}
                  alt={mainImage?.alt_text || product.name}
                  decoding="async"
                  className="h-full w-full object-contain p-6"
                />
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Enlarge product image"
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink shadow-sm hover:bg-surface"
                >
                  <ZoomIn className="h-4 w-4" />
                  Zoom
                </button>
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-ink-muted">
                No product image available
              </div>
            )}
          </div>

          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-2.5">
              {images.map((img, idx) => {
                const thumbUrl = getCatalogMediaUrl(img.storage_path);
                return (
                  <button
                    key={img.id || idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`aspect-square rounded-lg border bg-surface-subtle overflow-hidden p-1.5 ${
                      idx === activeImageIdx
                        ? 'border-brand-orange ring-2 ring-brand-orange/30'
                        : 'border-surface-border hover:border-ink'
                    }`}
                  >
                    <img
                      src={thumbUrl}
                      alt={img.alt_text || `${product.name} view ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Product configuration & purchase controls */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <Link
              to={`/brands/${product.brands?.slug || ''}`}
              className="text-xs font-bold uppercase tracking-widest text-brand-orange-text hover:underline"
            >
              {product.brands?.name}
            </Link>
            <h1 className="mt-1 font-display text-3xl font-extrabold uppercase tracking-tight text-ink sm:text-4xl">
              {product.name}
            </h1>
            {product.short_description && (
              <p className="mt-2 text-sm text-ink-muted">{product.short_description}</p>
            )}
          </div>

          <div className="rounded-lg border border-surface-border bg-surface-subtle p-4">
            <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
              <span className="font-display text-3xl font-bold text-ink">
                {formatINR(sellingPrice)}
              </span>
              {discountPercent > 0 && (
                <>
                  <span className="text-sm text-ink-muted line-through">{formatINR(mrp)}</span>
                  <span className="rounded bg-brand-orange px-2 py-0.5 text-xs font-bold text-ink">
                    Save {discountPercent}%
                  </span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-ink-muted">
              {config.demo_tax_mode
                ? 'College Demo Tax Mode (0% tax applied — not a GST tax invoice).'
                : config.tax_configured
                ? 'GST calculated at checkout per verified tax rules.'
                : 'Final GST/tax calculation pending store configuration.'}
            </p>
          </div>

          {/* Color selection */}
          {colors.length > 0 && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ink mb-2">
                Color: <span className="font-semibold text-ink-muted">{selectedColor}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {colors.map((c) => {
                  const sample = activeVariants.find((v) => v.color === c);
                  const active = c === selectedColor;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        userSelectedVariantRef.current = true;
                        setSelectedColor(c);
                        const matching = activeVariants.filter((v) => v.color === c);
                        const next =
                          matching.find((v) => availability[v.id]?.in_stock) || matching[0];
                        if (next) {
                          setSelectedVariantId(next.id);
                          setQuantity(1);
                        }
                      }}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-ink bg-ink text-white'
                          : 'border-surface-border bg-surface text-ink hover:border-ink'
                      }`}
                    >
                      {sample?.color_hex && (
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: sample.color_hex }}
                        />
                      )}
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* UK Size selection */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-ink">
                Select UK Size
              </p>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-orange-text hover:underline"
              >
                <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
                Size Guide
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {variantsForColor.map((v) => {
                const vAvail = availability[v.id];
                const vInStock = vAvail ? vAvail.in_stock : true;
                const active = selectedVariant?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!vInStock}
                    onClick={() => {
                      userSelectedVariantRef.current = true;
                      setSelectedVariantId(v.id);
                      setQuantity(1);
                    }}
                    className={`rounded-lg border py-2.5 text-xs font-bold transition-colors ${
                      !vInStock
                        ? 'border-surface-border bg-surface-subtle text-ink-muted line-through opacity-50 cursor-not-allowed'
                        : active
                        ? 'border-brand-orange bg-brand-orange text-ink'
                        : 'border-surface-border bg-surface text-ink hover:border-ink'
                    }`}
                  >
                    {v.size}
                  </button>
                );
              })}
            </div>

            {selectedVariant && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                {inStock
                  ? avail?.stock_status === 'low_stock'
                    ? `Low stock (${maxQty} left) · SKU: ${selectedVariant.sku}`
                    : `In stock · SKU: ${selectedVariant.sku}`
                  : `Out of stock (${selectedVariant.size})`}
              </p>
            )}
          </div>

          {/* Quantity & Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="inline-flex items-center rounded-lg border border-surface-border bg-surface">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1 || !inStock}
                aria-label="Decrease quantity"
                className="p-3 text-ink hover:bg-surface-subtle disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="px-4 text-sm font-bold tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, maxQty), q + 1))}
                disabled={quantity >= Math.max(1, maxQty) || !inStock}
                aria-label="Increase quantity"
                className="p-3 text-ink hover:bg-surface-subtle disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!selectedVariant || !inStock}
              onClick={handleAddToCart}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-brand-orange px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-40 transition-colors"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>{inStock ? 'Add to Bag' : 'Out of Stock'}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleWishlist(product.id, product.name)}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              aria-pressed={wishlisted}
              className={`rounded-lg border p-3.5 transition-colors ${
                wishlisted
                  ? 'border-brand-orange bg-brand-orange-soft text-brand-orange-text'
                  : 'border-surface-border bg-surface text-ink hover:border-ink'
              }`}
            >
              <Heart className={`h-5 w-5 ${wishlisted ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Description & Materials */}
          <div className="space-y-4 border-t border-surface-border pt-5 text-sm">
            {product.description && (
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-ink mb-1.5">
                  Product Description
                </h2>
                <p className="text-xs leading-relaxed text-ink-body">{product.description}</p>
              </div>
            )}
            {product.materials_care && (
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-ink mb-1.5">
                  Materials &amp; Care
                </h2>
                <p className="text-xs leading-relaxed text-ink-body">{product.materials_care}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <ProductReviewsSection productId={product.id} productName={product.name} />

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-14 border-t border-surface-border pt-10">
          <h2 className="mb-5 font-display text-2xl font-bold uppercase text-ink sm:text-3xl">
            You May Also Like
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Image Zoom Lightbox */}
      <Modal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        size="xl"
        title={product.name}
        subtitle={mainImage?.alt_text || 'Product Studio View'}
      >
        {mainImageUrl && (
          <div className="bg-surface-subtle rounded-lg p-4">
            <img
              src={mainImageUrl}
              alt={mainImage?.alt_text || product.name}
              className="mx-auto max-h-[70vh] w-auto object-contain"
            />
          </div>
        )}
      </Modal>

      <SizeGuideModal open={sizeGuideOpen} onClose={() => setSizeGuideOpen(false)} />
    </div>
  );
}
