import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase/client';
import { getCatalogMediaUrl } from '../../../lib/supabase/storage';
import { getEffectiveVariantPrices } from '../utils/pricing';
import { useToast } from '../../../hooks/useToast';

const CART_STORAGE_KEY = 'stride_studio_cart_v1';
const CartContext = createContext(null);

function readStoredCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const { showToast } = useToast();
  const [items, setItems] = useState(readStoredCart);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [items]);

  const refreshCartFromDb = useCallback(async (currentItems) => {
    const list = currentItems ?? items;
    if (!supabase || list.length === 0) return list;

    setSyncing(true);
    try {
      const variantIds = list.map((i) => i.variantId).filter(Boolean);
      const [varRes, availRes] = await Promise.all([
        supabase
          .from('product_variants')
          .select(
            'id, sku, size, color, color_hex, mrp_override, selling_price_override, is_active, products(id, name, slug, mrp, selling_price, status, tax_class_id, brands(name), product_images(storage_path, is_primary, sort_order))'
          )
          .in('id', variantIds),
        supabase.rpc('get_public_variant_availability', { p_variant_ids: variantIds }),
      ]);

      if (varRes.error) return list;
      const byId = {};
      (varRes.data || []).forEach((v) => {
        byId[v.id] = v;
      });
      const availById = {};
      (availRes.data || []).forEach((a) => {
        availById[a.variant_id] = a;
      });

      const updated = list.map((item) => {
        const v = byId[item.variantId];
        const avail = availById[item.variantId];
        if (!v || !v.is_active || v.products?.status !== 'active') {
          return { ...item, unavailable: true, maxQty: 0 };
        }
        const { mrp, sellingPrice } = getEffectiveVariantPrices(v.products, v);
        const imgs = (v.products.product_images || []).slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
        const primaryImg = imgs.find((im) => im.is_primary) || imgs[0];
        const maxQty = avail ? Number(avail.max_orderable_qty || 0) : item.maxQty ?? 10;
        const inStock = avail ? Boolean(avail.in_stock) : true;
        return {
          ...item,
          productId: v.products.id,
          productName: v.products.name,
          productSlug: v.products.slug,
          brandName: v.products.brands?.name || item.brandName,
          taxClassId: v.products.tax_class_id || null,
          sku: v.sku,
          size: v.size,
          color: v.color,
          colorHex: v.color_hex,
          mrp,
          sellingPrice,
          imageUrl: getCatalogMediaUrl(primaryImg?.storage_path) || item.imageUrl,
          unavailable: !inStock,
          maxQty,
          quantity: inStock ? Math.min(Math.max(1, item.quantity), Math.max(1, maxQty)) : item.quantity,
        };
      });

      setItems(updated);
      return updated;
    } finally {
      setSyncing(false);
    }
  }, [items]);

  const addItem = useCallback(
    ({ product, variant, quantity = 1, maxQty = 10, imageUrl = null, openDrawer = true }) => {
      if (!product || !variant) return;
      const { mrp, sellingPrice } = getEffectiveVariantPrices(product, variant);
      const safeMax = Math.max(1, Number(maxQty || 10));

      setItems((prev) => {
        const existingIdx = prev.findIndex((i) => i.variantId === variant.id);
        if (existingIdx >= 0) {
          const copy = [...prev];
          const nextQty = Math.min(safeMax, copy[existingIdx].quantity + quantity);
          copy[existingIdx] = {
            ...copy[existingIdx],
            quantity: nextQty,
            mrp,
            sellingPrice,
            maxQty: safeMax,
            unavailable: false,
          };
          return copy;
        }

        return [
          ...prev,
          {
            variantId: variant.id,
            productId: product.id,
            productName: product.name,
            productSlug: product.slug,
            brandName: product.brands?.name || '',
            taxClassId: product.tax_class_id || null,
            sku: variant.sku,
            size: variant.size,
            color: variant.color,
            colorHex: variant.color_hex || null,
            mrp,
            sellingPrice,
            imageUrl,
            quantity: Math.min(safeMax, Math.max(1, quantity)),
            maxQty: safeMax,
            unavailable: false,
          },
        ];
      });

      showToast(`${product.name} (${variant.size}) added to bag.`, 'success');
      if (openDrawer) setDrawerOpen(true);
    },
    [showToast]
  );

  const removeItem = useCallback((variantId) => {
    setItems((prev) => prev.filter((i) => i.variantId !== variantId));
  }, []);

  const updateQuantity = useCallback((variantId, nextQty) => {
    setItems((prev) =>
      prev.map((i) => {
        if (i.variantId !== variantId) return i;
        const clamped = Math.max(1, Math.min(i.maxQty || 10, Number(nextQty) || 1));
        return { ...i, quantity: clamped };
      })
    );
  }, []);

  const replaceVariant = useCallback((oldVariantId, newVariantData) => {
    setItems((prev) => {
      const target = prev.find((i) => i.variantId === oldVariantId);
      if (!target) return prev;
      const withoutOld = prev.filter((i) => i.variantId !== oldVariantId);
      const existingNewIdx = withoutOld.findIndex((i) => i.variantId === newVariantData.variantId);
      if (existingNewIdx >= 0) {
        const copy = [...withoutOld];
        copy[existingNewIdx] = {
          ...copy[existingNewIdx],
          quantity: Math.min(
            newVariantData.maxQty || 10,
            copy[existingNewIdx].quantity + target.quantity
          ),
        };
        return copy;
      }
      return [
        ...withoutOld,
        {
          ...target,
          ...newVariantData,
          quantity: Math.min(newVariantData.maxQty || 10, target.quantity),
        },
      ];
    });
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalCount = items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);

  return (
    <CartContext.Provider
      value={{
        items,
        totalCount,
        drawerOpen,
        setDrawerOpen,
        syncing,
        addItem,
        removeItem,
        updateQuantity,
        replaceVariant,
        clearCart,
        refreshCartFromDb,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
