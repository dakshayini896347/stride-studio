import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Heart, Menu, Search, ShoppingBag, ShieldCheck, User, X } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { getCatalogMediaUrl } from '../../../lib/supabase/storage';
import { useDebounce } from '../../../hooks/useDebounce';
import { useAuth } from '../../auth/AuthContext';
import { useCart } from '../cart/CartContext';
import { useWishlist } from '../wishlist/WishlistContext';
import { useStoreConfig } from './StoreConfigContext';
import { formatINR } from '../../../utils/formatters';

const PRIMARY_NAV = [
  { to: '/men', label: 'Men' },
  { to: '/women', label: 'Women' },
  { to: '/kids', label: 'Kids' },
  { to: '/shop?collection=running', label: 'Sports' },
  { to: '/shop?collection=lifestyle-sneakers', label: 'Lifestyle' },
  { to: '/brands', label: 'Brands' },
];

export function StorefrontHeader() {
  const navigate = useNavigate();
  const { isAuthenticated, isAdmin, profile } = useAuth();
  const { totalCount, setDrawerOpen } = useCart();
  const { wishlistCount } = useWishlist();
  const { config } = useStoreConfig();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 250);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  useEffect(() => {
    let active = true;
    async function loadSuggestions() {
      const q = debouncedSearch.trim();
      if (!q || q.length < 2 || !supabase) {
        setSuggestions([]);
        return;
      }
      const { data } = await supabase
        .from('products')
        .select('id, name, slug, selling_price, brands(name), product_images(storage_path, is_primary)')
        .eq('status', 'active')
        .ilike('name', `%${q}%`)
        .limit(5);
      if (active) setSuggestions(data || []);
    }
    loadSuggestions();
    return () => {
      active = false;
    };
  }, [debouncedSearch]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    const q = searchTerm.trim();
    setShowSuggestions(false);
    setMobileOpen(false);
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
  }

  return (
    <header className="sticky top-0 z-40 w-full bg-surface">
      {/* Slim dark announcement bar */}
      <div className="bg-ink text-white text-[11px] font-medium tracking-wide">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-1.5 sm:px-6">
          <p className="truncate">
            {config.announcement_text ||
              'STRIDE STUDIO India · Multi-Brand Footwear Store · Prices in INR'}
          </p>
          <div className="hidden sm:flex items-center gap-4 shrink-0 text-white/80">
            <Link to="/shipping-policy" className="hover:text-white">
              Shipping Info
            </Link>
            <Link to="/contact" className="hover:text-white">
              Support
            </Link>
            {isAdmin && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1 font-semibold text-brand-orange hover:underline"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Admin Panel
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Main white header */}
      <div className="border-b border-surface-border bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-2 text-ink hover:bg-surface-subtle lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/" className="flex items-center gap-2 shrink-0">
              <span className="font-display text-2xl font-extrabold uppercase tracking-wider text-ink">
                STRIDE <span className="text-brand-orange-text">STUDIO</span>
              </span>
            </Link>
          </div>

          {/* Primary desktop nav */}
          <nav aria-label="Storefront categories" className="hidden lg:flex items-center gap-5">
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                className={({ isActive }) =>
                  `text-xs font-bold uppercase tracking-wider transition-colors ${
                    isActive
                      ? 'text-brand-orange-text underline underline-offset-4'
                      : 'text-ink hover:text-brand-orange-text'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Search & utility controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div ref={searchRef} className="relative hidden md:block w-56 lg:w-64">
              <form onSubmit={handleSearchSubmit}>
                <label htmlFor="store-search" className="sr-only">
                  Search footwear, brands, or categories
                </label>
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="store-search"
                  type="search"
                  value={searchTerm}
                  onFocus={() => setShowSuggestions(true)}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setShowSuggestions(true);
                  }}
                  placeholder="Search footwear..."
                  className="w-full rounded-lg border border-surface-border bg-surface-subtle pl-9 pr-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand-orange focus:bg-surface focus:outline-none"
                />
              </form>

              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 rounded-lg border border-surface-border bg-surface shadow-xl overflow-hidden z-50">
                  <ul className="divide-y divide-surface-border">
                    {suggestions.map((item) => {
                      const img =
                        item.product_images?.find((i) => i.is_primary) || item.product_images?.[0];
                      const imgUrl = getCatalogMediaUrl(img?.storage_path);
                      return (
                        <li key={item.id}>
                          <Link
                            to={`/product/${item.slug}`}
                            onClick={() => setShowSuggestions(false)}
                            className="flex items-center gap-3 px-3 py-2 hover:bg-surface-subtle"
                          >
                            {imgUrl ? (
                              <img
                                src={imgUrl}
                                alt={item.name}
                                className="h-10 w-10 rounded bg-surface-subtle object-contain p-0.5"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded bg-surface-subtle" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-ink">{item.name}</p>
                              <p className="text-[11px] text-ink-muted">
                                {item.brands?.name} · {formatINR(item.selling_price)}
                              </p>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="w-full bg-surface-subtle px-3 py-2 text-left text-xs font-semibold text-brand-orange-text hover:bg-surface-alt"
                  >
                    View all results for &ldquo;{searchTerm}&rdquo; →
                  </button>
                </div>
              )}
            </div>

            <Link
              to={isAuthenticated ? '/account' : '/account/login'}
              aria-label={isAuthenticated ? `Account (${profile?.full_name || 'Customer'})` : 'Customer sign in'}
              className="inline-flex items-center gap-1.5 rounded-lg p-2 text-ink hover:bg-surface-subtle"
            >
              <User className="h-5 w-5" />
              <span className="hidden xl:inline text-xs font-semibold">
                {isAuthenticated ? profile?.full_name?.split(' ')[0] || 'Account' : 'Sign In'}
              </span>
            </Link>

            <Link
              to="/wishlist"
              aria-label={`Wishlist (${wishlistCount} saved)`}
              className="relative rounded-lg p-2 text-ink hover:bg-surface-subtle"
            >
              <Heart className="h-5 w-5" />
              {wishlistCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ink px-1 text-[10px] font-bold text-white tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={`Shopping bag (${totalCount} items)`}
              className="relative rounded-lg p-2 text-ink hover:bg-surface-subtle"
            >
              <ShoppingBag className="h-5 w-5" />
              {totalCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-orange px-1 text-[10px] font-bold text-ink tabular-nums">
                  {totalCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/60"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="flex h-full w-80 max-w-[85vw] flex-col bg-surface shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-surface-border px-4">
              <span className="font-display text-xl font-extrabold uppercase tracking-wider text-ink">
                STRIDE <span className="text-brand-orange-text">STUDIO</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-md p-2 text-ink-muted hover:bg-surface-subtle"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 border-b border-surface-border">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search footwear..."
                  className="w-full rounded-lg border border-surface-border bg-surface-subtle pl-9 pr-3 py-2 text-sm"
                />
              </form>
            </div>

            <nav aria-label="Mobile storefront navigation" className="flex-1 overflow-y-auto p-4 space-y-1">
              <Link
                to="/shop"
                onClick={() => setMobileOpen(false)}
                className="block rounded-lg px-3 py-2.5 text-sm font-bold uppercase text-ink hover:bg-surface-subtle"
              >
                Shop All Footwear
              </Link>
              {PRIMARY_NAV.map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-bold uppercase text-ink hover:bg-surface-subtle"
                >
                  {item.label}
                </Link>
              ))}
              <div className="my-3 border-t border-surface-border pt-3 space-y-1">
                <Link
                  to={isAuthenticated ? '/account' : '/account/login'}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-surface-subtle"
                >
                  {isAuthenticated ? 'My Account' : 'Customer Sign In / Register'}
                </Link>
                <Link
                  to="/wishlist"
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-surface-subtle"
                >
                  Wishlist ({wishlistCount})
                </Link>
                <Link
                  to="/cart"
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-surface-subtle"
                >
                  Shopping Cart ({totalCount})
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-lg px-3 py-2 text-sm font-bold text-brand-orange-text hover:bg-brand-orange-soft"
                  >
                    Open Admin Panel
                  </Link>
                )}
              </div>
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
