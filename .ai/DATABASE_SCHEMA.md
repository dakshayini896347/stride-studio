# DATABASE_SCHEMA.md — STRIDE STUDIO

**Last Updated:** 2026-12-05
**Status:**
- `C:\project\database_setup.sql`: Authored, Statically Reviewed, & **Executed in Supabase** (Phase 1 base schema)
- `C:\project\phase2_storefront_migration.sql`: Authored, Statically Reviewed, & **Executed in Supabase** (Phase 2 additive storefront RLS & RPCs)
- `C:\project\phase3_staff_management_migration.sql`: Authored, Hardened, Statically Reviewed, & **Executed + Validated in Supabase** (Phase 3A Staff RBAC & RLS)

## 1. Schema Summary (`database_setup.sql` — 33 Tables, 14 Enums, 2 Storage Buckets)

### Identity & Security
- `profiles` (1:1 `auth.users.id`, `role` enum `'admin' | 'customer'`, `is_active`, self-escalation prevention trigger, auto-provisioning `handle_new_user()` trigger)
- `public.is_admin()` (`SECURITY DEFINER`, `SET search_path = public`) — non-recursive admin check used across all RLS policies.

### Catalog, Taxonomy & Sourcing
- `brands`: `id`, `name`, `slug` (unique), `description`, `logo_path`, `website_url`, `is_active`, `is_archived`
- `categories`: `id`, `parent_id` (self-FK `RESTRICT`), `name`, `slug` (unique), `kind` (`audience` | `footwear_type`), `sort_order`, `is_active`, cycle-prevention trigger (`prevent_category_cycle`)
- `collections`: `id`, `name`, `slug` (unique), `group_name` (`Sports & Performance`, `Lifestyle & Fashion`), `sort_order`, `is_active`
- `suppliers`: private internal register (`name`, `code` unique, `contact_person`, `email`, `phone`, `address`, `city`, `state`, `gstin`, `notes`, `is_active`, `is_archived`)
- `products`: `brand_id`, `name`, `slug` (unique), `short_description`, `description`, `materials_care`, `currency` (`INR`), `mrp`, `selling_price` (`selling_price <= mrp`), `hsn_code`, `tax_class_id`, `status` (`draft` | `active` | `archived`), `is_featured`, `is_trending`, `is_best_seller`, trigger enforcing `>= 1` active variant when `status = 'active'`
- `product_categories`, `product_collections`, `product_suppliers` (with `supplier_product_code`, `cost_price`, `is_primary`)
- `product_images`: `product_id`, `storage_path`, `alt_text`, `color`, `sort_order`, `is_primary` (partial unique index ensuring at most 1 primary image per product)
- `product_variants`: `product_id`, `sku` (unique), `size`, `color`, `color_hex`, `barcode` (partial unique), `mrp_override`, `selling_price_override`, `is_active`, `UNIQUE (product_id, size, color)`, effective price check trigger

### Variant Inventory & Audit
- `inventory`: 1:1 `variant_id`, `quantity >= 0`, `low_stock_threshold >= 0`
- `stock_movements`: append-only (`UPDATE`/`DELETE` revoked + trigger blocked), `movement_type`, `quantity_delta <> 0`, `quantity_before`, `quantity_after`, `reason`, `source`, `reference_type`, `reference_id`, `actor_id`
- `public.adjust_variant_stock(...)` RPC: `SECURITY DEFINER`, admin-checked, row-locked (`FOR UPDATE`), prevents negative stock, writes `stock_movements`, and inserts `admin_notifications` when crossing low-stock/out-of-stock thresholds.

### Tax, Promotions & Future Commerce Snapshots
- `tax_classes` & `tax_rates` (CGST + SGST = GST, IGST = GST, `is_verified` flag, `effective_from`/`to`)
- `coupons`, `coupon_categories`, `coupon_products` (`is_stackable` defaults `false`)
- `customer_addresses`, `orders` (separate `fulfillment_status` & `payment_status`), `order_items` (immutable price/HSN/CGST/SGST/IGST snapshots), `payments` (schema only, no card/CVV)
- `shipping_zones`, `shipping_rates`, `shipments` (schema prep; defaults inactive)
- `invoices` & `invoice_items` (immutable snapshots protected by triggers)
- `return_requests`, `product_reviews`

### Content, Settings & Audit
- `banners` (`slot`: `announcement`, `hero`, `promo_left`, `promo_right`, `secondary`)
- `store_settings` (singleton `id = 1`, `tax_configured = false`, `shipping_configured = false`, `cod_enabled = false`)
- `admin_notifications`
- `activity_logs` (append-only, `UPDATE`/`DELETE` revoked + trigger blocked)

## 2. RLS & Storage Policies
- **RLS Enabled:** All 33 `public` tables have `ENABLE ROW LEVEL SECURITY`.
- **Anonymous (`anon`):** All table grants revoked on `public` tables in Phase 1.
- **Authenticated (`authenticated`):** Admin-only policies via `public.is_admin()` for catalog/admin/supplier/inventory/tax/coupon/banner/settings/notification/audit tables; owner-scoped `SELECT` for future customer rows (`profiles`, `customer_addresses`, `orders`, `order_items`, `payments`, `invoices`, `invoice_items`, `return_requests`, `product_reviews`).
- **Storage Buckets:**
  - `catalog-media` (public read, admin-only write, 5 MB, `jpeg/png/webp/avif`)
  - `private-documents` (private, admin-only all, 10 MB, `application/pdf`)

## 3. Minimal Safe Seed
- `store_settings` row `id = 1` (`STRIDE STUDIO`, `INR`, `tax_configured = false`, `shipping_configured = false`, `cod_enabled = false`).
- `categories`: `Men`, `Women`, `Kids` (`kind = 'audience'`).
- `collections`: `Running`, `Basketball`, `Training`, `Walking` (`Sports & Performance`) and `Lifestyle Sneakers`, `Everyday Footwear`, `Casual Collection`, `Premium Collection` (`Lifestyle & Fashion`).


## 4. Phase 2 Storefront Migration (`phase2_storefront_migration.sql`)
- **Additive Table (`public.newsletter_subscribers`):** `id`, `email` (unique case-insensitive check + index), `source`, `created_at` with RLS enabled (`anon`/`authenticated` `INSERT`, `admin` `SELECT`/`UPDATE`/`DELETE`).
- **Scoped Public Catalog & Owner RLS Additions:**
  - `GRANT SELECT` to `anon` and `authenticated` for active/public catalog views only (`brands`, `categories`, `collections`, `products`, `product_categories`, `product_collections`, `product_images`, `product_variants`, `banners`, `tax_classes`, `tax_rates`, `product_reviews` approved).
  - Kept private/internal tables locked down (`inventory`, `stock_movements`, `suppliers`, `product_suppliers`, `coupons` raw table, `admin_notifications`, `activity_logs`, `store_settings` sensitive fields).
  - Added owner-scoped `SELECT` on `shipments` (`orders.customer_id = auth.uid()`), customer `INSERT` on `product_reviews` (`customer_id = auth.uid()` + `BEFORE INSERT` verified-buyer trigger setting `is_verified_purchase` / `is_approved = false`), and customer self-cancellation `INSERT` into `return_requests`.
- **7 `SECURITY DEFINER` RPCs (`SET search_path = public`):**
  1. `get_public_store_config()` — exposes non-sensitive store contact, `tax_configured`, `shipping_configured`, `cod_enabled`, registered state, and active shipping zone/rate rules (no private settings or GSTIN if gated).
  2. `get_public_variant_availability(uuid[])` — returns `variant_id`, `available_quantity`, `low_stock_threshold`, `in_stock` without exposing exact warehouse rows via direct `inventory` SELECT.
  3. `get_best_selling_product_ids(integer)` — aggregates real non-cancelled `order_items` sales volume.
  4. `get_public_active_offers()` — returns safe public active coupon metadata (codes/descriptions/min order) without leaking internal admin notes or exhausted coupons.
  5. `validate_coupon_for_cart(text, jsonb)` — server-side eligibility, expiry, category/product scope, min-order, and discount computation.
  6. `create_customer_order(jsonb, uuid, public.payment_method_type, text, text, text)` — locks `inventory` `FOR UPDATE`, validates active variants/stock/tax/shipping/COD readiness and coupon server-side, creates `orders` + immutable `order_items` snapshots + `payments` (`pending`/`cod`) + decrements `inventory` + appends `stock_movements`.
  7. Verified-buyer review guard trigger (`enforce_customer_review_defaults`).

## 5. Phase 3 Staff Management & RBAC Migration (`phase3_staff_management_migration.sql`)
- **Extended `public.user_role` Enum:** Added `'manager'`, `'inventory_staff'`, `'order_staff'` (executed in Part 1 outside transaction block).
- **Additive Table (`public.staff_tasks`):** `id`, `title`, `description`, `priority` (`low | normal | high | urgent`), `status` (`open | in_progress | completed | cancelled`), `assigned_role`, `assigned_to`, `entity_type`, `entity_id`, `due_at`, `created_by`, `completed_by`, `completed_at`, `created_at`, `updated_at`; RLS enabled (`admin`/`manager` full CRUD, operational assignees `SELECT`/`UPDATE` `{ status }` only via `staff_tasks_before_update`). Note: operational task completion notes are logged in append-only `public.activity_logs` (`entity_type = 'staff_task'`).
- **RBAC Helpers & Scoped RPCs (`SECURITY DEFINER`, `SET search_path = public`, `REVOKE ALL FROM PUBLIC`):**
  - `is_admin()` (unchanged admin-only gate), `is_internal_user()`, `has_any_role(text[])`
  - `is_order_in_staff_scope(p_order_id uuid)` (active fulfillment statuses, 30-day window, or open returns)
  - `get_order_fulfillment_customer(p_order_id uuid)` (single-order delivery recipient summary replacing general `profiles` browsing)
  - `can_access_notification(p_entity_type text, p_entity_id uuid)` (record-level authorization verifying target row existence/scope)
  - Updated `adjust_variant_stock(...)` permitting `'admin'`, `'manager'`, and `'inventory_staff'` with `stride.inventory_rpc` GUC marker.
- **Triggers & Concurrency Protection:**
  - `trg_profiles_protect_last_admin` (`protect_last_active_admin()`): acquires `pg_advisory_xact_lock` + `FOR UPDATE` row locks in deterministic ID order so concurrent transactions cannot demote, deactivate, or delete the last active Admin.
  - Hardened `prevent_profile_privilege_escalation()` blocking inactive non-admin profile updates and direct `email`/`role`/`is_active` mutations while preserving `service_role` provisioning (`auth.uid() IS NULL`).
  - `SECURITY INVOKER` operational write-guard triggers (`staff_tasks_before_insert`, `staff_tasks_before_update`, `guard_inventory_direct_insert`, `guard_inventory_direct_quantity_update`, `guard_staff_order_update`, `guard_staff_return_request_update`, `guard_staff_notification_update`, `guard_manager_product_review_update`) blocking direct `inventory.quantity` edits, staff payment/refund edits (`orders.payment_status`, `orders.payment_method`, `'refunded'`, `return_requests.refund_amount`), and review rating/text edits.
