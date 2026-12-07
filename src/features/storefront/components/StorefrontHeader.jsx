import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Heart, Home, Menu, Search, ShoppingBag, ShieldCheck, User, X } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { getCatalogMediaUrl } from '../../../lib/supabase/storage';
import { useDebounce } from '../../../hooks/useDebounce';
import { useAuth } from '../../auth/AuthContext';
import { useCart } from '../cart/CartContext';
import { useWishlist } from '../wishlist/WishlistContext';
import { useStoreConfig } from './StoreConfigContext';
import { formatINR } from '../../../utils/formatters';
import {
  AUDIENCE_META,
  FOOTWEAR_TAXONOMY,
  buildCategoryBrowseUrl,
} from '../catalog/footwearTaxonomy';

const PRIMARY_NAV = [
  { to: '/', label: 'Home', end: true },
  {
    to: '/men',
    label: 'Men',
    audienceKey: 'men',
    eyebrow: "Men's Footwear Taxonomy",
  },
  {
    to: '/women',
    label: 'Women',
    audienceKey: 'women',
    eyebrow: "Women's Footwear Taxonomy",
  },
  {
    to: '/kids',
    label: 'Kids',
    audienceKey: 'kids',
    eyebrow: "Kids' Footwear Taxonomy",
  },
  { to: '/shop?collection=running', label: 'Sports' },
  { to: '/shop?collection=lifestyle-sneakers', label: 'Lifestyle' },
  { to: '/brands', label: 'Brands' },
];

export function StorefrontHeader() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, isAdmin, profile } = useAuth();
  const { totalCount, setDrawerOpen } = useCart();
  const { wishlistCount } = useWishlist();
  const { config } = useStoreConfig();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpandedAudience, setMobileExpandedAudience] = useState('women');
  const [openDropdown, setOpenDropdown] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 250);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchRef = useRef(null);
  const navRef = useRef(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
      if (navRef.current && !navRef.current.contains(e.target)) {
        setOpenDropdown(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setOpenDropdown(null);
        setShowSuggestions(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  function handleNavEnter(label) {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpenDropdown(label);
  }

  function handleNavLeave() {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setOpenDropdown(null);
    }, 140);
  }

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
    <header className="sticky top-0 z-40 w-full bg-surface shadow-[0_2px_20px_-10px_rgba(12,12,14,0.14)]">
      {/* Slim dark announcement bar */}
      <div className="border-b border-white/10 bg-ink text-white text-[11px] font-medium tracking-wide">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-1.5 sm:px-6">
          <p className="truncate">
            {config.announcement_text ||
              'STRIDE STUDIO India · Multi-Brand Footwear Store · Prices in INR'}
          </p>
          <div className="hidden sm:flex items-center gap-4 shrink-0 text-white/80">
            <Link to="/shipping-policy" className="hover:text-white transition-colors">
              Shipping Info
            </Link>
            <Link to="/contact" className="hover:text-white transition-colors">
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
      <div className="border-b border-surface-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-2 text-ink hover:bg-surface-subtle transition-colors lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link
              to="/"
              aria-label="STRIDE STUDIO Home"
              onClick={() => setOpenDropdown(null)}
              className="group flex items-center shrink-0 rounded-lg bg-ink px-2.5 py-1 shadow-sm ring-1 ring-ink/10 transition-opacity hover:opacity-95"
            >
              <img
                src="/logo.webp"
                alt="STRIDE STUDIO"
                className="h-9 sm:h-11 w-auto object-contain"
              />
            </Link>
          </div>

          {/* Primary desktop nav with smooth hover/keyboard category dropdowns */}
          <nav
            ref={navRef}
            aria-label="Storefront categories"
            className="hidden lg:flex items-center gap-4 xl:gap-6"
          >
            {PRIMARY_NAV.map((item) => {
              const taxonomyGroups = item.audienceKey ? FOOTWEAR_TAXONOMY[item.audienceKey] : null;
              const isMenuOpen = openDropdown === item.label;

              if (!taxonomyGroups) {
                const hasQuery = item.to.includes('?');
                const exactQueryActive =
                  hasQuery && `${location.pathname}${location.search}` === item.to;
                return (
                  <NavLink
                    key={item.label}
                    to={item.to}
                    end={Boolean(item.end)}
                    onMouseEnter={() => setOpenDropdown(null)}
                    className={({ isActive }) => {
                      const active = hasQuery ? exactQueryActive : isActive;
                      return `nav-underline inline-flex items-center gap-1 py-1 text-xs font-bold uppercase tracking-wider transition-colors duration-200 ${
                        active
                          ? 'is-active-nav text-brand-orange-text'
                          : 'text-ink hover:text-brand-orange-text'
                      }`;
                    }}
                  >
                    {item.to === '/' && <Home className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </NavLink>
                );
              }

              return (
                <div
                  key={item.label}
                  className="relative"
                  onMouseEnter={() => handleNavEnter(item.label)}
                  onMouseLeave={handleNavLeave}
                >
                  <div className="flex items-center gap-0.5">
                    <NavLink
                      to={item.to}
                      onClick={() => setOpenDropdown(null)}
                      className={({ isActive }) =>
                        `nav-underline py-1 text-xs font-bold uppercase tracking-wider transition-colors duration-200 ${
                          isActive || isMenuOpen
                            ? 'text-brand-orange-text'
                            : 'text-ink hover:text-brand-orange-text'
                        }`
                      }
                    >
                      {item.label}
                    </NavLink>
                    <button
                      type="button"
                      aria-label={`Toggle ${item.label} categories menu`}
                      aria-expanded={isMenuOpen}
                      onClick={() => setOpenDropdown(isMenuOpen ? null : item.label)}
                      className="rounded p-0.5 text-ink-muted hover:text-brand-orange-text transition-colors"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          isMenuOpen ? 'rotate-180 text-brand-orange-text' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {isMenuOpen && (
                    <div className="dropdown-reveal absolute left-0 top-full z-50 mt-2.5 w-[580px] max-w-[90vw] overflow-hidden rounded-xl border border-surface-border bg-surface shadow-[0_24px_54px_-14px_rgba(12,12,14,0.28)]">
                      <div className="flex items-center justify-between border-b border-surface-border bg-ink px-4 py-3 text-white">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-widest text-brand-orange">
                            {item.eyebrow}
                          </p>
                          <p className="text-xs text-white/75">
                            {AUDIENCE_META[item.audienceKey]?.title}
                          </p>
                        </div>
                        <Link
                          to={item.to}
                          onClick={() => setOpenDropdown(null)}
                          className="rounded-md bg-brand-orange px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover transition-colors"
                        >
                          Shop All {item.label} →
                        </Link>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 max-h-[68vh] overflow-y-auto">
                        {taxonomyGroups.map((mainCat) => (
                          <div key={mainCat.slug} className="space-y-1.5">
                            <Link
                              to={buildCategoryBrowseUrl({
                                audience: item.audienceKey,
                                type: mainCat.slug,
                              })}
                              onClick={() => setOpenDropdown(null)}
                              className="block font-display text-sm font-bold uppercase tracking-wide text-ink hover:text-brand-orange-text transition-colors"
                            >
                              {mainCat.name}
                            </Link>
                            <ul className="space-y-0.5 border-l border-surface-border pl-2">
                              {mainCat.subcategories.map((sub) => (
                                <li key={sub.slug}>
                                  <Link
                                    to={buildCategoryBrowseUrl({
                                      audience: item.audienceKey,
                                      type: mainCat.slug,
                                      sub: sub.slug,
                                    })}
                                    onClick={() => setOpenDropdown(null)}
                                    className="block py-0.5 text-[11px] text-ink-muted hover:text-brand-orange-text transition-colors"
                                  >
                                    {sub.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Search & utility controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div ref={searchRef} className="relative hidden md:block w-48 xl:w-64">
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
                  className="w-full rounded-lg border border-surface-border bg-surface-subtle pl-9 pr-3 py-1.5 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-brand-orange focus:bg-surface focus:outline-none"
                />
              </form>

              {showSuggestions && suggestions.length > 0 && (
                <div className="dropdown-reveal absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-surface-border bg-surface shadow-[0_20px_45px_-12px_rgba(12,12,14,0.22)] overflow-hidden z-50">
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
                            className="flex items-center gap-3 px-3 py-2.5 hover:bg-surface-subtle transition-colors"
                          >
                            {imgUrl ? (
                              <img
                                src={imgUrl}
                                alt={item.name}
                                className="h-10 w-10 rounded-md bg-surface-subtle object-contain p-0.5 border border-surface-border/60"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded-md bg-surface-subtle" />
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
                    className="w-full bg-surface-subtle px-3 py-2 text-left text-xs font-semibold text-brand-orange-text hover:bg-surface-alt transition-colors"
                  >
                    View all results for &ldquo;{searchTerm}&rdquo; →
                  </button>
                </div>
              )}
            </div>

            <Link
              to={isAuthenticated ? '/account' : '/account/login'}
              aria-label={isAuthenticated ? `Account (${profile?.full_name || 'Customer'})` : 'Customer sign in'}
              className="inline-flex items-center gap-1.5 rounded-lg p-2 text-ink hover:bg-surface-subtle hover:text-brand-orange-text transition-colors duration-200"
            >
              <User className="h-5 w-5" />
              <span className="hidden xl:inline text-xs font-semibold">
                {isAuthenticated ? profile?.full_name?.split(' ')[0] || 'Account' : 'Sign In'}
              </span>
            </Link>

            <Link
              to="/wishlist"
              aria-label={`Wishlist (${wishlistCount} saved)`}
              className="relative rounded-lg p-2 text-ink hover:bg-surface-subtle hover:text-brand-orange-text transition-colors duration-200"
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
              className="relative rounded-lg p-2 text-ink hover:bg-surface-subtle hover:text-brand-orange-text transition-colors duration-200"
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
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                aria-label="STRIDE STUDIO Home"
                className="inline-flex items-center rounded-lg bg-ink px-2.5 py-1 shadow-sm"
              >
                <img
                  src="/logo.webp"
                  alt="STRIDE STUDIO"
                  className="h-9 w-auto object-contain"
                />
              </Link>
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
                to="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold uppercase text-ink hover:bg-surface-subtle hover:text-brand-orange-text"
              >
                <Home className="h-4 w-4 text-brand-orange-text" aria-hidden="true" />
                <span>Home</span>
              </Link>
              <Link
                to="/shop"
                onClick={() => setMobileOpen(false)}
                className="block rounded-lg px-3 py-2.5 text-sm font-bold uppercase text-ink hover:bg-surface-subtle"
              >
                Shop All Footwear
              </Link>
              {PRIMARY_NAV.filter((item) => item.to !== '/').map((item) => {
                const groups = item.audienceKey ? FOOTWEAR_TAXONOMY[item.audienceKey] : null;
                if (!groups) {
                  return (
                    <Link
                      key={item.label}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className="block rounded-lg px-3 py-2.5 text-sm font-bold uppercase text-ink hover:bg-surface-subtle"
                    >
                      {item.label}
                    </Link>
                  );
                }

                const expanded = mobileExpandedAudience === item.audienceKey;
                return (
                  <div key={item.label} className="rounded-lg border border-surface-border/70">
                    <div className="flex items-center justify-between px-3 py-2">
                      <Link
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        className="text-sm font-bold uppercase text-ink hover:text-brand-orange-text"
                      >
                        {item.label}
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          setMobileExpandedAudience(expanded ? null : item.audienceKey)
                        }
                        aria-label={`Toggle ${item.label} categories`}
                        aria-expanded={expanded}
                        className="rounded p-1 text-ink-muted hover:bg-surface-subtle"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform ${
                            expanded ? 'rotate-180 text-brand-orange-text' : ''
                          }`}
                        />
                      </button>
                    </div>
                    {expanded && (
                      <div className="border-t border-surface-border bg-surface-subtle/60 px-3 py-2 space-y-2">
                        {groups.map((mainCat) => (
                          <div key={mainCat.slug}>
                            <Link
                              to={buildCategoryBrowseUrl({
                                audience: item.audienceKey,
                                type: mainCat.slug,
                              })}
                              onClick={() => setMobileOpen(false)}
                              className="block text-xs font-bold uppercase text-ink hover:text-brand-orange-text"
                            >
                              {mainCat.name}
                            </Link>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {mainCat.subcategories.map((sub) => (
                                <Link
                                  key={sub.slug}
                                  to={buildCategoryBrowseUrl({
                                    audience: item.audienceKey,
                                    type: mainCat.slug,
                                    sub: sub.slug,
                                  })}
                                  onClick={() => setMobileOpen(false)}
                                  className="rounded border border-surface-border bg-surface px-2 py-0.5 text-[11px] text-ink-muted hover:border-brand-orange hover:text-brand-orange-text"
                                >
                                  {sub.name}
                                </Link>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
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
