import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  Award,
  Bell,
  Boxes,
  FolderTree,
  Image,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Percent,
  ReceiptIndianRupee,
  Settings,
  ShoppingBag,
  Truck,
  UserCog,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase/client';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Catalog',
    items: [
      { to: '/admin/products', label: 'Products', icon: Package },
      { to: '/admin/brands', label: 'Brands', icon: Award },
      { to: '/admin/categories', label: 'Categories & Collections', icon: FolderTree },
    ],
  },
  {
    label: 'Inventory & Supply',
    items: [
      { to: '/admin/inventory', label: 'Inventory & Movements', icon: Warehouse },
      { to: '/admin/suppliers', label: 'Suppliers', icon: Boxes },
    ],
  },
  {
    label: 'Commerce Ops',
    items: [
      { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
      { to: '/admin/customers', label: 'Customers', icon: Users },
      { to: '/admin/coupons', label: 'Coupons', icon: Percent },
      { to: '/admin/banners', label: 'Banners & Content', icon: Image },
    ],
  },
  {
    label: 'Configuration',
    items: [
      { to: '/admin/staff', label: 'Staff Management', icon: UserCog },
      { to: '/admin/tax', label: 'Tax & Invoices', icon: ReceiptIndianRupee },
      { to: '/admin/shipping', label: 'Shipping Settings', icon: Truck },
      { to: '/admin/notifications', label: 'Notifications', icon: Bell },
      { to: '/admin/activity-logs', label: 'Activity Logs', icon: Activity },
      { to: '/admin/settings', label: 'Store Settings', icon: Settings },
    ],
  },
];

function SidebarNav({
  isCollapsed = false,
  unreadCount,
  profile,
  onToggleCollapse,
  onCloseMobile,
  onSignOut,
}) {
  return (
    <div className="flex h-full flex-col bg-ink text-white">
      <div className="flex h-16 items-center justify-between border-b border-ink-secondary px-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <img
            src="/logo.webp"
            alt="STRIDE STUDIO"
            className={isCollapsed ? 'h-9 w-9 object-contain' : 'h-11 w-auto object-contain'}
          />
          {!isCollapsed && <span className="sr-only">STRIDE STUDIO Admin</span>}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden lg:inline-flex rounded-md p-1.5 text-white/70 hover:bg-ink-secondary hover:text-white"
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded-md p-1.5 text-white/70 hover:bg-ink-secondary hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!isCollapsed && (
              <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-widest text-white/45">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      title={isCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-brand-orange text-ink font-semibold'
                            : 'text-white/80 hover:bg-ink-secondary hover:text-white'
                        } ${isCollapsed ? 'justify-center' : ''}`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                      {!isCollapsed && item.to === '/admin/notifications' && unreadCount > 0 && (
                        <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold tabular-nums">
                          {unreadCount}
                        </span>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-ink-secondary p-3">
        {!isCollapsed && (
          <div className="mb-2 px-2">
            <p className="truncate text-xs font-semibold text-white">
              {profile?.full_name || 'Store Administrator'}
            </p>
            <p className="truncate text-[11px] text-white/60">{profile?.email}</p>
          </div>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-white/80 hover:bg-ink-secondary hover:text-white ${
            isCollapsed ? 'justify-center' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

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
    async function loadUnread() {
      if (!supabase) return;
      const { count } = await supabase
        .from('admin_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('is_read', false);
      if (active && typeof count === 'number') setUnreadCount(count);
    }
    loadUnread();
    return () => {
      active = false;
    };
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex bg-surface-subtle text-ink-body overflow-x-hidden">
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarNav
            isCollapsed={collapsed}
            unreadCount={unreadCount}
            profile={profile}
            onToggleCollapse={() => setCollapsed((v) => !v)}
            onCloseMobile={() => setMobileOpen(false)}
            onSignOut={signOut}
          />
        </div>
      </aside>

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
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">
            <SidebarNav
              isCollapsed={false}
              unreadCount={unreadCount}
              profile={profile}
              onToggleCollapse={() => setCollapsed((v) => !v)}
              onCloseMobile={() => setMobileOpen(false)}
              onSignOut={signOut}
            />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-surface-border bg-surface px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md border border-surface-border p-2 text-ink hover:bg-surface-subtle lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-extrabold uppercase tracking-wider text-ink">
                STRIDE <span className="text-brand-orange-text">STUDIO</span>
              </span>
              <span className="hidden sm:inline-block rounded bg-surface-subtle px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted border border-surface-border">
                Admin Panel
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NavLink
              to="/"
              className="hidden sm:inline-flex items-center rounded-md border border-surface-border px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
            >
              View Storefront →
            </NavLink>
            <NavLink
              to="/admin/notifications"
              className="relative rounded-md border border-surface-border p-2 text-ink hover:bg-surface-subtle"
              aria-label={`Notifications (${unreadCount} unread)`}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-orange px-1 text-[10px] font-bold text-ink">
                  {unreadCount}
                </span>
              )}
            </NavLink>
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-ink">{profile?.full_name || 'Administrator'}</p>
              <p className="text-[11px] text-ink-muted">India · INR</p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
