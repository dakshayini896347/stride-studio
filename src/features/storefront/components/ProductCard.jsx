import { Heart, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCatalogMediaUrl } from '../../../lib/supabase/storage';
import { computeDiscountPercent, formatINR } from '../../../utils/formatters';
import { useWishlist } from '../wishlist/WishlistContext';

export function ProductCard({ product, onQuickAdd }) {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const wishlisted = isWishlisted(product.id);

  const images = (product.product_images || [])
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const primaryImage = images.find((i) => i.is_primary) || images[0];
  const imageUrl = getCatalogMediaUrl(primaryImage?.storage_path);

  const mrp = Number(product.mrp || 0);
  const sellingPrice = Number(product.selling_price || 0);
  const discountPct = computeDiscountPercent(mrp, sellingPrice);

  const activeVariants = (product.product_variants || []).filter((v) => v.is_active);
  const uniqueSizes = Array.from(new Set(activeVariants.map((v) => v.size))).slice(0, 5);

  return (
    <article className="group flex flex-col rounded-xl border border-surface-border bg-surface overflow-hidden transition-all duration-300 ease-out hover:-translate-y-1 hover:border-ink/30 hover:shadow-[0_18px_38px_-14px_rgba(12,12,14,0.18)]">
      <div className="relative aspect-square bg-[radial-gradient(circle_at_50%_40%,#FFFFFF_0%,#F6F6F8_72%,#ECECEE_100%)] overflow-hidden border-b border-surface-border/60">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-1/2 h-3.5 w-2/3 -translate-x-1/2 rounded-full bg-black/15 blur-md transition-all duration-300 group-hover:w-3/4 group-hover:bg-black/22"
        />
        <Link to={`/product/${product.slug}`} className="relative z-10 block h-full w-full">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={primaryImage?.alt_text || product.name}
              loading="lazy"
              className="h-full w-full object-contain p-5 transition-transform duration-300 ease-out group-hover:scale-[1.06] group-hover:-translate-y-1 drop-shadow-[0_10px_14px_rgba(12,12,14,0.12)]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs font-semibold uppercase text-ink-muted">
              No Image
            </div>
          )}
        </Link>

        <div className="absolute top-2.5 left-2.5 z-20 flex flex-col gap-1">
          {discountPct > 0 && (
            <span className="rounded bg-brand-orange px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink shadow-sm">
              Save {discountPct}%
            </span>
          )}
          {!discountPct && product.is_trending && (
            <span className="rounded bg-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
              Trending
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id, product.name)}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={wishlisted}
          className={`absolute top-2.5 right-2.5 z-20 flex h-9 w-9 items-center justify-center rounded-full border bg-white/95 shadow-sm transition-all duration-200 hover:scale-105 ${
            wishlisted
              ? 'border-brand-orange text-brand-orange-text'
              : 'border-surface-border text-ink-muted hover:border-ink/40 hover:text-ink'
          }`}
        >
          <Heart className={`h-4 w-4 ${wishlisted ? 'fill-current' : ''}`} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
          {product.brands?.name || 'STRIDE STUDIO'}
        </p>
        <Link
          to={`/product/${product.slug}`}
          className="mt-1 line-clamp-2 font-sans text-sm font-semibold leading-snug text-ink hover:text-brand-orange-text transition-colors"
        >
          {product.name}
        </Link>

        <div className="mt-2.5 flex flex-wrap items-baseline gap-2 tabular-nums">
          <span className="text-base font-bold text-ink">{formatINR(sellingPrice)}</span>
          {discountPct > 0 && (
            <span className="text-xs text-ink-muted line-through">{formatINR(mrp)}</span>
          )}
        </div>

        {uniqueSizes.length > 0 && (
          <p className="mt-2 text-[11px] text-ink-muted truncate">
            Sizes: {uniqueSizes.join(' · ')}
            {activeVariants.length > uniqueSizes.length ? ' +' : ''}
          </p>
        )}

        <div className="mt-auto pt-3.5 flex items-center gap-2">
          <Link
            to={`/product/${product.slug}`}
            className="flex-1 rounded-lg border border-ink px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-ink hover:bg-ink hover:text-white transition-colors duration-200"
          >
            Select Size
          </Link>
          {onQuickAdd && (
            <button
              type="button"
              onClick={() => onQuickAdd(product)}
              aria-label={`Quick view ${product.name}`}
              className="rounded-lg bg-brand-orange p-2 text-ink shadow-sm hover:bg-brand-orange-hover hover:shadow transition-all duration-200"
            >
              <ShoppingBag className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
