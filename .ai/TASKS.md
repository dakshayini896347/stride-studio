# TASKS.md — STRIDE STUDIO

**Last Updated:** 2026-12-05

## Phase 1 & Phase 2 (Completed)
- [x] Phase 1: Base Supabase schema (`database_setup.sql`), Admin Panel (`/admin/*`), password recovery, and 20-product demo seed
- [x] Phase 2: Storefront migration (`phase2_storefront_migration.sql`) and complete Customer Storefront (`/`)

## Phase 3 — Staff Panel & Management System
- [x] Stage 3A: Author `phase3_staff_management_migration.sql` (enum extensions, RBAC helpers, `staff_tasks`, last-admin concurrency guard, `SECURITY INVOKER` write guards, scoped RLS) — **Executed & validated by owner in Supabase**
- [x] Stage 3B: Implement `supabase/functions/manage-staff-account/index.ts`, `src/features/staff/staffPermissions.js`, `src/features/staff/staffService.js`, and `tests/staff.test.js`
- [x] Stage 3C: Implement `StaffManagementPage.jsx` (`/admin/staff`) + sidebar link (`AdminLayout.jsx`) + route (`App.jsx`)
- [x] Stage 3D: Implement role-based auth routing (`AuthContext.jsx`, `LoginPage.jsx`, `ProtectedAdminRoute.jsx`, `ResetPasswordPage.jsx`, `StaffLoginPage.jsx`), `ProtectedStaffRoute.jsx`, `StaffLayout.jsx`, and role dashboards (`ManagerDashboardPage`, `InventoryDashboardPage`, `OrderDashboardPage`)
- [x] Stage 3E: Implement `workspaceHelpers.js`, `ManagerTeamDirectoryPage.jsx` (`/staff/team`), `StaffTasksPage.jsx` (`/staff/tasks`), `InventoryWorkspacePage.jsx` (`/staff/stock`), and `OrderWorkspacePage.jsx` (`/staff/fulfillment`)
- [x] Stage 3F: Final security audit, local verification (`npm test`, `npm run lint`, `npm run build`, secret scan), and `.ai/` documentation sync
- [ ] **GATE (Owner):** Deploy `manage-staff-account` Edge Function to Supabase with required secrets (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
- [ ] **GATE (Owner):** Execute manual E2E QA checklist with test staff accounts in `.ai/TESTING.md`

## Future / Deferred Scope
- [ ] Payment gateway integration (Razorpay checkout + webhook capture)
- [ ] Dedicated Manager Catalog/Coupons/Returns sub-views inside `/staff/*` (optional future enhancement)
