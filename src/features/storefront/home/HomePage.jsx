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
import { HeroFootwearShowcase } from './HeroFootwearShowcase';
import { useRevealOnScroll } from '../../../hooks/useRevealOnScroll';
import { getStoreTaxonomy } from '../catalog/catalogApi';
import { AUDIENCE_META, buildCategoryBrowseUrl } from '../catalog/footwearTaxonomy';

const PRODUCT_SELECT =
  'id, name, slug, mrp, selling_price, is_featured, is_trending, created_at, brands(id, name, slug), product_images(storage_path, alt_text, color, is_primary, sort_order), product_variants(id, size, color, color_hex, mrp_override, selling_price_override, is_active)';

const MEN_PROMO_CARDS = [
  {
    title: 'Sneakers & Running',
    eyebrow: 'Men · Performance & Street',
    description: 'Cushioned runners & everyday low-tops',
    to: buildCategoryBrowseUrl({ audience: 'men', type: 'men-sneakers' }),
    imageSrc: '/images/hero-campaign-runner.jpg',
    imageAlt: 'Performance running shoe campaign visual',
  },
  {
    title: 'Formal & Loafers',
    eyebrow: 'Men · Tailored Edit',
    description: 'Polished leather derbies & slip-on loafers',
    to: buildCategoryBrowseUrl({ audience: 'men', type: 'men-formal-shoes' }),
    imageSrc: '/images/hero-campaign-formal.jpg',
    imageAlt: 'Polished black leather formal derby campaign visual',
  },
  {
    title: 'Boots',
    eyebrow: 'Men · All-Terrain',
    description: 'Rugged nubuck & weather-ready ankle boots',
    to: buildCategoryBrowseUrl({ audience: 'men', type: 'men-boots' }),
    imageSrc: '/images/hero-campaign-trail.jpg',
    imageAlt: 'Technical trail boot campaign visual',
  },
  {
    title: 'Sandals & Slides',
    eyebrow: 'Men · Recovery & Casual',
    description: 'Ergonomic contoured slides & comfort straps',
    to: buildCategoryBrowseUrl({ audience: 'men', type: 'men-sandals' }),
    imageSrc: '/images/hero-campaign-sandals.jpg',
    imageAlt: 'Contoured dual-strap slide sandal campaign visual',
  },
];

const WOMEN_PROMO_CARDS = [
  {
    title: 'Heels',
    eyebrow: 'Women · Evening',
    description: 'Sculpted block heels & strappy poise',
    to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-heels' }),
    imageSrc: '/images/hero-campaign-heels.jpg',
    imageAlt: 'Black sculpted block heel sandal campaign visual',
  },
  {
    title: 'Flats',
    eyebrow: 'Women · Everyday',
    description: 'Pointed knit ballerinas & sleek slip-ons',
    to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-flats' }),
    codeLabel: 'FLATS',
  },
  {
    title: 'Sneakers',
    eyebrow: 'Women · Urban',
    description: 'Platform court & lightweight tempo runners',
    to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-sneakers' }),
    imageSrc: '/images/lifestyle-women.jpg',
    imageAlt: 'Woman wearing sculpted black and white sneakers on slate pavement',
  },
  {
    title: 'Boots',
    eyebrow: 'Women · All-Terrain',
    description: 'Structured ankle silhouettes & winter grip',
    to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-boots' }),
    imageSrc: '/images/hero-campaign-trail.jpg',
    imageAlt: 'Obsidian technical boot campaign visual',
  },
  {
    title: 'Sandals & Slides',
    eyebrow: 'Women · Comfort',
    description: 'Cushioned double-strap comfort pairs',
    to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-sandals' }),
    imageSrc: '/images/hero-campaign-sandals.jpg',
    imageAlt: 'Modern comfort sandal campaign visual',
  },
];

const KIDS_PROMO_CARDS = [
  {
    title: 'School Shoes',
    eyebrow: 'Kids · Daily Uniform',
    description: 'Scuff-resistant dual-velcro & classic lace pairs',
    to: buildCategoryBrowseUrl({ audience: 'kids', type: 'kids-school-shoes' }),
    codeLabel: 'SCHOOL',
  },
  {
    title: 'Kids Sneakers',
    eyebrow: 'Kids · Active Court',
    description: 'High-rebound court & velcro street styles',
    to: buildCategoryBrowseUrl({ audience: 'kids', type: 'kids-sneakers' }),
    imageSrc: '/images/lifestyle-kids.jpg',
    imageAlt: 'Child wearing black, white, and orange sneakers on sports court',
  },
  {
    title: 'Kids Sandals',
    eyebrow: 'Kids · Breathable',
    description: 'Secure outdoor straps & cushioned footbeds',
    to: buildCategoryBrowseUrl({ audience: 'kids', type: 'kids-sandals' }),
    imageSrc: '/images/hero-campaign-sandals.jpg',
    imageAlt: 'Dual-strap sandal campaign visual',
  },
  {
    title: 'Everyday Comfort',
    eyebrow: 'Kids · Play Ready',
    description: 'Easy slip-ons & light casual trainers',
    to: buildCategoryBrowseUrl({
      audience: 'kids',
      type: 'kids-sneakers',
      sub: 'kids-sneakers-casual',
    }),
    imageSrc: '/images/hero-campaign-court.jpg',
    imageAlt: 'High-top sneaker campaign visual',
  },
];

const SPORTS_PROMO_CARDS = [
  {
    title: 'Running Shoes',
    eyebrow: 'Track & Road',
    description: 'Responsive propulsion for daily miles & tempo runs',
    to: '/shop?collection=running',
    imageSrc: '/images/hero-campaign-runner.jpg',
    imageAlt: 'Running shoe campaign artwork',
  },
  {
    title: 'Training Shoes',
    eyebrow: 'Gym & Studio',
    description: 'Locked-in lateral stability for lifts & HIIT circuits',
    to: '/shop?collection=training',
    imageSrc: '/images/lifestyle-sports-training.jpg',
    imageAlt: 'Athlete pivoting in gym training shoes on dark turf',
  },
  {
    title: 'Court Sports',
    eyebrow: 'Basketball & Arena',
    description: 'High-cut ankle support & multi-directional herringbone grip',
    to: '/shop?collection=basketball',
    imageSrc: '/images/hero-campaign-court.jpg',
    imageAlt: 'Court high-top sneaker campaign artwork',
  },
];

function PromoCategoryCard({ item, darkSurface = false }) {
  return (
    <Link
      to={item.to}
      className={`group relative flex min-h-[190px] sm:min-h-[210px] flex-col justify-end overflow-hidden rounded-xl border transition-all duration-300 hover:-translate-y-1 ${
        darkSurface
          ? 'border-white/15 bg-[#0C0C0E] hover:border-brand-orange/60 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.75)]'
          : 'border-ink/15 bg-[#0C0C0E] hover:border-brand-orange/60 shadow-[0_14px_34px_-14px_rgba(12,12,14,0.38)]'
      }`}
    >
      {item.imageSrc ? (
        <>
          <img
            src={item.imageSrc}
            alt={item.imageAlt || item.title}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.06]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#060608] via-[#060608]/55 to-black/20"
          />
        </>
      ) : (
        <>
          <div
            aria-hidden="true"
            className="hero-grid-bg absolute inset-0 opacity-50"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(254,102,1,0.22),transparent_58%)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-4 top-3 font-display text-4xl font-extrabold uppercase tracking-tight text-white/10 transition-transform duration-300 group-hover:scale-105 group-hover:text-brand-orange/25"
          >
            {item.codeLabel || item.title}
          </span>
        </>
      )}

      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-brand-orange opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      />

      <div className="relative z-10 p-4 sm:p-5">
        <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-brand-orange">
          {item.eyebrow}
        </span>
        <h3 className="mt-1 font-display text-xl font-extrabold uppercase tracking-wide text-white sm:text-2xl">
          {item.title}
        </h3>
        <p className="mt-1 text-[11px] leading-snug text-white/75 line-clamp-2">
          {item.description}
        </p>
        <span className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-white group-hover:text-brand-orange transition-colors">
          Shop Now
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

function RevealSection({ children, className = '' }) {
  const [ref, isVisible] = useRevealOnScroll();
  return (
    <div ref={ref} className={`reveal-section ${isVisible ? 'is-revealed' : ''} ${className}`}>
      {children}
    </div>
  );
}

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
      const [bannerRes, taxonomy, featRes, trendRes, newRes, bestIdsRes] =
        await Promise.all([
          supabase.from('banners').select('*').eq('is_active', true).order('sort_order'),
          getStoreTaxonomy(),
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
        bannerRes.error ||
        featRes.error ||
        trendRes.error ||
        newRes.error;
      if (firstErr) throw firstErr;

      setBanners(bannerRes.data || []);
      setCategories(taxonomy.categories || []);
      setBrands((taxonomy.brands || []).slice(0, 12));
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

  const audienceById = new Map(
    categories.filter((c) => c.kind === 'audience').map((c) => [c.id, c])
  );
  const typeCategories = categories
    .filter(
      (c) =>
        c.kind === 'footwear_type' &&
        (!c.parent_id || audienceById.has(c.parent_id))
    )
    .slice(0, 6);

  return (
    <div className="bg-surface pb-4">
      {/* 1. Full-bleed cinematic obsidian footwear hero */}
      <HeroFootwearShowcase heroBanner={heroBanner} />

      {/* 2. Architectural store assurance strip */}
      <section className="border-b border-surface-border bg-surface">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-3 px-4 py-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div className="flex items-start gap-3 rounded-xl border border-surface-border/70 bg-surface-subtle/60 p-3.5 transition-colors hover:border-ink/20">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-orange-soft text-brand-orange-text">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-ink">Multi-Brand Selection</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">Curated Men, Women &amp; Kids footwear</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-surface-border/70 bg-surface-subtle/60 p-3.5 transition-colors hover:border-ink/20">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-orange-soft text-brand-orange-text">
              <Truck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-ink">India Delivery</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                {config.shipping_configured
                  ? 'Zone shipping rates active at checkout'
                  : 'Courier coverage & rates configurable'}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-surface-border/70 bg-surface-subtle/60 p-3.5 transition-colors hover:border-ink/20">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-orange-soft text-brand-orange-text">
              <Ruler className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-ink">UK Size Clarity</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">Live size &amp; color stock availability</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-surface-border/70 bg-surface-subtle/60 p-3.5 transition-colors hover:border-ink/20">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-orange-soft text-brand-orange-text">
              <Headphones className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-ink">Dedicated Support</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                <Link to="/contact" className="underline hover:text-ink">
                  Contact STRIDE STUDIO
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Men Footwear Lifestyle Campaign (Full-Width Dark Editorial) */}
      <RevealSection>
        <section id="campaign-men" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="group relative flex min-h-[400px] lg:min-h-[480px] items-end overflow-hidden rounded-2xl border border-ink/20 bg-ink text-white shadow-[0_28px_60px_-20px_rgba(12,12,14,0.55)]">
            <img
              src="/images/lifestyle-men.jpg"
              alt="Man wearing dark and white sneakers with orange accents striding up concrete stairs"
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#060608]/95 via-[#060608]/65 to-transparent"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#060608]/90 via-transparent to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-brand-orange via-brand-orange/60 to-transparent"
            />

            <div className="relative z-10 max-w-xl p-7 sm:p-10 lg:p-12">
              <span className="inline-block text-[11px] font-bold uppercase tracking-[0.22em] text-brand-orange">
                01 · Men Footwear Campaign
              </span>
              <h2 className="mt-2 font-display text-4xl font-extrabold uppercase leading-[0.92] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Built For Momentum
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/80 max-w-md">
                From cushioned marathon runners and clean street sneakers to handcrafted leather
                derbies and rugged ankle boots.
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {[
                  {
                    label: 'Sneakers',
                    to: buildCategoryBrowseUrl({ audience: 'men', type: 'men-sneakers' }),
                  },
                  {
                    label: 'Running',
                    to: buildCategoryBrowseUrl({ audience: 'men', type: 'running-shoes' }),
                  },
                  {
                    label: 'Boots',
                    to: buildCategoryBrowseUrl({ audience: 'men', type: 'men-boots' }),
                  },
                  {
                    label: 'Formal',
                    to: buildCategoryBrowseUrl({ audience: 'men', type: 'men-formal-shoes' }),
                  },
                ].map((chip) => (
                  <Link
                    key={chip.label}
                    to={chip.to}
                    className="rounded-md border border-white/20 bg-black/50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/85 backdrop-blur-sm hover:border-brand-orange hover:text-brand-orange transition-colors"
                  >
                    {chip.label}
                  </Link>
                ))}
              </div>

              <Link
                to="/men"
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-brand-orange px-6 py-3 text-xs font-bold uppercase tracking-widest text-ink shadow-[0_10px_28px_-6px_rgba(254,102,1,0.65)] hover:bg-brand-orange-hover transition-colors"
              >
                <span>Shop Men&apos;s Collection</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {MEN_PROMO_CARDS.map((card) => (
              <PromoCategoryCard key={card.title} item={card} />
            ))}
          </div>
        </section>
      </RevealSection>

      {/* 4. Women Footwear Lifestyle Campaign (Split Architectural Feature + 5-Category Strip) */}
      <RevealSection>
        <section id="campaign-women" className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
          <div className="group grid grid-cols-1 overflow-hidden rounded-2xl border border-surface-border bg-ink text-white shadow-[0_24px_56px_-18px_rgba(12,12,14,0.45)] lg:grid-cols-12">
            <div className="relative min-h-[380px] lg:col-span-6 lg:min-h-[500px] overflow-hidden">
              <img
                src="/images/lifestyle-women.jpg"
                alt="Woman in tailored dark trousers wearing sculpted black-and-white sneakers on slate pavement"
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover object-bottom transition-transform duration-700 ease-out group-hover:scale-[1.05]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#060608]/85 via-transparent to-black/20"
              />
              <span className="absolute left-5 top-5 rounded bg-brand-orange px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-ink">
                02 · Women&apos;s Edit
              </span>
            </div>

            <div className="relative flex flex-col justify-center bg-[#0C0C0E] p-7 sm:p-10 lg:col-span-6 lg:p-14">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-brand-orange/15 blur-3xl"
              />
              <div className="relative z-10">
                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-orange">
                  Women Footwear Campaign
                </p>
                <h2 className="mt-2 font-display text-4xl font-extrabold uppercase leading-[0.94] tracking-tight text-white sm:text-5xl">
                  Sculpted Balance &amp; Everyday Poise
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-white/75 max-w-md">
                  Elevated platform sneakers, road runners, block heels, and soft-knit ballerinas
                  designed for workdays, travel, and evening statements.
                </p>

                <div className="mt-6 flex flex-wrap gap-2">
                  {[
                    {
                      label: 'Heels',
                      to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-heels' }),
                    },
                    {
                      label: 'Flats',
                      to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-flats' }),
                    },
                    {
                      label: 'Sneakers',
                      to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-sneakers' }),
                    },
                    {
                      label: 'Boots',
                      to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-boots' }),
                    },
                    {
                      label: 'Sandals',
                      to: buildCategoryBrowseUrl({ audience: 'women', type: 'women-sandals' }),
                    },
                  ].map((chip) => (
                    <Link
                      key={chip.label}
                      to={chip.to}
                      className="rounded-md border border-white/20 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/85 hover:border-brand-orange hover:text-brand-orange transition-colors"
                    >
                      {chip.label}
                    </Link>
                  ))}
                </div>

                <Link
                  to="/women"
                  className="mt-7 inline-flex items-center gap-2 rounded-lg bg-brand-orange px-6 py-3 text-xs font-bold uppercase tracking-widest text-ink shadow-[0_10px_28px_-6px_rgba(254,102,1,0.65)] hover:bg-brand-orange-hover transition-colors"
                >
                  <span>Shop Women&apos;s Collection</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
            {WOMEN_PROMO_CARDS.map((card) => (
              <PromoCategoryCard key={card.title} item={card} />
            ))}
          </div>
        </section>
      </RevealSection>

      {/* 5. Kids Footwear Lifestyle Campaign (Full-Width Active Play Showcase + 4-Category Strip) */}
      <RevealSection>
        <section id="campaign-kids" className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
          <div className="group relative flex min-h-[380px] lg:min-h-[450px] items-end overflow-hidden rounded-2xl border border-ink/20 bg-ink text-white shadow-[0_24px_56px_-18px_rgba(12,12,14,0.5)]">
            <img
              src="/images/lifestyle-kids.jpg"
              alt="Child jumping on a dark sports court wearing black, white, and orange sneakers"
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#060608]/95 via-[#060608]/60 to-transparent"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#060608]/90 via-transparent to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-brand-orange via-brand-orange/60 to-transparent"
            />

            <div className="relative z-10 max-w-xl p-7 sm:p-10 lg:p-12">
              <span className="inline-block text-[11px] font-bold uppercase tracking-[0.22em] text-brand-orange">
                03 · Kids Footwear Campaign
              </span>
              <h2 className="mt-2 font-display text-4xl font-extrabold uppercase leading-[0.94] tracking-tight text-white sm:text-5xl">
                Built For Every Leap
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/80 max-w-md">
                Lightweight cushioning, easy velcro lock-downs, and durable school-to-playground
                traction made for active kids.
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {[
                  {
                    label: 'School Shoes',
                    to: buildCategoryBrowseUrl({ audience: 'kids', type: 'kids-school-shoes' }),
                  },
                  {
                    label: 'Kids Sneakers',
                    to: buildCategoryBrowseUrl({ audience: 'kids', type: 'kids-sneakers' }),
                  },
                  {
                    label: 'Sandals',
                    to: buildCategoryBrowseUrl({ audience: 'kids', type: 'kids-sandals' }),
                  },
                  {
                    label: 'Everyday',
                    to: buildCategoryBrowseUrl({
                      audience: 'kids',
                      type: 'kids-sneakers',
                      sub: 'kids-sneakers-casual',
                    }),
                  },
                ].map((chip) => (
                  <Link
                    key={chip.label}
                    to={chip.to}
                    className="rounded-md border border-white/20 bg-black/50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/85 backdrop-blur-sm hover:border-brand-orange hover:text-brand-orange transition-colors"
                  >
                    {chip.label}
                  </Link>
                ))}
              </div>

              <Link
                to="/kids"
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-brand-orange px-6 py-3 text-xs font-bold uppercase tracking-widest text-ink shadow-[0_10px_28px_-6px_rgba(254,102,1,0.65)] hover:bg-brand-orange-hover transition-colors"
              >
                <span>Shop Kids&apos; Collection</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {KIDS_PROMO_CARDS.map((card) => (
              <PromoCategoryCard key={card.title} item={card} />
            ))}
          </div>
        </section>
      </RevealSection>

      {/* 6. Sports & Performance Full-Bleed Action Campaign + 3-Discipline Strip */}
      <RevealSection>
        <section id="campaign-sports" className="mt-14 relative overflow-hidden bg-[#060608] text-white">
          <div className="group relative mx-auto flex min-h-[420px] lg:min-h-[490px] max-w-7xl items-center px-4 py-14 sm:px-6">
            <img
              src="/images/lifestyle-sports.jpg"
              alt="Sprinter launching across a dark wet track in black, white, and orange running shoes"
              loading="lazy"
              className="hero-feather-mask absolute inset-y-0 right-0 h-full w-full lg:w-[78%] object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060608] via-[#060608]/85 lg:via-[#060608]/55 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-orange/50 to-transparent"
            />

            <div className="relative z-10 max-w-xl border-l-2 border-brand-orange pl-5 sm:pl-7">
              <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-orange">
                04 · Sports &amp; Performance Lab
              </span>
              <h2 className="mt-2 font-display text-4xl font-extrabold uppercase leading-[0.92] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Track. Court. Studio.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/80 max-w-md">
                Engineered mesh uppers, responsive foam midsoles, and multi-directional grip built
                for marathon miles, court sprints, and daily training.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/shop?collection=running"
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-orange px-6 py-3 text-xs font-bold uppercase tracking-widest text-ink shadow-[0_12px_28px_-8px_rgba(254,102,1,0.65)] hover:bg-brand-orange-hover transition-colors"
                >
                  <span>Explore Performance</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/shop"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-black/50 px-5 py-3 text-xs font-bold uppercase tracking-widest text-white backdrop-blur-sm hover:border-brand-orange transition-colors"
                >
                  Browse Full Catalogue
                </Link>
              </div>
            </div>
          </div>

          <div className="relative z-10 mx-auto max-w-7xl px-4 pb-12 sm:px-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {SPORTS_PROMO_CARDS.map((card) => (
                <PromoCategoryCard key={card.title} item={card} darkSurface />
              ))}
            </div>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand-orange/50 to-transparent"
          />
        </section>
      </RevealSection>

      {/* Footwear Silhouette Quick Strip (Supabase Categories) */}
      {typeCategories.length > 0 && (
        <RevealSection>
          <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                  Filter By Silhouette
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
                  Footwear Categories
                </h2>
              </div>
              <Link
                to="/shop"
                className="text-xs font-bold uppercase tracking-wider text-brand-orange-text hover:underline shrink-0"
              >
                All Categories →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {typeCategories.map((cat) => {
                const parentAud = cat.parent_id ? audienceById.get(cat.parent_id) : null;
                const audienceLabel = parentAud
                  ? AUDIENCE_META[parentAud.slug]?.label || parentAud.name
                  : 'All Footwear';
                const targetUrl = buildCategoryBrowseUrl({
                  audience: parentAud?.slug,
                  type: cat.slug,
                });
                return (
                  <Link
                    key={cat.id}
                    to={targetUrl}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-surface-border bg-surface p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-ink hover:shadow-md"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-0.5 bg-brand-orange scale-x-0 origin-left transition-transform duration-200 group-hover:scale-x-100"
                    />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                      {audienceLabel}
                    </span>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-bold uppercase text-ink group-hover:text-brand-orange-text transition-colors">
                        {cat.name}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-ink-muted transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-brand-orange-text" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </RevealSection>
      )}

      {/* 7. Trending Footwear / Featured / Best Sellers (Actual Supabase Catalogue Data) */}
      {trending.length > 0 && (
        <RevealSection>
          <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                  High Demand
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl lg:text-4xl">
                  Trending Now
                </h2>
              </div>
              <Link
                to="/shop"
                className="text-xs font-bold uppercase tracking-wider text-brand-orange-text hover:underline shrink-0"
              >
                Explore All →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {trending.map((p) => (
                <ProductCard key={p.id} product={p} onQuickAdd={setQuickViewProduct} />
              ))}
            </div>
          </section>
        </RevealSection>
      )}

      {/* Strictly shown only when backed by real non-cancelled Supabase sales */}
      {bestSellers.length > 0 && (
        <RevealSection>
          <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                  Verified Customer Favorites
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl lg:text-4xl">
                  Best Sellers
                </h2>
              </div>
              <Link
                to="/shop"
                className="text-xs font-bold uppercase tracking-wider text-brand-orange-text hover:underline shrink-0"
              >
                Shop All →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {bestSellers.map((p) => (
                <ProductCard key={p.id} product={p} onQuickAdd={setQuickViewProduct} />
              ))}
            </div>
          </section>
        </RevealSection>
      )}

      {featured.length > 0 && (
        <RevealSection>
          <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                  Curated Picks
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl lg:text-4xl">
                  Featured Footwear
                </h2>
              </div>
              <Link
                to="/shop?sort=featured"
                className="text-xs font-bold uppercase tracking-wider text-brand-orange-text hover:underline shrink-0"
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
        </RevealSection>
      )}

      {/* 8. Popular Brands */}
      {brands.length > 0 && (
        <RevealSection>
          <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                  Authentic Labels
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl lg:text-4xl">
                  Popular Brands
                </h2>
              </div>
              <Link
                to="/brands"
                className="text-xs font-bold uppercase tracking-wider text-brand-orange-text hover:underline shrink-0"
              >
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
                    className="group flex flex-col items-center justify-center rounded-xl border border-surface-border bg-surface p-4 text-center shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-ink hover:shadow-md"
                  >
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt={b.name}
                        className="h-8 w-auto object-contain mb-1.5 transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <span className="font-display text-lg font-extrabold uppercase tracking-wider text-ink group-hover:text-brand-orange-text transition-colors">
                        {b.name}
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-ink-muted">{b.name}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        </RevealSection>
      )}

      {/* 9. Promotional Campaign Banners */}
      <RevealSection>
        <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="group relative flex min-h-[220px] flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#0C0C0E] p-7 text-white shadow-[0_20px_48px_-18px_rgba(12,12,14,0.5)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-brand-orange/25 blur-2xl transition-transform duration-500 group-hover:scale-110"
              />
              <div className="relative z-10">
                <span className="text-[11px] font-bold uppercase tracking-widest text-brand-orange">
                  Sports &amp; Performance
                </span>
                <h3 className="mt-1.5 font-display text-3xl font-bold uppercase tracking-wide">
                  {promoLeft?.title || 'Built for Track, Court & Training'}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-white/75 max-w-md">
                  {promoLeft?.subtitle ||
                    'Explore running, basketball, walking, and studio training footwear.'}
                </p>
              </div>
              <Link
                to={promoLeft?.cta_url || '/shop?collection=running'}
                className="relative z-10 mt-6 inline-flex items-center gap-2 self-start rounded-lg bg-brand-orange px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-ink shadow-[0_8px_22px_-6px_rgba(254,102,1,0.55)] hover:bg-brand-orange-hover transition-colors"
              >
                {promoLeft?.cta_label || 'Explore Sports'} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="group relative flex min-h-[220px] flex-col justify-between overflow-hidden rounded-2xl border border-surface-border bg-surface p-7 text-ink shadow-sm transition-shadow duration-300 hover:shadow-md">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -bottom-12 h-44 w-44 rounded-full bg-brand-orange/10 blur-2xl transition-transform duration-500 group-hover:scale-110"
              />
              <div className="relative z-10">
                <span className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                  Lifestyle &amp; Fashion
                </span>
                <h3 className="mt-1.5 font-display text-3xl font-bold uppercase tracking-wide">
                  {promoRight?.title || 'Everyday Sneakers, Loafers & Heels'}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted max-w-md">
                  {promoRight?.subtitle ||
                    'Clean silhouettes for college, office, travel, and weekend wear.'}
                </p>
              </div>
              <Link
                to={promoRight?.cta_url || '/shop?collection=lifestyle-sneakers'}
                className="relative z-10 mt-6 inline-flex items-center gap-2 self-start rounded-lg bg-ink px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-ink-secondary transition-colors"
              >
                {promoRight?.cta_label || 'Explore Lifestyle'} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </RevealSection>

      {/* New Arrivals */}
      {newArrivals.length > 0 && (
        <RevealSection>
          <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-brand-orange-text">
                  Fresh In Studio
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl lg:text-4xl">
                  New Arrivals
                </h2>
              </div>
              <Link
                to="/shop?sort=newest"
                className="text-xs font-bold uppercase tracking-wider text-brand-orange-text hover:underline shrink-0"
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
        </RevealSection>
      )}

      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
