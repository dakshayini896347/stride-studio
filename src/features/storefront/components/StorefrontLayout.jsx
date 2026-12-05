import { Outlet } from 'react-router-dom';
import { StorefrontHeader } from './StorefrontHeader';
import { StorefrontFooter } from './StorefrontFooter';
import { CartDrawer } from '../cart/CartDrawer';

export function StorefrontLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-surface text-ink-body overflow-x-hidden">
      <StorefrontHeader />
      <main className="flex-1">
        <Outlet />
      </main>
      <StorefrontFooter />
      <CartDrawer />
    </div>
  );
}
