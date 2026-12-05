# TESTING.md — STRIDE STUDIO

**Last Updated:** 2026-12-05

## 1. Executed Local Checks (Verified After Phase 3F)

| Check | Command / Tool | Outcome | Scope & Notes |
| --- | --- | --- | --- |
| Phase 3A SQL Static Audit | Local Python static & dependency checker | **Passed** | `1,427` lines, `38 $$` balanced, `0` `EXCEPTION WHEN`, `0` broad `true` policies, `ALTER TYPE` outside `BEGIN...COMMIT`, `17` functions pin `SET search_path = public`, `dependency_and_column_errors = []`, payment/refund triggers Admin-only. |
| Unit Tests | `npm test` (`node --test tests`) | **Passed (18/18)** | `tests/staff.test.js` (6/6: assignable roles, Admin-only gates, `summarizeStaffCounts`, email/phone/password validators, route home & `canAccessStaffRoute`, `ORDER_STAFF_FULFILLMENT_STATUSES` non-refund check, `validateStaffTaskCreateInput`, `validateStockAdjustmentInput`) + `tests/storefront.test.js` + `tests/utils.test.js`. |
| ESLint | `npm run lint` (`eslint src`) | **Passed (0 errors, 0 warnings)** | Static lint across all `src/**/*.js(x)` modules. |
| Production Build | `npm run build` (`vite build`) | **Passed** | Built `1,724` modules cleanly (`dist/` lazy chunks emitted for `StaffManagementPage`, `StaffTasksPage`, `ManagerDashboardPage`, `ManagerTeamDirectoryPage`, `InventoryDashboardPage`, `InventoryWorkspacePage`, `OrderDashboardPage`, `OrderWorkspacePage`). |
| Frontend Secret Scan | PowerShell `Select-String` across `src/` and `dist/` | **Passed (0 hits)** | Zero occurrences of `service_role` or `SERVICE_ROLE` in browser source or production bundle. |

*(Executed in Supabase by owner earlier: `phase3_staff_management_migration.sql` Part 1, Parts 2–6, and all 8 Part 7 read-only validation queries.)*

## 2. Unrun Live Integration Checks (Pending Edge Function Deployment & Live Staff Accounts)

These checks **cannot** run in local Node tests and must be verified manually after deploying `manage-staff-account`:

1. **Edge Function Deployment & Secret Isolation**
   - Confirm `manage-staff-account` is deployed with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
   - Confirm browser network DevTools never transmits any `service_role` key.
2. **Admin Staff Provisioning (`/admin/staff`)**
   - Sign in as Admin at `/admin/login` → open **Staff Management** (`/admin/staff`).
   - Create one test account for each role: **Manager**, **Inventory Staff**, and **Order Staff** (verify role badge, summary StatCards increment, search/filters work).
   - Attempt creating a duplicate email belonging to an existing Customer or Admin → confirm HTTP `409 Conflict` blocks conversion/overwriting.
   - Edit staff details/role and confirm updates persist; test **Send Reset Email** on an active staff member.
3. **Coordinated Activation / Deactivation & Inactive Rejection**
   - Deactivate a test staff account via the confirmation modal → confirm **Inactive Staff** count updates and deactivated staff member cannot log in at `/staff/login` (blocked by both Auth ban and `AuthContext` `is_active` check) and receives `403` / zero data on API calls.
   - Reactivate the same staff account → confirm login succeeds cleanly.
   - Repeat activate/deactivate calls to confirm idempotent behavior.
4. **Role Routing & Strict Route Isolation**
   - Sign in as **Manager** at `/staff/login` → lands on `/staff/manager`; verify `/staff/team` (read-only) and `/staff/tasks` work; visiting `/admin` or `/admin/staff` shows Administrator Access Required; visiting `/staff/stock` or `/staff/fulfillment` redirects back to `/staff/manager`.
   - Sign in as **Inventory Staff** → lands on `/staff/inventory`; `/staff/stock` and `/staff/tasks` work; visiting `/admin/*`, `/staff/manager`, or `/staff/fulfillment` is blocked/redirected.
   - Sign in as **Order Staff** → lands on `/staff/orders`; `/staff/fulfillment` and `/staff/tasks` work; visiting `/admin/*`, `/staff/manager`, or `/staff/stock` is blocked/redirected.
   - Sign in as **Customer** at `/account/login` → visiting `/staff/*` or `/admin/*` shows Access Denied (`Staff Access Required` / `Administrator Access Required`).
5. **Manager Tasks & Operational Staff Updates**
   - As **Manager** on `/staff/tasks`: create a task for `inventory_staff` and one for `order_staff`.
   - As **Inventory Staff** / **Order Staff** on `/staff/tasks`: confirm only assigned/role tasks appear; update status (`open` → `in_progress` → `completed`) with a completion note; verify `completed_at` and `completed_by` update server-side while direct PostgREST tampering with `title`, `created_by`, `assigned_to`, or `cancelled` fails (`42501`).
6. **Inventory Adjustment RPC & Movement Audit**
   - As **Inventory Staff** on `/staff/stock`: adjust a variant quantity (with reason) → verify `adjust_variant_stock()` updates stock and appends a row in Movement Log; verify Inventory Staff cannot query `orders` or customer `profiles`.
7. **Order Fulfillment Without Payment/Refund Exposure**
   - As **Order Staff** on `/staff/fulfillment`: open an active order, inspect delivery recipient/items, update `fulfillment_status` (e.g., `confirmed` → `ready_to_ship` → `shipped`) and shipment tracking. Verify payment fields, totals, and `'refunded'` status are absent/blocked.
8. **Customer Storefront Regression**
   - Browse `/shop`, `/product/:slug`, add to cart, log in as Customer at `/account/login`, and verify checkout (`create_customer_order`) still works cleanly without regressions.
