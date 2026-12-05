import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../hooks/useToast';
import { AuthProvider } from '../features/auth/AuthContext';
import { ProtectedAdminRoute } from '../features/auth/ProtectedAdminRoute';
import { LoginPage } from '../features/auth/LoginPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { AdminLayout } from '../layouts/AdminLayout';
import { StaffLayout } from '../layouts/StaffLayout';
import { StaffLoginPage } from '../features/staff/StaffLoginPage';
import {
  ProtectedStaffRoute,
  StaffHomeRedirect,
} from '../features/staff/ProtectedStaffRoute';
import { StoreConfigProvider } from '../features/storefront/components/StoreConfigContext';
import { CartProvider } from '../features/storefront/cart/CartContext';
import { WishlistProvider } from '../features/storefront/wishlist/WishlistContext';
import { StorefrontLayout } from '../features/storefront/components/StorefrontLayout';
import { ProtectedCustomerRoute } from '../features/storefront/account/ProtectedCustomerRoute';

// Lazy-loaded Storefront Pages
const HomePage = lazy(() =>
  import('../features/storefront/home/HomePage').then((m) => ({ default: m.HomePage }))
);
const CatalogPage = lazy(() =>
  import('../features/storefront/catalog/CatalogPage').then((m) => ({ default: m.CatalogPage }))
);
const BrandsDirectoryPage = lazy(() =>
  import('../features/storefront/catalog/BrandsDirectoryPage').then((m) => ({
    default: m.BrandsDirectoryPage,
  }))
);
const ProductDetailPage = lazy(() =>
  import('../features/storefront/products/ProductDetailPage').then((m) => ({
    default: m.ProductDetailPage,
  }))
);
const CartPage = lazy(() =>
  import('../features/storefront/cart/CartPage').then((m) => ({ default: m.CartPage }))
);
const WishlistPage = lazy(() =>
  import('../features/storefront/wishlist/WishlistPage').then((m) => ({ default: m.WishlistPage }))
);
const CustomerLoginPage = lazy(() =>
  import('../features/storefront/account/CustomerLoginPage').then((m) => ({
    default: m.CustomerLoginPage,
  }))
);
const CustomerRegisterPage = lazy(() =>
  import('../features/storefront/account/CustomerRegisterPage').then((m) => ({
    default: m.CustomerRegisterPage,
  }))
);
const AccountPage = lazy(() =>
  import('../features/storefront/account/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const AddressesPage = lazy(() =>
  import('../features/storefront/account/AddressesPage').then((m) => ({ default: m.AddressesPage }))
);
const CheckoutPage = lazy(() =>
  import('../features/storefront/checkout/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const CustomerOrdersPage = lazy(() =>
  import('../features/storefront/orders/CustomerOrdersPage').then((m) => ({
    default: m.CustomerOrdersPage,
  }))
);
const CustomerOrderDetailPage = lazy(() =>
  import('../features/storefront/orders/CustomerOrderDetailPage').then((m) => ({
    default: m.CustomerOrderDetailPage,
  }))
);
const InfoPage = lazy(() =>
  import('../features/storefront/pages/InfoPage').then((m) => ({ default: m.InfoPage }))
);

// Lazy-loaded Admin Pages
const DashboardPage = lazy(() =>
  import('../features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const ProductsPage = lazy(() =>
  import('../features/products/ProductsPage').then((m) => ({ default: m.ProductsPage }))
);
const BrandsPage = lazy(() =>
  import('../features/brands/BrandsPage').then((m) => ({ default: m.BrandsPage }))
);
const CategoriesPage = lazy(() =>
  import('../features/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const SuppliersPage = lazy(() =>
  import('../features/suppliers/SuppliersPage').then((m) => ({ default: m.SuppliersPage }))
);
const InventoryPage = lazy(() =>
  import('../features/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const TaxPage = lazy(() =>
  import('../features/tax/TaxPage').then((m) => ({ default: m.TaxPage }))
);
const CouponsPage = lazy(() =>
  import('../features/coupons/CouponsPage').then((m) => ({ default: m.CouponsPage }))
);
const OrdersPage = lazy(() =>
  import('../features/orders/OrdersPage').then((m) => ({ default: m.OrdersPage }))
);
const CustomersPage = lazy(() =>
  import('../features/customers/CustomersPage').then((m) => ({ default: m.CustomersPage }))
);
const BannersPage = lazy(() =>
  import('../features/content/BannersPage').then((m) => ({ default: m.BannersPage }))
);
const ShippingPage = lazy(() =>
  import('../features/shipping/ShippingPage').then((m) => ({ default: m.ShippingPage }))
);
const NotificationsPage = lazy(() =>
  import('../features/settings/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const ActivityLogsPage = lazy(() =>
  import('../features/settings/ActivityLogsPage').then((m) => ({ default: m.ActivityLogsPage }))
);
const SettingsPage = lazy(() =>
  import('../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const StaffManagementPage = lazy(() =>
  import('../features/staff/StaffManagementPage').then((m) => ({
    default: m.StaffManagementPage,
  }))
);
const ManagerDashboardPage = lazy(() =>
  import('../features/staff/dashboards/ManagerDashboardPage').then((m) => ({
    default: m.ManagerDashboardPage,
  }))
);
const InventoryDashboardPage = lazy(() =>
  import('../features/staff/dashboards/InventoryDashboardPage').then((m) => ({
    default: m.InventoryDashboardPage,
  }))
);
const OrderDashboardPage = lazy(() =>
  import('../features/staff/dashboards/OrderDashboardPage').then((m) => ({
    default: m.OrderDashboardPage,
  }))
);
const ManagerTeamDirectoryPage = lazy(() =>
  import('../features/staff/workspaces/ManagerTeamDirectoryPage').then((m) => ({
    default: m.ManagerTeamDirectoryPage,
  }))
);
const StaffTasksPage = lazy(() =>
  import('../features/staff/workspaces/StaffTasksPage').then((m) => ({
    default: m.StaffTasksPage,
  }))
);
const InventoryWorkspacePage = lazy(() =>
  import('../features/staff/workspaces/InventoryWorkspacePage').then((m) => ({
    default: m.InventoryWorkspacePage,
  }))
);
const OrderWorkspacePage = lazy(() =>
  import('../features/staff/workspaces/OrderWorkspacePage').then((m) => ({
    default: m.OrderWorkspacePage,
  }))
);

function PageLoadingFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center px-4">
      <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-widest text-neutral-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-brand-orange" />
        Loading STRIDE STUDIO...
      </div>
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <StoreConfigProvider>
          <CartProvider>
            <WishlistProvider>
              <BrowserRouter>
                <Suspense fallback={<PageLoadingFallback />}>
                  <Routes>
                    {/* Public Customer Storefront */}
                    <Route element={<StorefrontLayout />}>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/shop" element={<CatalogPage />} />
                      <Route path="/men" element={<CatalogPage key="men" fixedAudience="men" />} />
                      <Route
                        path="/women"
                        element={<CatalogPage key="women" fixedAudience="women" />}
                      />
                      <Route
                        path="/kids"
                        element={<CatalogPage key="kids" fixedAudience="kids" />}
                      />
                      <Route path="/brands" element={<BrandsDirectoryPage />} />
                      <Route path="/brands/:slug" element={<CatalogPage key="brand" />} />
                      <Route path="/collections/:slug" element={<CatalogPage key="collection" />} />
                      <Route path="/product/:slug" element={<ProductDetailPage />} />
                      <Route path="/cart" element={<CartPage />} />
                      <Route path="/wishlist" element={<WishlistPage />} />

                      <Route path="/about" element={<InfoPage key="about" pageKey="about" />} />
                      <Route
                        path="/contact"
                        element={<InfoPage key="contact" pageKey="contact" />}
                      />
                      <Route path="/faq" element={<InfoPage key="faq" pageKey="faq" />} />
                      <Route
                        path="/privacy-policy"
                        element={<InfoPage key="privacy" pageKey="privacy" />}
                      />
                      <Route path="/terms" element={<InfoPage key="terms" pageKey="terms" />} />
                      <Route
                        path="/shipping-policy"
                        element={<InfoPage key="shipping" pageKey="shipping" />}
                      />
                      <Route
                        path="/return-policy"
                        element={<InfoPage key="returns" pageKey="returns" />}
                      />

                      <Route
                        path="/account/login"
                        element={<CustomerLoginPage key="login" initialMode="login" />}
                      />
                      <Route
                        path="/account/forgot-password"
                        element={<CustomerLoginPage key="forgot" initialMode="forgot" />}
                      />
                      <Route path="/account/register" element={<CustomerRegisterPage />} />

                      {/* Protected Customer Routes */}
                      <Route element={<ProtectedCustomerRoute />}>
                        <Route path="/account" element={<AccountPage />} />
                        <Route path="/account/addresses" element={<AddressesPage />} />
                        <Route path="/account/orders" element={<CustomerOrdersPage />} />
                        <Route
                          path="/account/orders/:orderNumber"
                          element={<CustomerOrderDetailPage />}
                        />
                        <Route path="/checkout" element={<CheckoutPage />} />
                      </Route>
                    </Route>

                    {/* Auth & Password Recovery */}
                    <Route path="/reset-password" element={<ResetPasswordPage />} />
                    <Route path="/admin/login" element={<LoginPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/staff/login" element={<StaffLoginPage />} />

                    {/* Protected Staff Panel (Role-Restricted) */}
                    <Route path="/staff" element={<ProtectedStaffRoute />}>
                      <Route element={<StaffLayout />}>
                        <Route index element={<StaffHomeRedirect />} />
                        <Route element={<ProtectedStaffRoute allowedRoles={['manager']} />}>
                          <Route path="manager" element={<ManagerDashboardPage />} />
                          <Route path="team" element={<ManagerTeamDirectoryPage />} />
                        </Route>
                        <Route element={<ProtectedStaffRoute allowedRoles={['inventory_staff']} />}>
                          <Route path="inventory" element={<InventoryDashboardPage />} />
                          <Route path="stock" element={<InventoryWorkspacePage />} />
                        </Route>
                        <Route element={<ProtectedStaffRoute allowedRoles={['order_staff']} />}>
                          <Route path="orders" element={<OrderDashboardPage />} />
                          <Route path="fulfillment" element={<OrderWorkspacePage />} />
                        </Route>
                        <Route
                          element={
                            <ProtectedStaffRoute
                              allowedRoles={['manager', 'inventory_staff', 'order_staff']}
                            />
                          }
                        >
                          <Route path="tasks" element={<StaffTasksPage />} />
                        </Route>
                        <Route path="*" element={<StaffHomeRedirect />} />
                      </Route>
                    </Route>

                    {/* Protected Admin Panel */}
                    <Route element={<ProtectedAdminRoute />}>
                      <Route path="/admin" element={<AdminLayout />}>
                        <Route index element={<DashboardPage />} />
                        <Route path="products" element={<ProductsPage />} />
                        <Route path="brands" element={<BrandsPage />} />
                        <Route path="categories" element={<CategoriesPage />} />
                        <Route path="suppliers" element={<SuppliersPage />} />
                        <Route path="inventory" element={<InventoryPage />} />
                        <Route path="tax" element={<TaxPage />} />
                        <Route path="coupons" element={<CouponsPage />} />
                        <Route path="orders" element={<OrdersPage />} />
                        <Route path="customers" element={<CustomersPage />} />
                        <Route path="banners" element={<BannersPage />} />
                        <Route path="shipping" element={<ShippingPage />} />
                        <Route path="notifications" element={<NotificationsPage />} />
                        <Route path="activity-logs" element={<ActivityLogsPage />} />
                        <Route path="settings" element={<SettingsPage />} />
                        <Route path="staff" element={<StaffManagementPage />} />
                      </Route>
                    </Route>

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </WishlistProvider>
          </CartProvider>
        </StoreConfigProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
