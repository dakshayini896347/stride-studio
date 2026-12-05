# FILE_MAP.md — STRIDE STUDIO

**Last Updated:** 2026-12-05

| Path | Purpose / Role | Status |
| --- | --- | --- |
| `ref/PROJECT_OVERVIEW.md` | Business & functional requirements source of truth | Existing (Read-only) |
| `ref/DESIGN.md` | Visual design blueprint (adapted to STRIDE STUDIO) | Existing (Read-only) |
| `ref/Logo.webp`, `public/logo.webp` | STRIDE STUDIO brand logo assets | Existing |
| `database_setup.sql` | Consolidated Phase 1 Supabase SQL setup script | Executed in Supabase |
| `phase2_storefront_migration.sql` | Additive Phase 2 storefront RLS, `newsletter_subscribers` & 7 RPCs | Executed in Supabase |
| `phase3_staff_management_migration.sql` | Additive Phase 3A staff RBAC, `staff_tasks`, last-admin concurrency guard, write-guard triggers & RLS | Executed in Supabase |
| `supabase/functions/manage-staff-account/index.ts` | Privileged Admin-only Edge Function (`create_staff`, `update_staff`, coordinated `set_staff_status`, `send_staff_reset`) | Created (Phase 3B) |
| `demo_catalogue_seed.sql`, `*.csv`, `README_DEMO_SEED.md`, `seed_assets/` | Demo footwear catalogue & product images | Existing |
| `replace_demo_products_real_models.sql`, `scripts/upload_real_footwear_images.mjs` | Real footwear replacement migration & Storage upload script | Existing |
| `.env.example`, `.gitignore`, `.env` (local) | Environment template (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`), ignore rules, local client config | Existing |
| `package.json`, `package-lock.json`, `vite.config.js`, `tailwind.config.js`, `postcss.config.js`, `eslint.config.js`, `index.html` | Dependencies, `@rollup/wasm-node` override, design tokens, ESLint config | Existing |
| `src/main.jsx`, `src/app/App.jsx`, `src/styles/index.css` | App entry, lazy-loaded Storefront (`/`), `/admin/*`, and role-restricted `/staff/*` routes | Updated (Phase 3C–3E) |
| `src/lib/supabase/client.js`, `errors.js`, `storage.js` | Single Supabase client, error normalizer, Storage media helpers | Existing |
| `src/hooks/useToast.jsx`, `useDebounce.js` | Toast context and debounce hook | Existing |
| `src/utils/formatters.js`, `validators.js`, `activityLogger.js` | Formatters, validators, append-only `activity_logs` logger | Existing |
| `src/components/*.jsx` | Reusable UI primitives (`DataTable`, `Modal`, `Pagination`, `PageHeader`, `StatCard`, `States`, `StatusBadge`, `PriceDisplay`, `ImageUploader`) | Existing |
| `src/layouts/AdminLayout.jsx` | Responsive Admin Panel shell including `/admin/staff` nav entry | Updated (Phase 3C) |
| `src/layouts/StaffLayout.jsx` | Role-isolated Staff Panel shell (`getStaffNavItemsForRole`, role-scoped alerts badge) | Created (Phase 3D–3E) |
| `src/features/auth/*` | `AuthContext.jsx` (Admin, Staff, Customer helpers + `requireInternal`), `LoginPage.jsx`, `ProtectedAdminRoute.jsx`, `ResetPasswordPage.jsx` | Updated (Phase 3D) |
| `src/features/dashboard/`, `products/`, `brands/`, `categories/`, `suppliers/`, `inventory/`, `tax/`, `coupons/`, `orders/`, `customers/`, `content/`, `shipping/`, `settings/` | Phase 1 Admin Panel modules under `/admin/*` | Existing |
| `src/features/staff/staffPermissions.js` | Pure RBAC constants, capability checks, route home/nav helpers, create/update validators, `summarizeStaffCounts` | Created (Phase 3B–3E) |
| `src/features/staff/staffService.js` | Browser service invoking `manage-staff-account` Edge Function + RLS-guarded `fetchStaffDirectory()` | Created (Phase 3B) |
| `src/features/staff/StaffManagementPage.jsx` | Admin-only Staff Management page (`/admin/staff`) | Created (Phase 3C) |
| `src/features/staff/StaffLoginPage.jsx`, `ProtectedStaffRoute.jsx` | Dedicated `/staff/login` portal + active staff & per-role route guard + `StaffHomeRedirect` | Created (Phase 3D) |
| `src/features/staff/dashboards/` | `ManagerDashboardPage.jsx`, `InventoryDashboardPage.jsx`, `OrderDashboardPage.jsx` | Created (Phase 3D) |
| `src/features/staff/workspaceHelpers.js` | Pure helpers/validators for tasks, `adjust_variant_stock`, shipping snapshots, and Order Staff non-refund status guard | Created (Phase 3E) |
| `src/features/staff/workspaces/` | `ManagerTeamDirectoryPage.jsx`, `StaffTasksPage.jsx`, `InventoryWorkspacePage.jsx`, `OrderWorkspacePage.jsx` | Created (Phase 3E) |
| `src/features/storefront/**` | Complete Phase 2 Customer Storefront | Existing (Preserved) |
| `tests/utils.test.js`, `tests/storefront.test.js`, `tests/staff.test.js` | Node built-in test runner suites (18/18 tests passing) | Updated (Phase 3B–3E) |
| `.ai/` | 13 maintained project memory documents | Updated (Phase 3F) |
