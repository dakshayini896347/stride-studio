import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ShoppingBag } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { getCatalogMediaUrl } from '../../../lib/supabase/storage';
import { Modal } from '../../../components/Modal';
import { useCart } from '../cart/CartContext';
import { getEffectiveVariantPrices } from '../utils/pricing';
import { formatINR } from '../../../utils/formatters';

export function QuickViewModal({ product, onClose }) {
  const { addItem } = useCart();
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [availability, setAvailability] = useState({});

  const activeVariants = useMemo(
    () => (product?.product_variants || []).filter((v) => v.is_active),
    [product]
  );

  const colors = useMemo(
    () => Array.from(new Set(activeVariants.map((v) => v.color))),
    [activeVariants]
  );

  useEffect(() => {
    if (!product) return;
    const firstColor = colors[0] || '';
    setSelectedColor(firstColor);
    const matching = activeVariants.filter((v) => v.color === firstColor);
    setSelectedVariantId(matching[0]?.id || activeVariants[0]?.id || '');

    if (supabase && activeVariants.length > 0) {
      supabase
        .rpc('get_public_variant_availability', {
          p_variant_ids: activeVariants.map((v) => v.id),
        })
        .then(({ data }) => {
          const map = {};
          (data || []).forEach((r) => {
            map[r.variant_id] = r;
          });
          setAvailability(map);
        });
    }
  }, [product, colors, activeVariants]);

  if (!product) return null;

  const variantsForColor = activeVariants.filter(
    (v) => !selectedColor || v.color === selectedColor
  );
  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) || variantsForColor[0] || null;
  const avail = selectedVariant ? availability[selectedVariant.id] : null;
  const inStock = avail ? avail.in_stock : true;
  const maxQty = avail ? avail.max_orderable_qty : 10;

  const { mrp, sellingPrice, discountPercent } = getEffectiveVariantPrices(
    product,
    selectedVariant
  );

  const imgs = (product.product_images || [])
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const colorImg =
    imgs.find((im) => im.color && im.color.toLowerCase() === selectedColor.toLowerCase()) ||
    imgs.find((im) => im.is_primary) ||
    imgs[0];
  const imageUrl = getCatalogMediaUrl(colorImg?.storage_path);

  function handleAdd() {
    if (!selectedVariant || !inStock) return;
    addItem({ product, variant: selectedVariant, quantity: 1, maxQty, imageUrl });
    onClose?.();
  }

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      size="lg"
      title={product.name}
      subtitle={product.brands?.name || 'STRIDE STUDIO'}
    >
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="aspect-square rounded-lg border border-surface-border bg-surface-subtle overflow-hidden">
          {imageUrl ? (
            <img src={imageUrl} alt={product.name} className="h-full w-full object-contain p-4" />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-ink-muted">
              No image
            </div>
          )}
        </div>

        <div className="flex flex-col space-y-4">
          <div className="flex items-baseline gap-2.5 tabular-nums">
            <span className="text-xl font-bold text-ink">{formatINR(sellingPrice)}</span>
            {discountPercent > 0 && (
              <>
                <span className="text-sm text-ink-muted line-through">{formatINR(mrp)}</span>
                <span className="text-xs font-bold text-brand-orange-text">
                  {discountPercent}% OFF
                </span>
              </>
            )}
          </div>

          {colors.length > 0 && (
            <div>
              <p className="text-xs font-bold uppercase text-ink-muted mb-1.5">
                Color: <span className="text-ink">{selectedColor}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {colors.map((c) => {
                  const firstMatch = activeVariants.find((v) => v.color === c);
                  const active = c === selectedColor;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setSelectedColor(c);
                        const next = activeVariants.find((v) => v.color === c);
                        if (next) setSelectedVariantId(next.id);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                        active ? 'border-ink bg-ink text-white' : 'border-surface-border text-ink hover:bg-surface-subtle'
                      }`}
                    >
                      {firstMatch?.color_hex && (
                        <span
                          className="h-3 w-3 rounded-full border border-white/40"
                          style={{ backgroundColor: firstMatch.color_hex }}
                        />
                      )}
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-bold uppercase text-ink-muted mb-1.5">Select UK Size</p>
            <div className="grid grid-cols-3 gap-2">
              {variantsForColor.map((v) => {
                const vAvail = availability[v.id];
                const vInStock = vAvail ? vAvail.in_stock : true;
                const isSelected = selectedVariant?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!vInStock}
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`rounded-md border px-2.5 py-2 text-xs font-bold transition-colors ${
                      !vInStock
                        ? 'border-surface-border bg-surface-subtle text-ink-muted line-through opacity-50 cursor-not-allowed'
                        : isSelected
                        ? 'border-brand-orange bg-brand-orange text-ink'
                        : 'border-surface-border bg-surface text-ink hover:border-ink'
                    }`}
                  >
                    {v.size}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedVariant && (
            <p className="text-xs text-ink-muted flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              {inStock
                ? avail?.stock_status === 'low_stock'
                  ? `Low stock (${maxQty} available) · SKU: ${selectedVariant.sku}`
                  : `In stock · SKU: ${selectedVariant.sku}`
                : 'Currently out of stock'}
            </p>
          )}

          <div className="mt-auto pt-2 space-y-2">
            <button
              type="button"
              disabled={!selectedVariant || !inStock}
              onClick={handleAdd}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-3 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-40"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>{inStock ? 'Add to Shopping Bag' : 'Out of Stock'}</span>
            </button>
            <Link
              to={`/product/${product.slug}`}
              onClick={onClose}
              className="block w-full rounded-lg border border-surface-border px-4 py-2 text-center text-xs font-semibold uppercase text-ink hover:bg-surface-subtle"
            >
              View Full Product Details →
            </Link>
          </div>
        </div>
      </div>
    </Modal>
  );
}
