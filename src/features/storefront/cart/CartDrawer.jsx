import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCart } from './CartContext';
import { formatINR } from '../../../utils/formatters';

export function CartDrawer() {
  const { items, totalCount, drawerOpen, setDrawerOpen, updateQuantity, removeItem } = useCart();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, setDrawerOpen]);

  if (!drawerOpen) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.sellingPrice || 0) * Number(item.quantity || 0),
    0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
      onClick={(e) => {
        if (e.target === e.currentTarget) setDrawerOpen(false);
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-surface-border px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-brand-orange-text" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold uppercase tracking-wide text-ink">
              Shopping Bag ({totalCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close shopping bag"
            className="rounded-md p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="mx-auto h-10 w-10 text-ink-muted" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-ink">Your shopping bag is empty</p>
              <p className="mt-1 text-xs text-ink-muted">
                Browse Men, Women, and Kids footwear to find your fit.
              </p>
              <Link
                to="/shop"
                onClick={() => setDrawerOpen(false)}
                className="mt-5 inline-block rounded-lg bg-brand-orange px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
              >
                Explore Footwear
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-surface-border">
              {items.map((item) => (
                <li key={item.variantId} className="flex gap-3.5 py-4">
                  <Link
                    to={`/product/${item.productSlug}`}
                    onClick={() => setDrawerOpen(false)}
                    className="h-20 w-20 shrink-0 rounded-md border border-surface-border bg-surface-subtle overflow-hidden"
                  >
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.productName}
                        className="h-full w-full object-contain p-1.5"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] text-ink-muted">
                        NO IMG
                      </div>
                    )}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase text-ink-muted">
                      {item.brandName}
                    </p>
                    <Link
                      to={`/product/${item.productSlug}`}
                      onClick={() => setDrawerOpen(false)}
                      className="block truncate text-sm font-semibold text-ink hover:text-brand-orange-text"
                    >
                      {item.productName}
                    </Link>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {item.size} · {item.color}
                    </p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-ink">
                      {formatINR(item.sellingPrice)}
                    </p>

                    <div className="mt-2 flex items-center justify-between">
                      <div className="inline-flex items-center rounded border border-surface-border">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                          aria-label="Decrease quantity"
                          className="p-1.5 text-ink hover:bg-surface-subtle disabled:opacity-40"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2.5 text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                          disabled={item.quantity >= (item.maxQty || 10)}
                          aria-label="Increase quantity"
                          className="p-1.5 text-ink hover:bg-surface-subtle disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.variantId)}
                        aria-label={`Remove ${item.productName}`}
                        className="p-1 text-ink-muted hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-surface-border bg-surface-subtle p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-ink-muted">Subtotal</span>
              <span className="font-bold tabular-nums text-ink">{formatINR(subtotal)}</span>
            </div>
            <p className="text-[11px] text-ink-muted">
              Coupons, shipping, and verified tax are calculated at cart / checkout.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Link
                to="/cart"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg border border-ink bg-surface px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wide text-ink hover:bg-surface-alt"
              >
                View Cart
              </Link>
              <Link
                to="/checkout"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg bg-brand-orange px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
              >
                Checkout
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
