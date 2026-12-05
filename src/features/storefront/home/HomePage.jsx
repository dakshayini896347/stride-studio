import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Headphones, Ruler, ShieldCheck, Truck } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { getCatalogMediaUrl } from '../../../lib/supabase/storage';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { ErrorState, LoadingState } from '../../../components/States';
import { ProductCard } from '../components/ProductCard';
import { QuickViewModal } from '../components/QuickViewModal';
import { useStoreConfig } from '../components/StoreConfigContext';

const PRODUCT_SELECT =
  'id, name, slug, mrp, selling_price, is_featured, is_trending, created_at, brands(id, name, slug), product_images(storage_path, alt_text, color, is_primary, sort_order), product_variants(id, size, color, color_hex, mrp_override, selling_price_override, is_active)';

export function HomePage() {
  const { config } = useStoreConfig();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [banners, setBanners] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [trending, setTrending] = useState([]);
  const [newArrivals, setNewArrivals] = useState([]);
  const [bestSellers, setBestSellers] = useState([]);
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  const loadHome = useCallback(async () => {
    if (!supabase) {
      setError('Supabase client is not configured.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [
        bannerRes,
        catRes,
        brandRes,
        featRes,
        trendRes,
        newRes,
        bestIdsRes,
      ] = await Promise.all([
        supabase.from('banners').select('*').eq('is_active', true).order('sort_order'),
        supabase
          .from('categories')
          .select('id, name, slug, kind, image_path')
          .eq('is_active', true)
          .order('sort_order')
          .limit(12),
        supabase
          .from('brands')
          .select('id, name, slug, logo_path')
          .eq('is_active', true)
          .eq('is_archived', false)
          .order('name')
          .limit(12),
        supabase
          .from('products')
          .select(PRODUCT_SELECT)
          .eq('status', 'active')
          .eq('is_featured', true)
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('products')
          .select(PRODUCT_SELECT)
          .eq('status', 'active')
          .eq('is_trending', true)
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('products')
          .select(PRODUCT_SELECT)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(8),
        supabase.rpc('get_best_selling_product_ids', { p_limit: 5 }),
      ]);

      const firstErr =
        bannerRes.error || catRes.error || brandRes.error || featRes.error || trendRes.error || newRes.error;
      if (firstErr) throw firstErr;

      setBanners(bannerRes.data || []);
      setCategories(catRes.data || []);
      setBrands(brandRes.data || []);
      setFeatured(featRes.data || []);
      setTrending(trendRes.data || []);
      setNewArrivals(newRes.data || []);

      // Only show Best Sellers when genuine non-cancelled order sales exist
      const bestIds = (bestIdsRes.data || []).map((r) => r.product_id);
      if (bestIds.length > 0) {
        const { data: bestProds } = await supabase
          .from('products')
          .select(PRODUCT_SELECT)
          .eq('status', 'active')
          .in('id', bestIds);
        setBestSellers(bestProds || []);
      } else {
        setBestSellers([]);
      }
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load storefront catalog.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <LoadingState message="Loading STRIDE STUDIO storefront..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Storefront catalog unavailable"
          message={`${error} Make sure phase2_storefront_migration.sql has been executed in Supabase SQL Editor.`}
          onRetry={loadHome}
        />
      </div>
    );
  }

  const heroBanner = banners.find((b) => b.slot === 'hero');
  const promoLeft = banners.find((b) => b.slot === 'promo_left');
  const promoRight = banners.find((b) => b.slot === 'promo_right');

  const heroSpotlightProduct = featured[0] || newArrivals[0];
  const heroSpotlightImg = heroBanner?.image_path
    ? getCatalogMediaUrl(heroBanner.image_path)
    : getCatalogMediaUrl(
        (heroSpotlightProduct?.product_images?.find((i) => i.is_primary) ||
          heroSpotlightProduct?.product_images?.[0])?.storage_path
      );

  const audienceCats = categories.filter((c) => c.kind === 'audience');
  const typeCats = categories.filter((c) => c.kind === 'footwear_type').slice(0, 6);
  const tileCategories = [...audienceCats, ...typeCats].slice(0, 6);

  return (
    <div>
      {/* 1. Dark editorial footwear hero */}
      <section className="bg-ink text-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-block rounded bg-brand-orange px-2.5 py-1 text-[11px] font-bold uppercase tracking-widest text-ink">
              {heroBanner ? 'Featured Campaign' : 'Multi-Brand Footwear · India'}
            </span>
            <h1 className="font-display text-4xl font-extrabold uppercase leading-[0.98] tracking-tight text-white sm:text-5xl lg:text-6xl">
              {heroBanner?.title || 'Step Into Everyday Performance & Style'}
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
              {heroBanner?.subtitle ||
                'Discover Men, Women, and Kids footwear across running, court sports, casual, formal, and lifestyle collections at STRIDE STUDIO.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={heroBanner?.cta_url || '/shop'}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-orange px-6 py-3 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover transition-colors"
              >
                <span>{heroBanner?.cta_label || 'Shop All Footwear'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/shop?collection=running"
                className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-6 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10 transition-colors"
              >
                Sports &amp; Performance
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 flex justify-center">
            {heroSpotlightImg ? (
              <div className="relative w-full max-w-md rounded-2xl bg-ink-secondary/60 border border-white/10 p-6">
                <img
                  src={heroSpotlightImg}
                  alt={heroBanner?.title || heroSpotlightProduct?.name || 'STRIDE STUDIO Featured Footwear'}
                  className="aspect-square w-full object-contain drop-shadow-2xl"
                />
                {!heroBanner && heroSpotlightProduct && (
                  <Link
                    to={`/product/${heroSpotlightProduct.slug}`}
                    className="mt-3 flex items-center justify-between text-xs text-white/80 hover:text-brand-orange"
                  >
                    <span className="truncate font-semibold">{heroSpotlightProduct.name}</span>
                    <span className="shrink-0 font-bold text-brand-orange">View →</span>
                  </Link>
                )}
              </div>
            ) : (
              <img
                src="/logo.webp"
                alt="STRIDE STUDIO"
                className="h-56 w-auto object-contain opacity-95"
              />
            )}
          </div>
        </div>
      </section>

      {/* 2. Service benefits strip */}
      <section className="border-b border-surface-border bg-surface-subtle">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-5 sm:px-6 lg:grid-cols-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-brand-orange-text mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold uppercase text-ink">Multi-Brand Selection</p>
              <p className="text-[11px] text-ink-muted">Curated Men, Women &amp; Kids footwear</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Truck className="h-5 w-5 shrink-0 text-brand-orange-text mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold uppercase text-ink">India Delivery</p>
              <p className="text-[11px] text-ink-muted">
                {config.shipping_configured
                  ? 'Zone shipping rates active at checkout'
                  : 'Courier coverage & rates configurable'}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Ruler className="h-5 w-5 shrink-0 text-brand-orange-text mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold uppercase text-ink">UK Size Clarity</p>
              <p className="text-[11px] text-ink-muted">Live size &amp; color stock availability</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Headphones className="h-5 w-5 shrink-0 text-brand-orange-text mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold uppercase text-ink">Dedicated Support</p>
              <p className="text-[11px] text-ink-muted">
                <Link to="/contact" className="underline hover:text-ink">
                  Contact STRIDE STUDIO
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Shop by category */}
      {tileCategories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
              Shop by Category
            </h2>
            <Link to="/shop" className="text-xs font-bold uppercase text-brand-orange-text hover:underline">
              View All →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {tileCategories.map((cat) => (
              <Link
                key={cat.id}
                to={
                  cat.kind === 'audience'
                    ? `/${cat.slug}`
                    : `/shop?type=${encodeURIComponent(cat.slug)}`
                }
                className="group flex flex-col justify-between rounded-lg border border-surface-border bg-surface-subtle p-4 hover:border-ink transition-colors"
              >
                <span className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                  {cat.kind === 'audience' ? 'Audience' : 'Footwear'}
                </span>
                <div className="mt-4 flex items-center justify-between">
                  <span className="font-display text-lg font-bold uppercase text-ink group-hover:text-brand-orange-text">
                    {cat.name}
                  </span>
                  <ArrowRight className="h-4 w-4 text-ink-muted group-hover:text-brand-orange-text" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 4. Featured Products */}
      {featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="mb-5 flex items-end justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                Curated Picks
              </p>
              <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
                Featured Footwear
              </h2>
            </div>
            <Link
              to="/shop?sort=featured"
              className="text-xs font-bold uppercase text-brand-orange-text hover:underline"
            >
              View All →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} onQuickAdd={setQuickViewProduct} />
            ))}
          </div>
        </section>
      )}

      {/* 5. Two side-by-side promotional banners */}
      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-xl bg-ink p-7 text-white min-h-[210px]">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-brand-orange">
                Sports &amp; Performance
              </span>
              <h3 className="mt-1 font-display text-3xl font-bold uppercase">
                {promoLeft?.title || 'Built for Track, Court & Training'}
              </h3>
              <p className="mt-1.5 text-xs text-white/75 max-w-md">
                {promoLeft?.subtitle ||
                  'Explore running, basketball, walking, and studio training footwear.'}
              </p>
            </div>
            <Link
              to={promoLeft?.cta_url || '/shop?collection=running'}
              className="mt-5 inline-flex items-center gap-2 self-start rounded-lg bg-brand-orange px-4 py-2.5 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover"
            >
              {promoLeft?.cta_label || 'Explore Sports'} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-surface-border bg-surface-subtle p-7 text-ink min-h-[210px]">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                Lifestyle &amp; Fashion
              </span>
              <h3 className="mt-1 font-display text-3xl font-bold uppercase">
                {promoRight?.title || 'Everyday Sneakers, Loafers & Heels'}
              </h3>
              <p className="mt-1.5 text-xs text-ink-muted max-w-md">
                {promoRight?.subtitle ||
                  'Clean silhouettes for college, office, travel, and weekend wear.'}
              </p>
            </div>
            <Link
              to={promoRight?.cta_url || '/shop?collection=lifestyle-sneakers'}
              className="mt-5 inline-flex items-center gap-2 self-start rounded-lg bg-ink px-4 py-2.5 text-xs font-bold uppercase text-white hover:bg-ink-secondary"
            >
              {promoRight?.cta_label || 'Explore Lifestyle'} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 6. Trending Footwear */}
      {trending.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
              Trending Now
            </h2>
            <Link to="/shop" className="text-xs font-bold uppercase text-brand-orange-text hover:underline">
              Explore All →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {trending.map((p) => (
              <ProductCard key={p.id} product={p} onQuickAdd={setQuickViewProduct} />
            ))}
          </div>
        </section>
      )}

      {/* 7. Best Sellers — strictly shown only when backed by real sales data */}
      {bestSellers.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="mb-5 flex items-end justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                Verified Customer Favorites
              </p>
              <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
                Best Sellers
              </h2>
            </div>
            <Link to="/shop" className="text-xs font-bold uppercase text-brand-orange-text hover:underline">
              Shop All →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {bestSellers.map((p) => (
              <ProductCard key={p.id} product={p} onQuickAdd={setQuickViewProduct} />
            ))}
          </div>
        </section>
      )}

      {/* 8. Popular Brands Strip */}
      {brands.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
              Shop by Brand
            </h2>
            <Link to="/brands" className="text-xs font-bold uppercase text-brand-orange-text hover:underline">
              All Brands →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {brands.map((b) => {
              const logoUrl = getCatalogMediaUrl(b.logo_path);
              return (
                <Link
                  key={b.id}
                  to={`/brands/${b.slug}`}
                  className="flex flex-col items-center justify-center rounded-lg border border-surface-border bg-surface p-4 text-center hover:border-ink transition-colors"
                >
                  {logoUrl ? (
                    <img src={logoUrl} alt={b.name} className="h-8 w-auto object-contain mb-1.5" />
                  ) : (
                    <span className="font-display text-lg font-extrabold uppercase tracking-wider text-ink">
                      {b.name}
                    </span>
                  )}
                  <span className="text-[11px] font-medium text-ink-muted">{b.name}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 9. New Arrivals */}
      {newArrivals.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
              New Arrivals
            </h2>
            <Link
              to="/shop?sort=newest"
              className="text-xs font-bold uppercase text-brand-orange-text hover:underline"
            >
              View All →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {newArrivals.map((p) => (
              <ProductCard key={p.id} product={p} onQuickAdd={setQuickViewProduct} />
            ))}
          </div>
        </section>
      )}

      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
