import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Trash2 } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { getCatalogMediaUrl } from '../../../lib/supabase/storage';
import { useWishlist } from './WishlistContext';
import { QuickViewModal } from '../components/QuickViewModal';
import { EmptyState, LoadingState } from '../../../components/States';
import { formatINR } from '../../../utils/formatters';

export function WishlistPage() {
  const { wishlistIds, removeFromWishlist } = useWishlist();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadWishlist() {
      if (!supabase || wishlistIds.length === 0) {
        setProducts([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data } = await supabase
        .from('products')
        .select(
          'id, name, slug, mrp, selling_price, brands(id, name, slug), product_images(storage_path, alt_text, color, is_primary, sort_order), product_variants(id, sku, size, color, color_hex, mrp_override, selling_price_override, is_active)'
        )
        .eq('status', 'active')
        .in('id', wishlistIds);
      if (active) {
        setProducts(data || []);
        setLoading(false);
      }
    }
    loadWishlist();
    return () => {
      active = false;
    };
  }, [wishlistIds]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 border-b border-surface-border pb-4">
        <h1 className="font-display text-3xl font-extrabold uppercase text-ink sm:text-4xl">
          Saved Wishlist ({wishlistIds.length})
        </h1>
        <p className="mt-1 text-xs text-ink-muted">
          Saved locally on this browser. Select a size to move any pair to your shopping bag.
        </p>
      </div>

      {loading ? (
        <LoadingState message="Loading saved footwear..." />
      ) : products.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          description="Tap the heart icon on any footwear card to save favorites here."
          action={
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-orange px-5 py-2.5 text-xs font-bold uppercase text-ink"
            >
              <Heart className="h-4 w-4" /> Explore Footwear
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => {
            const imgs = (p.product_images || []).slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
            const imgUrl = getCatalogMediaUrl((imgs.find((i) => i.is_primary) || imgs[0])?.storage_path);
            return (
              <div
                key={p.id}
                className="flex flex-col rounded-lg border border-surface-border bg-surface overflow-hidden"
              >
                <Link to={`/product/${p.slug}`} className="aspect-square bg-surface-subtle block">
                  {imgUrl && (
                    <img src={imgUrl} alt={p.name} className="h-full w-full object-contain p-4" />
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-[11px] font-bold uppercase text-ink-muted">{p.brands?.name}</p>
                  <Link to={`/product/${p.slug}`} className="mt-1 font-semibold text-sm text-ink hover:text-brand-orange-text">
                    {p.name}
                  </Link>
                  <p className="mt-1.5 text-sm font-bold tabular-nums text-ink">
                    {formatINR(p.selling_price)}
                  </p>
                  <div className="mt-auto pt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQuickViewProduct(p)}
                      className="flex-1 rounded-lg bg-brand-orange px-3 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover"
                    >
                      Move to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromWishlist(p.id)}
                      aria-label={`Remove ${p.name} from wishlist`}
                      className="rounded-lg border border-surface-border p-2 text-ink-muted hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
