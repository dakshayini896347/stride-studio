import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useToast } from '../../../hooks/useToast';

const WISHLIST_STORAGE_KEY = 'stride_studio_wishlist_v1';
const WishlistContext = createContext(null);

function readStoredWishlist() {
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function WishlistProvider({ children }) {
  const { showToast } = useToast();
  const [wishlistIds, setWishlistIds] = useState(readStoredWishlist);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // Ignore storage errors
    }
  }, [wishlistIds]);

  const isWishlisted = useCallback(
    (productId) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const toggleWishlist = useCallback(
    (productId, productName) => {
      if (!productId) return;
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        if (exists) {
          showToast(`${productName || 'Product'} removed from wishlist.`, 'info');
          return prev.filter((id) => id !== productId);
        }
        showToast(`${productName || 'Product'} saved to wishlist.`, 'success');
        return [productId, ...prev];
      });
    },
    [showToast]
  );

  const removeFromWishlist = useCallback((productId) => {
    setWishlistIds((prev) => prev.filter((id) => id !== productId));
  }, []);

  return (
    <WishlistContext.Provider
      value={{
        wishlistIds,
        wishlistCount: wishlistIds.length,
        isWishlisted,
        toggleWishlist,
        removeFromWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
}
