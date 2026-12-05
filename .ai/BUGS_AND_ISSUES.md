# BUGS_AND_ISSUES.md — STRIDE STUDIO

Track discovered bugs, reference conflicts, environmental gaps, and their resolution status.

---

## ISS-001 — Missing Reference Screenshot & Placeholder Branding in `DESIGN.md`
- **Severity:** Medium
- **Status:** Open (Documented)
- **Details:** `ref/DESIGN.md` references an uploaded 736x1104 "KICKZ" homepage screenshot not present in `ref/`. `DESIGN.md` also uses `#E63232` red and sneaker-only assumptions.
- **Resolution:** Phase 1 Admin Panel uses STRIDE STUDIO black/white/orange tokens (`#0C0C0E`, `#FFFFFF`, `#FE6601` / `#C84B00`) and multi-category footwear structure.

## ISS-002 — `ref/Logo.webp` Contrast on White Surfaces
- **Severity:** Medium
- **Status:** Resolved for Admin Shell
- **Details:** `ref/Logo.webp` uses white `"STRIDE"` lettering on transparent background.
- **Resolution:** Rendered `public/logo.webp` on the `#0C0C0E` dark sidebar and dark login backdrop, and used a dark-ink `STRIDE STUDIO` wordmark in the `#FFFFFF` topbar.

## ISS-003 — `#FE6601` Orange Contrast Against White
- **Severity:** Medium
- **Status:** Resolved in Tokens
- **Details:** `#FE6601` against `#FFFFFF` is ~2.97:1.
- **Resolution:** Primary orange buttons (`bg-brand-orange`) use `#0C0C0E` dark ink text, and orange text links on white backgrounds use `#C84B00` (`brand-orange-text`).

## ISS-004 — `git` CLI Not Installed / No `.git` Repository
- **Severity:** Low (Operational)
- **Status:** Open
- **Details:** `git` is not on `PATH` and `C:\project\.git` does not exist.

## ISS-005 — Windows Application Control Blocked Native Rollup Addon
- **Severity:** Medium (Build Environment)
- **Status:** Resolved via Official WASM Override
- **Details:** Windows Application Control blocked `node_modules/@rollup/rollup-win32-x64-msvc/rollup.win32-x64-msvc.node` (`ERR_DLOPEN_FAILED`) during `vite build`.
- **Resolution:** Configured `"overrides": { "rollup": "npm:@rollup/wasm-node@^4.69.3" }` in `package.json`; `npm run build` succeeds cleanly.

## ISS-006 — Deferred Admin Modules (Returns/Exchanges & Review Moderation UI)
- **Severity:** Low (Scope Note)
- **Status:** Deferred / Schema Prepared
- **Details:** `database_setup.sql` prepares `return_requests` and `product_reviews` tables with RLS, while Phase 1 prioritized Catalog, Variants, Inventory, Suppliers, Tax/GST, Coupons, Orders, Customers, Banners, Shipping, Notifications, Activity Logs, and Settings. Returns/exchanges and review moderation UIs will activate alongside or right after customer order/review flows are verified.
