# ARCHITECTURE.md — STRIDE STUDIO

**Last Updated:** 2026-12-05
**Status:** Phase 1 Admin Panel + Phase 2 Customer Storefront + Phase 3 Staff Panel & Management System

## 1. Technology Stack (Confirmed)
- **Frontend Framework:** React 19 (JavaScript / JSX — no TypeScript)
- **Build Tool:** Vite 6
- **Styling:** Tailwind CSS 3.4 + CSS design tokens (`src/styles/index.css`)
- **Backend / Database / Auth / Storage:** Supabase (PostgreSQL + RLS + RPCs + Supabase Auth + Storage `catalog-media` + Edge Functions)
- **Client SDK:** Single `@supabase/supabase-js` client in `src/lib/supabase/client.js` (publishable/anon key only; zero `service_role` key in frontend).

## 2. Route Separation
- **Public Storefront (`StorefrontLayout`):** `/`, `/shop`, `/men`, `/women`, `/kids`, `/brands`, `/brands/:slug`, `/collections/:slug`, `/product/:slug`, `/cart`, `/wishlist`, `/about`, `/contact`, `/faq`, `/privacy-policy`, `/terms`, `/shipping-policy`, `/return-policy`.
- **Customer Auth & Account (`CustomerLoginPage`, `ProtectedCustomerRoute`):** `/account/login`, `/account/register`, `/account/forgot-password`, `/account`, `/account/addresses`, `/account/orders`, `/account/orders/:orderNumber`, `/checkout`, plus shared `/reset-password`.
- **Admin Auth & Protected Routes (`ProtectedAdminRoute` + `AdminLayout`, strictly `role === 'admin' && is_active`):** `/admin/login` (and `/login`), `/admin`, `/admin/products`, `/admin/brands`, `/admin/categories`, `/admin/suppliers`, `/admin/inventory`, `/admin/tax`, `/admin/coupons`, `/admin/orders`, `/admin/customers`, `/admin/banners`, `/admin/shipping`, `/admin/notifications`, `/admin/activity-logs`, `/admin/settings`, `/admin/staff` (`StaffManagementPage`).
- **Staff Auth & Role-Restricted Routes (`StaffLoginPage` + `ProtectedStaffRoute` + `StaffLayout`):**
  - `/staff/login`: Internal portal sign-in & password recovery (`requireInternal: true`).
  - `/staff`: Role home redirect (`StaffHomeRedirect`: `manager -> /staff/manager`, `inventory_staff -> /staff/inventory`, `order_staff -> /staff/orders`, `admin -> /admin`).
  - **Manager (`manager` only):** `/staff/manager` (`ManagerDashboardPage`), `/staff/team` (`ManagerTeamDirectoryPage` read-only).
  - **Inventory Staff (`inventory_staff` only):** `/staff/inventory` (`InventoryDashboardPage`), `/staff/stock` (`InventoryWorkspacePage`).
  - **Order Staff (`order_staff` only):** `/staff/orders` (`OrderDashboardPage`), `/staff/fulfillment` (`OrderWorkspacePage`).
  - **Shared Staff Tasks (`manager`, `inventory_staff`, `order_staff`):** `/staff/tasks` (`StaffTasksPage`).

## 3. Role Permissions Architecture (Aligned with Phase 3A RLS & Triggers)
- **`admin`:** Full platform control including `/admin/staff` via `manage-staff-account` Edge Function, `store_settings`, GST tax rules, shipping zones/rates, `payments`, `invoices`, refunds, and `private-documents`. Last active Admin protected by `trg_profiles_protect_last_admin`.
- **`manager`:** Operational dashboard summaries, read-only internal staff directory (`/staff/team`), create/assign/cancel `staff_tasks`, catalog/suppliers/coupons/banners/reviews moderation, and order support. Blocked from creating/editing staff accounts, modifying `store_settings`/tax/shipping, mutating `payments`/`invoices`, and processing refunds (`guard_staff_order_update`, `guard_staff_return_request_update`).
- **`inventory_staff`:** View active/draft footwear & variants (`product_variants`, `products`, `brands`), view `inventory`, adjust stock strictly via `adjust_variant_stock()` RPC (direct `quantity` tampering blocked by triggers), view `stock_movements` (without customer/other-staff `profiles` joins), and update `{ status }` on assigned `staff_tasks`. Zero access to customer PII or orders.
- **`order_staff`:** View & pack/dispatch only orders authorized by `is_order_in_staff_scope(id)` (`orders`, `order_items`, `shipments`), fetch single-order recipient summary via `get_order_fulfillment_customer(p_order_id)`, and update `{ status }` on assigned `staff_tasks`. Zero access to `payments`, `invoices`, refunds (`'refunded'` locked), bulk `profiles`, `customer_addresses`, or `inventory`.

## 4. Privileged Staff Provisioning Flow (`manage-staff-account` Edge Function)
- Browser calls `supabase.functions.invoke('manage-staff-account', ...)` with the Admin's session JWT.
- Edge Function creates two separate clients: `callerClient` (anon key) to verify JWT + active Admin status in `public.profiles`, and `serviceClient` (`SUPABASE_SERVICE_ROLE_KEY`, no caller JWT header override so `auth.uid()` is `NULL`) to execute Auth Admin calls and `profiles` writes safely under `trg_profiles_prevent_escalation`.
- Status transitions (`set_staff_status`) coordinate Supabase Auth `ban_duration` (`'876000h'` / `'none'`) and `public.profiles.is_active` idempotently with rollback compensation on partial failure.
