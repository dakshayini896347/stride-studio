import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { StorefrontHeader } from './StorefrontHeader';
import { StorefrontFooter } from './StorefrontFooter';
import { CartDrawer } from '../cart/CartDrawer';

const DEFAULT_TITLE = 'STRIDE STUDIO — Admin Panel';
const STOREFRONT_TITLE = 'STRIDE STUDIO — Multi-Brand Footwear Store';

export function StorefrontLayout() {
  const location = useLocation();

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.title = STOREFRONT_TITLE;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-ink-body overflow-x-hidden">
      <StorefrontHeader />
      <main className="flex-1">
        <div key={location.pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      <StorefrontFooter />
      <CartDrawer />
    </div>
  );
}
