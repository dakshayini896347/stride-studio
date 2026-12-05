# DECISIONS.md — STRIDE STUDIO

Record architectural, product, and governance decisions with date, context, options, status, owner approval, and consequences.

---

## DEC-001 — Source-of-Truth Precedence
- **Date:** 2026-12-03
- **Status:** Confirmed
- **Decision:** `ref/PROJECT_OVERVIEW.md` governs business/functional scope; `ref/DESIGN.md` governs visual direction (adapted to STRIDE STUDIO black/white/subtle orange); the Phase 1 Master Development Prompt governs Phase 1 stack, exclusions, and execution rules.

## DEC-002 — Single-Store Multi-Brand Model (Not Marketplace)
- **Date:** 2026-12-03
- **Status:** Confirmed (`PROJECT_OVERVIEW.md` §3.1, §15)
- **Decision:** STRIDE STUDIO is a centrally managed single-store retailer. No independent seller onboarding, seller dashboards, commissions, or multi-vendor payouts.

## DEC-003 — Admin-Only MVP (Staff Panel Blocked / Out of Scope)
- **Date:** 2026-12-03
- **Status:** Blocked / Out of Scope for Phase 1
- **Decision:** Only `admin` and future `customer` roles exist in `profiles`. No staff panel, staff accounts, or staff role management.

## DEC-004 — Confirmed Phase 1 Technology Stack
- **Date:** 2026-12-03
- **Status:** Confirmed (Owner Authorization + Phase 1 Master Prompt)
- **Decision:** React, Vite, JavaScript/JSX (no TypeScript), HTML/CSS, Tailwind CSS, and Supabase (PostgreSQL, Supabase Auth, RLS, Supabase Storage). Browser uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## DEC-005 — Consolidated Phase 1 Scope
- **Date:** 2026-12-03
- **Status:** Confirmed
- **Decision:** Phase 1 delivers: (1) one consolidated `database_setup.sql` script manually executed by the owner in Supabase SQL Editor, (2) a functional, responsive Admin Panel connected to real Supabase operations, and (3) synchronized `.ai/` docs. Customer storefront, Razorpay checkout/webhooks, courier APIs, and staff roles are excluded.

## DEC-006 — Orange Accent Token & Light/Dark Logo Handling
- **Date:** 2026-12-03
- **Status:** Confirmed (Provisional accessible pairing)
- **Context:** `Logo.webp` uses `#FE6601` orange and white/off-white `"STRIDE"` lettering on transparent background.
- **Decision:** Use `#0C0C0E` ink, `#FFFFFF` light surfaces, `#FE6601` primary brand orange paired with dark `#0C0C0E` ink on orange fills (and `#C84B00` / `#D44F00` for accessible orange text on white surfaces). Render `ref/Logo.webp` inside the dark admin sidebar (`#0C0C0E`) and use a clean dark-ink wordmark lockup in light headers.

## DEC-007 — Catalog Taxonomy, Pricing & Active Variant Rules
- **Date:** 2026-12-03
- **Status:** Confirmed
- **Decision:**
  - Single canonical `products` record mapped via `product_categories` (Men/Women/Kids + subcategories) and `product_collections` (Sports & Performance, Lifestyle & Fashion) with no duplicate product rows.
  - `mrp` and `selling_price` stored on `products` with optional per-variant overrides (`mrp_override`, `selling_price_override`) on `product_variants`; `selling_price <= mrp` enforced by default.
  - `draft` products may exist without variants; setting `status = 'active'` requires at least one active variant (enforced in DB trigger and UI).
  - Stock tracked only per sellable variant in `inventory`, with append-only `stock_movements` via transactional `adjust_variant_stock` RPC.

## DEC-008 — Storage Bucket Split & Tax/Shipping Safety
- **Date:** 2026-12-03
- **Status:** Confirmed
- **Decision:**
  - `catalog-media` Storage bucket: public read, admin-only write, 5 MB limit, image MIME types only.
  - `private-documents` Storage bucket: private, admin-only access, 10 MB limit, PDF only (reserved for future invoices).
  - Tax configuration (`store_settings.tax_configured = false`) and shipping (`shipping_configured = false`) remain incomplete/disabled until verified GSTIN, HSN, rates, and courier/shipping rules are supplied. Coupons default to non-stackable (`is_stackable = false`).


## DEC-009 — Phase 2 Storefront & Admin Route Separation
- **Date:** 2026-12-04
- **Status:** Confirmed
- **Decision:** Customer Storefront owns `/` and customer paths (`/shop`, `/men`, `/women`, `/kids`, `/brands`, `/product/:slug`, `/cart`, `/wishlist`, `/account/*`, `/checkout`). Admin Panel moves cleanly to `/admin/*` while preserving `/login` (admin login alias) and `/reset-password` (shared recovery screen returning admins to `/admin/login` and customers to `/account/login`).

## DEC-010 — Safe Storefront Pricing, Stock, Tax, Shipping & COD Isolation
- **Date:** 2026-12-04
- **Status:** Confirmed
- **Decision:**
  - Raw `inventory`, `stock_movements`, `suppliers`, `product_suppliers`, and raw `coupons` remain inaccessible to direct public queries. Storefront stock checks use `get_public_variant_availability(uuid[])`, promo discovery uses `get_public_active_offers()`, coupon application uses `validate_coupon_for_cart(...)`, and order placement uses atomic server-side `create_customer_order(...)`.
  - Checkout honestly disables order placement with clear admin configuration notices when `tax_configured = false`, `shipping_configured = false`, or `cod_enabled = false`, never fabricating tax rates, shipping charges, or Razorpay payment flows (Phase 3 scope).
  - Wishlist persists locally (`stride_studio_wishlist_v1`) in Phase 2 without unapproved DB schema sprawl; cart persists locally (`stride_studio_cart_v1`) and syncs pricing/stock live from Supabase.

## DEC-011 — Phase 3 Staff RBAC, Dual-Client Edge Provisioning & Audit Notes
- **Date:** 2026-12-05
- **Status:** Confirmed (Phases 3A–3F)
- **Decision:**
  - Three assignable operational staff roles (`manager`, `inventory_staff`, `order_staff`) under `/staff/*` routes, strictly isolated from `/admin/*` (`isAdmin`-only) and storefront `/account/*` (`customer`).
  - All privileged account creation, role edits, coordinated Auth ban + `profiles.is_active` toggles, and reset emails run through `supabase/functions/manage-staff-account/index.ts`, using separated `callerClient` (JWT + active-Admin verification) and `serviceClient` (keeping `auth.uid()` `NULL` for `trg_profiles_prevent_escalation`). Zero `service_role` credentials in `src/`.
  - Concurrency-safe last-admin guard (`protect_last_active_admin` with `pg_advisory_xact_lock` + `FOR UPDATE`), `SECURITY INVOKER` operational write triggers (`current_user` aware), single-order customer lookup RPC (`get_order_fulfillment_customer`), record-level notifications (`can_access_notification`), and Admin-only payment/refund gates.
  - Because `public.staff_tasks` restricts operational staff `UPDATE`s strictly to `{ status }` without a separate notes column, staff task progress/completion notes are recorded in append-only `public.activity_logs` (`entity_type = 'staff_task'`).
