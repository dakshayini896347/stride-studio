# PROJECT_CONTEXT.md — STRIDE STUDIO

**Last Updated:** 2026-12-04
**Phase:** Phase 2 — Complete Customer Storefront Development (Preserving Phase 1 Admin Panel)

## 1. Project Identity & Precedence
- **Brand Name:** STRIDE STUDIO (**confirmed**)
- **Store Type:** Centrally managed, single-store, multi-brand footwear retailer in India (**confirmed**). Not an open marketplace.
- **Phase 1 (Complete Locally):** Consolidated `database_setup.sql`, responsive Admin Panel, Supabase password recovery (`/reset-password`), and 20-product demo catalogue package.
- **Phase 2 Scope (Current):** Customer-facing storefront (`/`), catalog discovery/search/filter/sort, product detail & variant selection, cart, wishlist, customer auth & profile/address management, server-validated coupons, checkout & secure order RPC, order history/tracking, and moderated product reviews.
- **Phase 2 Exclusions:** Staff Panel/roles, Razorpay payment gateway/webhooks (Phase 3+), live courier API tracking, fake bestseller/sales/tax/shipping assumptions.

## 2. Visual Direction (Storefront)
- Follow `ref/DESIGN.md` structure adapted to STRIDE STUDIO's black/white/orange palette:
  - Primary ink `#0C0C0E`, white `#FFFFFF`, subtle surface `#F4F4F4`, brand orange `#FE6601`, accessible orange text `#C84B00`.
  - Display font `Barlow Condensed`, UI/body font `Inter`.
  - `public/logo.webp` used on dark hero/footer surfaces; dark-ink STRIDE STUDIO lockup on the white storefront header.

## 3. Security & Integrity Rules
- Single Supabase client (`src/lib/supabase/client.js`).
- Separate customer (`/account/*`) and admin (`/admin/*`) route protection while preserving `/login` -> `/admin/login` and `/reset-password` compatibility.
- Customer reads scoped strictly to active public catalog + owner-scoped personal records; no supplier/cost/internal inventory/audit leakage.
- Checkout prices, coupons, shipping, tax, and atomic stock deduction validated server-side via PostgreSQL `SECURITY DEFINER` RPC (`create_customer_order`).
