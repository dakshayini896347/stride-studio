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
    <article className="group flex flex-col rounded-lg border border-surface-border bg-surface overflow-hidden transition-shadow hover:shadow-md">
      <div className="relative aspect-square bg-surface-subtle overflow-hidden">
        <Link to={`/product/${product.slug}`} className="block h-full w-full">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={primaryImage?.alt_text || product.name}
              loading="lazy"
              className="h-full w-full object-contain p-4 transition-transform duration-200 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs font-semibold uppercase text-ink-muted">
              No Image
            </div>
          )}
        </Link>

        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
          {discountPct > 0 && (
            <span className="rounded bg-brand-orange px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink">
              Save {discountPct}%
            </span>
          )}
          {!discountPct && product.is_trending && (
            <span className="rounded bg-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              Trending
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id, product.name)}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={wishlisted}
          className={`absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full border bg-white/95 transition-colors ${
            wishlisted
              ? 'border-brand-orange text-brand-orange-text'
              : 'border-surface-border text-ink-muted hover:text-ink'
          }`}
        >
          <Heart className={`h-4 w-4 ${wishlisted ? 'fill-current' : ''}`} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          {product.brands?.name || 'STRIDE STUDIO'}
        </p>
        <Link
          to={`/product/${product.slug}`}
          className="mt-1 line-clamp-2 font-sans text-sm font-semibold text-ink hover:text-brand-orange-text transition-colors"
        >
          {product.name}
        </Link>

        <div className="mt-2 flex flex-wrap items-baseline gap-2 tabular-nums">
          <span className="text-sm font-bold text-ink">{formatINR(sellingPrice)}</span>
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

        <div className="mt-auto pt-3 flex items-center gap-2">
          <Link
            to={`/product/${product.slug}`}
            className="flex-1 rounded-md border border-ink px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-ink hover:bg-ink hover:text-white transition-colors"
          >
            Select Size
          </Link>
          {onQuickAdd && (
            <button
              type="button"
              onClick={() => onQuickAdd(product)}
              aria-label={`Quick view ${product.name}`}
              className="rounded-md bg-brand-orange p-2 text-ink hover:bg-brand-orange-hover transition-colors"
            >
              <ShoppingBag className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
