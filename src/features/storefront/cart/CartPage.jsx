import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Minus, Plus, RefreshCw, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from './CartContext';
import { useStoreConfig } from '../components/StoreConfigContext';
import { calculateCartTotals } from '../utils/pricing';
import { formatINR } from '../../../utils/formatters';
import { supabase } from '../../../lib/supabase/client';
import { useToast } from '../../../hooks/useToast';

export function CartPage() {
  const { items, syncing, updateQuantity, removeItem, replaceVariant, refreshCartFromDb } = useCart();
  const { config } = useStoreConfig();
  const { showToast } = useToast();

  const [variantsByProduct, setVariantsByProduct] = useState({});
  const [couponCode, setCouponCode] = useState('');
  const [couponResult, setCouponResult] = useState(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  useEffect(() => {
    refreshCartFromDb();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    async function loadVariantOptions() {
      if (!supabase || items.length === 0) return;
      const productIds = Array.from(new Set(items.map((i) => i.productId).filter(Boolean)));
      if (productIds.length === 0) return;
      const { data } = await supabase
        .from('product_variants')
        .select('id, product_id, sku, size, color, color_hex, mrp_override, selling_price_override, is_active')
        .in('product_id', productIds)
        .eq('is_active', true);

      const map = {};
      (data || []).forEach((v) => {
        if (!map[v.product_id]) map[v.product_id] = [];
        map[v.product_id].push(v);
      });
      setVariantsByProduct(map);
    }
    loadVariantOptions();
  }, [items]);

  async function handleApplyCoupon(e) {
    e.preventDefault();
    if (!supabase || !couponCode.trim()) return;
    setApplyingCoupon(true);
    try {
      const payload = items.map((i) => ({ variant_id: i.variantId, quantity: i.quantity }));
      const { data, error } = await supabase.rpc('validate_coupon_for_cart', {
        p_code: couponCode.trim(),
        p_items: payload,
      });
      if (error) throw error;
      setCouponResult(data);
      if (data?.valid) {
        showToast(data.message, 'success');
      } else {
        showToast(data?.message || 'Coupon is not eligible.', 'error');
      }
    } catch {
      showToast('Coupon validation failed.', 'error');
    } finally {
      setApplyingCoupon(false);
    }
  }

  async function handleVariantChange(item, newVariantId) {
    const options = variantsByProduct[item.productId] || [];
    const nextVar = options.find((v) => v.id === newVariantId);
    if (!nextVar || !supabase) return;

    const { data: availData } = await supabase.rpc('get_public_variant_availability', {
      p_variant_ids: [nextVar.id],
    });
    const avail = availData?.[0];
    if (avail && !avail.in_stock) {
      showToast(`${nextVar.size} (${nextVar.color}) is out of stock.`, 'error');
      return;
    }

    replaceVariant(item.variantId, {
      variantId: nextVar.id,
      sku: nextVar.sku,
      size: nextVar.size,
      color: nextVar.color,
      colorHex: nextVar.color_hex,
      maxQty: avail?.max_orderable_qty || 10,
      unavailable: false,
    });
    showToast(`Updated to ${nextVar.size} · ${nextVar.color}.`, 'success');
  }

  const totals = calculateCartTotals({
    items,
    couponDiscount: couponResult?.valid ? couponResult.discount_amount : 0,
    storeConfig: config,
  });

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
        <ShoppingBag className="mx-auto h-12 w-12 text-ink-muted" aria-hidden="true" />
        <h1 className="mt-4 font-display text-3xl font-extrabold uppercase text-ink">
          Your Shopping Cart is Empty
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          Add footwear from Men, Women, Kids, or Sports collections to get started.
        </p>
        <Link
          to="/shop"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-brand-orange px-6 py-3 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover"
        >
          Start Shopping <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  const hasUnavailable = items.some((i) => i.unavailable);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-4">
        <h1 className="font-display text-3xl font-extrabold uppercase text-ink sm:text-4xl">
          Shopping Cart
        </h1>
        <button
          type="button"
          onClick={() => refreshCartFromDb()}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          Verify Prices &amp; Stock
        </button>
      </div>

      {hasUnavailable && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            One or more items in your cart are currently out of stock or unavailable. Remove or switch their size before checkout.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ul className="divide-y divide-surface-border rounded-xl border border-surface-border bg-surface">
            {items.map((item) => {
              const variantOptions = variantsByProduct[item.productId] || [];
              return (
                <li key={item.variantId} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                  <Link
                    to={`/product/${item.productSlug}`}
                    className="h-24 w-24 shrink-0 rounded-lg border border-surface-border bg-surface-subtle overflow-hidden"
                  >
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.productName} className="h-full w-full object-contain p-2" />
                    ) : null}
                  </Link>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase text-ink-muted">{item.brandName}</p>
                    <Link
                      to={`/product/${item.productSlug}`}
                      className="block font-semibold text-ink hover:text-brand-orange-text"
                    >
                      {item.productName}
                    </Link>

                    {variantOptions.length > 1 ? (
                      <div className="flex items-center gap-2 pt-0.5">
                        <label htmlFor={`var-${item.variantId}`} className="text-xs text-ink-muted">
                          Variant:
                        </label>
                        <select
                          id={`var-${item.variantId}`}
                          value={item.variantId}
                          onChange={(e) => handleVariantChange(item, e.target.value)}
                          className="rounded border border-surface-border bg-surface px-2 py-1 text-xs"
                        >
                          {variantOptions.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.size} · {v.color}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-muted">
                        {item.size} · {item.color}
                      </p>
                    )}

                    {item.unavailable && (
                      <p className="text-xs font-semibold text-red-700">Out of stock / Unavailable</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <p className="text-sm font-bold tabular-nums text-ink">
                      {formatINR(Number(item.sellingPrice) * Number(item.quantity))}
                    </p>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center rounded border border-surface-border">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                          aria-label="Decrease quantity"
                          className="p-1.5 hover:bg-surface-subtle disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-bold tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                          disabled={item.quantity >= (item.maxQty || 10)}
                          aria-label="Increase quantity"
                          className="p-1.5 hover:bg-surface-subtle disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.variantId)}
                        aria-label={`Remove ${item.productName}`}
                        className="p-1.5 text-ink-muted hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <aside className="lg:col-span-4">
          <div className="rounded-xl border border-surface-border bg-surface-subtle p-5 space-y-4">
            <h2 className="font-display text-xl font-bold uppercase text-ink">Order Summary</h2>

            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Coupon code"
                aria-label="Coupon code"
                className="flex-1 rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs font-mono uppercase"
              />
              <button
                type="submit"
                disabled={applyingCoupon}
                className="rounded-lg bg-ink px-4 py-2 text-xs font-bold uppercase text-white hover:bg-ink-secondary disabled:opacity-50"
              >
                {applyingCoupon ? '...' : 'Apply'}
              </button>
            </form>
            {couponResult && (
              <p className={`text-xs font-medium ${couponResult.valid ? 'text-emerald-700' : 'text-red-700'}`}>
                {couponResult.message}
              </p>
            )}

            <dl className="space-y-2 border-t border-surface-border pt-4 text-xs">
              <div className="flex justify-between">
                <dt className="text-ink-muted">Total MRP</dt>
                <dd className="tabular-nums text-ink">{formatINR(totals.totalMrp)}</dd>
              </div>
              {totals.catalogSavings > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Catalogue Savings</dt>
                  <dd className="tabular-nums">−{formatINR(totals.catalogSavings)}</dd>
                </div>
              )}
              <div className="flex justify-between font-semibold">
                <dt className="text-ink">Subtotal</dt>
                <dd className="tabular-nums text-ink">{formatINR(totals.subtotal)}</dd>
              </div>
              {totals.couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <dt>Coupon ({couponResult?.code})</dt>
                  <dd className="tabular-nums">−{formatINR(totals.couponDiscount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-ink-muted">Shipping</dt>
                <dd className="tabular-nums text-ink">
                  {config.shipping_configured
                    ? totals.shippingAmount != null
                      ? totals.shippingAmount === 0
                        ? 'Free'
                        : formatINR(totals.shippingAmount)
                      : 'Calculated at checkout'
                    : 'Not configured yet'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-muted">{config.demo_tax_mode ? 'Tax (College Demo 0%)' : 'GST / Tax'}</dt>
                <dd className="text-ink">
                  {config.demo_tax_mode
                    ? '₹0.00 (College Demo — Not a GST Tax Invoice)'
                    : config.tax_configured
                    ? 'Verified at checkout'
                    : 'Pending configuration'}
                </dd>
              </div>
            </dl>

            <div className="flex justify-between border-t border-surface-border pt-3 text-base font-bold text-ink">
              <span>Estimated Total</span>
              <span className="tabular-nums">{formatINR(totals.estimatedTotal)}</span>
            </div>

            <Link
              to="/checkout"
              state={{ couponCode: couponResult?.valid ? couponResult.code : '' }}
              className={`flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-5 py-3 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover ${
                hasUnavailable ? 'pointer-events-none opacity-40' : ''
              }`}
            >
              Proceed to Checkout <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
