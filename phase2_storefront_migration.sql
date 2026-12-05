-- ============================================================================
-- STRIDE STUDIO — PHASE 2 CUSTOMER STOREFRONT MIGRATION
-- File: phase2_storefront_migration.sql
-- ============================================================================
--
-- PURPOSE:
--   Adds scoped public/customer RLS policies and trusted PostgreSQL RPCs
--   required by the Phase 2 Customer Storefront while preserving all Phase 1
--   Admin Panel security boundaries.
--
-- EXECUTION INSTRUCTIONS FOR OWNER:
--   1. Ensure database_setup.sql has already been executed and verified.
--   2. Open Supabase Dashboard -> SQL Editor -> New Query.
--   3. Paste this entire file and run it ONCE.
--   4. Run Section 8 verification queries at the bottom.
--   5. Do NOT disable RLS or expose service-role keys in frontend code.
--
-- SECURITY GUARANTEES:
--   - Suppliers, supplier cost prices, internal inventory quantities,
--     stock_movements, admin_notifications, activity_logs, and other
--     customers' private records remain strictly inaccessible to anon/customers.
--   - Customers cannot forge order prices, coupon discounts, tax calculations,
--     verified-purchase review flags, or moderation statuses.
-- ============================================================================

-- ============================================================================
-- SECTION 1: SCHEMA EXTENSIONS (IDEMPOTENT & NON-DESTRUCTIVE)
-- ============================================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_user_idempotency
  ON public.orders (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  subscribed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- SECTION 2: GRANTS & PUBLIC CATALOG READ POLICIES (ANON + AUTHENTICATED)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON
  public.brands,
  public.categories,
  public.collections,
  public.products,
  public.product_categories,
  public.product_collections,
  public.product_images,
  public.product_variants,
  public.banners,
  public.product_reviews,
  public.tax_classes,
  public.tax_rates
TO anon, authenticated;

GRANT INSERT ON public.newsletter_subscribers TO anon, authenticated;
GRANT INSERT ON public.product_reviews TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'brands' AND policyname = 'brands_public_select') THEN
    CREATE POLICY "brands_public_select" ON public.brands
      FOR SELECT TO anon, authenticated
      USING (is_active = true AND is_archived = false);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'categories' AND policyname = 'categories_public_select') THEN
    CREATE POLICY "categories_public_select" ON public.categories
      FOR SELECT TO anon, authenticated
      USING (is_active = true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'collections' AND policyname = 'collections_public_select') THEN
    CREATE POLICY "collections_public_select" ON public.collections
      FOR SELECT TO anon, authenticated
      USING (is_active = true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'products' AND policyname = 'products_public_select') THEN
    CREATE POLICY "products_public_select" ON public.products
      FOR SELECT TO anon, authenticated
      USING (status = 'active');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_categories' AND policyname = 'product_categories_public_select') THEN
    CREATE POLICY "product_categories_public_select" ON public.product_categories
      FOR SELECT TO anon, authenticated
      USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.status = 'active'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_collections' AND policyname = 'product_collections_public_select') THEN
    CREATE POLICY "product_collections_public_select" ON public.product_collections
      FOR SELECT TO anon, authenticated
      USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.status = 'active'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_images' AND policyname = 'product_images_public_select') THEN
    CREATE POLICY "product_images_public_select" ON public.product_images
      FOR SELECT TO anon, authenticated
      USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.status = 'active'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_variants' AND policyname = 'product_variants_public_select') THEN
    CREATE POLICY "product_variants_public_select" ON public.product_variants
      FOR SELECT TO anon, authenticated
      USING (
        is_active = true
        AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.status = 'active')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'banners' AND policyname = 'banners_public_select') THEN
    CREATE POLICY "banners_public_select" ON public.banners
      FOR SELECT TO anon, authenticated
      USING (
        is_active = true
        AND (starts_at IS NULL OR starts_at <= now())
        AND (ends_at IS NULL OR ends_at >= now())
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_reviews' AND policyname = 'product_reviews_public_select') THEN
    CREATE POLICY "product_reviews_public_select" ON public.product_reviews
      FOR SELECT TO anon, authenticated
      USING (moderation_status = 'approved');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'tax_classes' AND policyname = 'tax_classes_public_select') THEN
    CREATE POLICY "tax_classes_public_select" ON public.tax_classes
      FOR SELECT TO anon, authenticated
      USING (is_active = true AND is_verified = true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'tax_rates' AND policyname = 'tax_rates_public_select') THEN
    CREATE POLICY "tax_rates_public_select" ON public.tax_rates
      FOR SELECT TO anon, authenticated
      USING (
        is_active = true
        AND is_verified = true
        AND effective_from <= CURRENT_DATE
        AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)
      );
  END IF;

  -- Owner-scoped shipment tracking read for authenticated customers
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'shipments' AND policyname = 'shipments_select_owner_or_admin') THEN
    CREATE POLICY "shipments_select_owner_or_admin" ON public.shipments
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid())
      );
  END IF;

  -- Customer review insert (server trigger enforces pending status & verified purchase)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_reviews' AND policyname = 'product_reviews_customer_insert') THEN
    CREATE POLICY "product_reviews_customer_insert" ON public.product_reviews
      FOR INSERT TO authenticated
      WITH CHECK (user_id = auth.uid() AND moderation_status = 'pending');
  END IF;

  -- Newsletter insert-only for public; select/manage admin-only
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'newsletter_subscribers' AND policyname = 'newsletter_public_insert') THEN
    CREATE POLICY "newsletter_public_insert" ON public.newsletter_subscribers
      FOR INSERT TO anon, authenticated
      WITH CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND is_active = true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'newsletter_subscribers' AND policyname = 'newsletter_admin_all') THEN
    CREATE POLICY "newsletter_admin_all" ON public.newsletter_subscribers
      FOR ALL TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ============================================================================
-- SECTION 3: REVIEW INTEGRITY TRIGGER (NO FAKE VERIFIED-PURCHASE OR APPROVAL)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.enforce_review_submission_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delivered_order_id uuid;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    NEW.user_id := auth.uid();
    NEW.moderation_status := 'pending'::public.review_moderation_status;
    NEW.moderated_by := NULL;
    NEW.moderated_at := NULL;

    SELECT o.id INTO v_delivered_order_id
    FROM public.orders o
    JOIN public.order_items oi ON oi.order_id = o.id
    WHERE o.user_id = auth.uid()
      AND oi.product_id = NEW.product_id
      AND o.fulfillment_status = 'delivered'::public.order_fulfillment_status
    ORDER BY o.placed_at DESC
    LIMIT 1;

    IF v_delivered_order_id IS NOT NULL THEN
      NEW.is_verified_purchase := true;
      NEW.order_id := v_delivered_order_id;
    ELSE
      NEW.is_verified_purchase := false;
      NEW.order_id := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_product_reviews_enforce_defaults
  BEFORE INSERT ON public.product_reviews
  FOR EACH ROW EXECUTE FUNCTION public.enforce_review_submission_defaults();

-- ============================================================================
-- SECTION 4: SAFE VARIANT STOCK AVAILABILITY & PUBLIC STORE CONFIG RPCS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_public_variant_availability(p_variant_ids uuid[])
RETURNS TABLE (
  variant_id uuid,
  in_stock boolean,
  stock_status text,
  max_orderable_qty integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    pv.id AS variant_id,
    COALESCE(i.quantity, 0) > 0 AS in_stock,
    CASE
      WHEN COALESCE(i.quantity, 0) <= 0 THEN 'out_of_stock'
      WHEN i.quantity <= i.low_stock_threshold THEN 'low_stock'
      ELSE 'in_stock'
    END AS stock_status,
    LEAST(GREATEST(COALESCE(i.quantity, 0), 0), 10)::integer AS max_orderable_qty
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  LEFT JOIN public.inventory i ON i.variant_id = pv.id
  WHERE pv.id = ANY(p_variant_ids)
    AND pv.is_active = true
    AND p.status = 'active';
$$;

REVOKE ALL ON FUNCTION public.get_public_variant_availability(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_variant_availability(uuid[]) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_public_store_config()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'store_name', ss.store_name,
    'tagline', ss.tagline,
    'support_email', ss.support_email,
    'support_phone', ss.support_phone,
    'currency', ss.currency,
    'announcement_text', ss.announcement_text,
    'tax_configured', ss.tax_configured,
    'shipping_configured', ss.shipping_configured,
    'cod_enabled', ss.cod_enabled,
    'registered_state', CASE WHEN ss.tax_configured THEN ss.registered_state ELSE NULL END,
    'shipping_rates', CASE
      WHEN ss.shipping_configured THEN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'rate_id', sr.id,
          'zone_name', sz.name,
          'states', sz.states,
          'pin_prefixes', sz.pin_prefixes,
          'rate_name', sr.name,
          'flat_rate', sr.flat_rate,
          'free_shipping_threshold', sr.free_shipping_threshold,
          'cod_supported', sr.cod_supported,
          'cod_fee', sr.cod_fee,
          'estimated_days_min', sr.estimated_days_min,
          'estimated_days_max', sr.estimated_days_max
        ))
        FROM public.shipping_rates sr
        JOIN public.shipping_zones sz ON sz.id = sr.zone_id
        WHERE sr.is_active = true AND sz.is_active = true
      ), '[]'::jsonb)
      ELSE '[]'::jsonb
    END
  )
  FROM public.store_settings ss
  WHERE ss.id = 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_store_config() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_store_config() TO anon, authenticated, service_role;

-- Real best-sellers strictly derived from non-cancelled/non-refunded orders
CREATE OR REPLACE FUNCTION public.get_best_selling_product_ids(p_limit integer DEFAULT 8)
RETURNS TABLE (
  product_id uuid,
  units_sold bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    oi.product_id,
    SUM(oi.quantity)::bigint AS units_sold
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  JOIN public.products p ON p.id = oi.product_id
  WHERE p.status = 'active'
    AND o.fulfillment_status NOT IN ('cancelled', 'refunded')
  GROUP BY oi.product_id
  ORDER BY units_sold DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 8), 24));
$$;

REVOKE ALL ON FUNCTION public.get_best_selling_product_ids(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_best_selling_product_ids(integer) TO anon, authenticated, service_role;

-- ============================================================================
-- SECTION 5: SERVER-SIDE COUPON OFFERS & VALIDATION RPCS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_public_active_offers()
RETURNS TABLE (
  code text,
  description text,
  discount_type public.discount_type,
  discount_value numeric,
  min_order_amount numeric,
  max_discount_amount numeric,
  ends_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.code,
    c.description,
    c.discount_type,
    c.discount_value,
    c.min_order_amount,
    c.max_discount_amount,
    c.ends_at
  FROM public.coupons c
  WHERE c.is_active = true
    AND (c.starts_at IS NULL OR c.starts_at <= now())
    AND (c.ends_at IS NULL OR c.ends_at >= now())
    AND (c.usage_limit IS NULL OR c.usage_count < c.usage_limit)
  ORDER BY c.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_public_active_offers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_active_offers() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.validate_coupon_for_cart(
  p_code text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coupon public.coupons%ROWTYPE;
  v_clean_code text := upper(trim(COALESCE(p_code, '')));
  v_subtotal numeric(12,2) := 0;
  v_eligible_subtotal numeric(12,2) := 0;
  v_has_prod_restrict boolean := false;
  v_has_cat_restrict boolean := false;
  v_user_uses integer := 0;
  v_discount numeric(12,2) := 0;
  v_item jsonb;
  v_vid uuid;
  v_qty integer;
  v_pid uuid;
  v_unit_price numeric(12,2);
  v_is_eligible boolean;
BEGIN
  IF v_clean_code = '' THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Enter a coupon code.');
  END IF;

  SELECT * INTO v_coupon FROM public.coupons WHERE upper(code) = v_clean_code LIMIT 1;
  IF NOT FOUND OR NOT v_coupon.is_active THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Coupon code is invalid or inactive.');
  END IF;

  IF v_coupon.starts_at IS NOT NULL AND v_coupon.starts_at > now() THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon promotion has not started yet.');
  END IF;

  IF v_coupon.ends_at IS NOT NULL AND v_coupon.ends_at < now() THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon has expired.');
  END IF;

  IF v_coupon.usage_limit IS NOT NULL AND v_coupon.usage_count >= v_coupon.usage_limit THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon has reached its redemption limit.');
  END IF;

  IF auth.uid() IS NOT NULL AND v_coupon.per_user_limit IS NOT NULL THEN
    SELECT count(*) INTO v_user_uses
    FROM public.orders o
    WHERE o.user_id = auth.uid()
      AND o.coupon_id = v_coupon.id
      AND o.fulfillment_status <> 'cancelled';
    IF v_user_uses >= v_coupon.per_user_limit THEN
      RETURN jsonb_build_object('valid', false, 'message', 'You have reached the per-customer usage limit for this coupon.');
    END IF;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.coupon_products cp WHERE cp.coupon_id = v_coupon.id) INTO v_has_prod_restrict;
  SELECT EXISTS (SELECT 1 FROM public.coupon_categories cc WHERE cc.coupon_id = v_coupon.id) INTO v_has_cat_restrict;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) LOOP
    v_vid := (v_item->>'variant_id')::uuid;
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::integer, 0));

    SELECT pv.product_id, COALESCE(pv.selling_price_override, p.selling_price)
    INTO v_pid, v_unit_price
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = v_vid AND pv.is_active = true AND p.status = 'active';

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    v_subtotal := v_subtotal + (v_unit_price * v_qty);

    IF NOT v_has_prod_restrict AND NOT v_has_cat_restrict THEN
      v_is_eligible := true;
    ELSE
      v_is_eligible := (
        (v_has_prod_restrict AND EXISTS (
          SELECT 1 FROM public.coupon_products cp WHERE cp.coupon_id = v_coupon.id AND cp.product_id = v_pid
        ))
        OR
        (v_has_cat_restrict AND EXISTS (
          SELECT 1 FROM public.coupon_categories cc
          JOIN public.product_categories pc ON pc.category_id = cc.category_id
          WHERE cc.coupon_id = v_coupon.id AND pc.product_id = v_pid
        ))
      );
    END IF;

    IF v_is_eligible THEN
      v_eligible_subtotal := v_eligible_subtotal + (v_unit_price * v_qty);
    END IF;
  END LOOP;

  IF v_subtotal <= 0 THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Your cart contains no active items.');
  END IF;

  IF v_eligible_subtotal <= 0 THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon does not apply to the items in your cart.');
  END IF;

  IF v_subtotal < v_coupon.min_order_amount THEN
    RETURN jsonb_build_object(
      'valid', false,
      'message', format('Minimum order amount of INR %s required for this coupon.', to_char(v_coupon.min_order_amount, 'FM999999990.00'))
    );
  END IF;

  IF v_coupon.discount_type = 'percentage' THEN
    v_discount := ROUND(v_eligible_subtotal * (v_coupon.discount_value / 100.0), 2);
    IF v_coupon.max_discount_amount IS NOT NULL THEN
      v_discount := LEAST(v_discount, v_coupon.max_discount_amount);
    END IF;
  ELSE
    v_discount := LEAST(v_coupon.discount_value, v_eligible_subtotal);
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'coupon_id', v_coupon.id,
    'code', v_coupon.code,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'discount_amount', v_discount,
    'is_stackable', v_coupon.is_stackable,
    'message', format('Coupon %s applied (-INR %s).', v_coupon.code, to_char(v_discount, 'FM999999990.00'))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_coupon_for_cart(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_coupon_for_cart(text, jsonb) TO anon, authenticated, service_role;

-- ============================================================================
-- SECTION 6: SECURE TRANSACTIONAL CUSTOMER ORDER CREATION RPC
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_customer_order(
  p_items jsonb,
  p_address_id uuid,
  p_payment_method public.payment_method_type,
  p_coupon_code text DEFAULT NULL,
  p_customer_notes text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_settings public.store_settings%ROWTYPE;
  v_address public.customer_addresses%ROWTYPE;
  v_existing_order public.orders%ROWTYPE;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_shipping numeric(12,2) := 0;
  v_tax_total numeric(12,2) := 0;
  v_grand_total numeric(12,2) := 0;
  v_coupon_res jsonb;
  v_coupon_id uuid;
  v_coupon_snapshot text;
  v_rate_row record;
  v_is_intrastate boolean := false;
  v_item record;
  v_inv record;
  v_variant record;
  v_tax_rate record;
  v_unit_mrp numeric(12,2);
  v_unit_sell numeric(12,2);
  v_line_gross numeric(12,2);
  v_line_disc numeric(12,2);
  v_remaining_disc numeric(12,2);
  v_line_taxable numeric(12,2);
  v_line_tax numeric(12,2);
  v_cgst numeric(12,2);
  v_sgst numeric(12,2);
  v_igst numeric(12,2);
  v_line_total numeric(12,2);
  v_item_count integer := 0;
  v_idx integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
  IF NOT FOUND OR NOT v_profile.is_active THEN
    RAISE EXCEPTION 'Active account profile required.' USING ERRCODE = '42501';
  END IF;

  -- Idempotent retry guard
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing_order
    FROM public.orders
    WHERE user_id = v_user_id AND idempotency_key = trim(p_idempotency_key)
    LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'order_id', v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'total_amount', v_existing_order.total_amount,
        'fulfillment_status', v_existing_order.fulfillment_status,
        'payment_status', v_existing_order.payment_status,
        'idempotent_replay', true
      );
    END IF;
  END IF;

  SELECT * INTO v_settings FROM public.store_settings WHERE id = 1;
  IF NOT v_settings.shipping_configured THEN
    RAISE EXCEPTION 'Shipping configuration is incomplete; order placement is disabled until shipping rules are verified.' USING ERRCODE = '23514';
  END IF;
  IF NOT v_settings.tax_configured THEN
    RAISE EXCEPTION 'Tax configuration is incomplete; order placement is disabled until verified GST rules are active.' USING ERRCODE = '23514';
  END IF;
  IF p_payment_method = 'razorpay'::public.payment_method_type THEN
    RAISE EXCEPTION 'Online payment gateway integration is scheduled for Phase 3.' USING ERRCODE = '23514';
  END IF;
  IF p_payment_method = 'cod'::public.payment_method_type AND NOT v_settings.cod_enabled THEN
    RAISE EXCEPTION 'Cash on Delivery is currently disabled in store settings.' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_address
  FROM public.customer_addresses
  WHERE id = p_address_id AND user_id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Valid customer delivery address is required.' USING ERRCODE = '42501';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty.' USING ERRCODE = '22023';
  END IF;

  -- Lock inventory in sorted variant_id order to prevent deadlocks & verify prices/stock
  FOR v_item IN
    SELECT
      (elem->>'variant_id')::uuid AS variant_id,
      SUM((elem->>'quantity')::integer)::integer AS qty
    FROM jsonb_array_elements(p_items) elem
    GROUP BY (elem->>'variant_id')::uuid
    ORDER BY (elem->>'variant_id')::uuid
  LOOP
    IF v_item.qty IS NULL OR v_item.qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item quantity.' USING ERRCODE = '22023';
    END IF;

    SELECT
      pv.id AS variant_id,
      pv.sku,
      pv.size,
      pv.color,
      pv.mrp_override,
      pv.selling_price_override,
      pv.is_active AS variant_active,
      p.id AS product_id,
      p.name AS product_name,
      p.status AS product_status,
      p.mrp,
      p.selling_price,
      p.hsn_code,
      p.tax_class_id,
      b.name AS brand_name
    INTO v_variant
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    JOIN public.brands b ON b.id = p.brand_id
    WHERE pv.id = v_item.variant_id;

    IF NOT FOUND OR NOT v_variant.variant_active OR v_variant.product_status <> 'active' THEN
      RAISE EXCEPTION 'One or more selected footwear items are no longer available.' USING ERRCODE = '23514';
    END IF;

    SELECT i.id, i.quantity, i.low_stock_threshold
    INTO v_inv
    FROM public.inventory i
    WHERE i.variant_id = v_item.variant_id
    FOR UPDATE;

    IF NOT FOUND OR v_inv.quantity < v_item.qty THEN
      RAISE EXCEPTION 'Insufficient stock for SKU % (available: %).', v_variant.sku, COALESCE(v_inv.quantity, 0)
        USING ERRCODE = '23514';
    END IF;

    v_unit_sell := COALESCE(v_variant.selling_price_override, v_variant.selling_price);
    v_subtotal := v_subtotal + (v_unit_sell * v_item.qty);
    v_item_count := v_item_count + 1;
  END LOOP;

  -- Validate coupon server-side if provided
  IF p_coupon_code IS NOT NULL AND length(trim(p_coupon_code)) > 0 THEN
    v_coupon_res := public.validate_coupon_for_cart(p_coupon_code, p_items);
    IF NOT COALESCE((v_coupon_res->>'valid')::boolean, false) THEN
      RAISE EXCEPTION '%', COALESCE(v_coupon_res->>'message', 'Invalid coupon.') USING ERRCODE = '23514';
    END IF;
    v_coupon_id := (v_coupon_res->>'coupon_id')::uuid;
    v_coupon_snapshot := v_coupon_res->>'code';
    v_discount := COALESCE((v_coupon_res->>'discount_amount')::numeric, 0);

    UPDATE public.coupons
    SET usage_count = usage_count + 1
    WHERE id = v_coupon_id
      AND (usage_limit IS NULL OR usage_count < usage_limit);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Coupon usage limit reached.' USING ERRCODE = '23514';
    END IF;
  END IF;

  -- Match shipping zone & rate
  SELECT sr.*
  INTO v_rate_row
  FROM public.shipping_rates sr
  JOIN public.shipping_zones sz ON sz.id = sr.zone_id
  WHERE sr.is_active = true
    AND sz.is_active = true
    AND (
      (cardinality(sz.states) = 0 AND cardinality(sz.pin_prefixes) = 0)
      OR lower(v_address.state) = ANY(SELECT lower(unnest(sz.states)))
      OR EXISTS (
        SELECT 1 FROM unnest(sz.pin_prefixes) pref
        WHERE v_address.postal_code LIKE pref || '%'
      )
    )
  ORDER BY cardinality(sz.pin_prefixes) DESC, cardinality(sz.states) DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active shipping rate covers your delivery state/PIN code.' USING ERRCODE = '23514';
  END IF;

  IF p_payment_method = 'cod'::public.payment_method_type AND NOT v_rate_row.cod_supported THEN
    RAISE EXCEPTION 'Cash on Delivery is not supported for your delivery zone.' USING ERRCODE = '23514';
  END IF;

  IF v_rate_row.free_shipping_threshold IS NOT NULL AND (v_subtotal - v_discount) >= v_rate_row.free_shipping_threshold THEN
    v_shipping := 0;
  ELSE
    v_shipping := COALESCE(v_rate_row.flat_rate, 0);
  END IF;

  IF p_payment_method = 'cod'::public.payment_method_type THEN
    v_shipping := v_shipping + COALESCE(v_rate_row.cod_fee, 0);
  END IF;

  v_is_intrastate := (
    v_settings.registered_state IS NOT NULL
    AND lower(trim(v_settings.registered_state)) = lower(trim(v_address.state))
  );

  v_order_number := 'SS-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.orders (
    order_number,
    user_id,
    fulfillment_status,
    payment_status,
    payment_method,
    currency,
    subtotal_amount,
    discount_amount,
    shipping_amount,
    tax_amount,
    total_amount,
    coupon_id,
    coupon_code_snapshot,
    shipping_address_snapshot,
    billing_address_snapshot,
    place_of_supply_state,
    customer_notes,
    idempotency_key
  )
  VALUES (
    v_order_number,
    v_user_id,
    'pending'::public.order_fulfillment_status,
    'cod_pending'::public.payment_status,
    p_payment_method,
    v_settings.currency,
    v_subtotal,
    v_discount,
    v_shipping,
    0,
    0,
    v_coupon_id,
    v_coupon_snapshot,
    jsonb_build_object(
      'recipient_name', v_address.recipient_name,
      'phone', v_address.phone,
      'line1', v_address.line1,
      'line2', v_address.line2,
      'city', v_address.city,
      'state', v_address.state,
      'state_code', v_address.state_code,
      'postal_code', v_address.postal_code,
      'country', v_address.country
    ),
    jsonb_build_object(
      'recipient_name', v_address.recipient_name,
      'phone', v_address.phone,
      'line1', v_address.line1,
      'line2', v_address.line2,
      'city', v_address.city,
      'state', v_address.state,
      'postal_code', v_address.postal_code,
      'country', v_address.country
    ),
    v_address.state,
    NULLIF(trim(COALESCE(p_customer_notes, '')), ''),
    NULLIF(trim(COALESCE(p_idempotency_key, '')), '')
  )
  RETURNING id INTO v_order_id;

  -- Insert immutable order items, calculate verified GST per line, deduct inventory & log movements
  v_remaining_disc := v_discount;
  FOR v_item IN
    SELECT
      (elem->>'variant_id')::uuid AS variant_id,
      SUM((elem->>'quantity')::integer)::integer AS qty
    FROM jsonb_array_elements(p_items) elem
    GROUP BY (elem->>'variant_id')::uuid
    ORDER BY (elem->>'variant_id')::uuid
  LOOP
    v_idx := v_idx + 1;

    SELECT
      pv.id AS variant_id,
      pv.sku,
      pv.size,
      pv.color,
      pv.mrp_override,
      pv.selling_price_override,
      p.id AS product_id,
      p.name AS product_name,
      p.mrp,
      p.selling_price,
      p.hsn_code,
      p.tax_class_id,
      b.name AS brand_name
    INTO v_variant
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    JOIN public.brands b ON b.id = p.brand_id
    WHERE pv.id = v_item.variant_id;

    SELECT tc.hsn_code AS class_hsn, tr.gst_rate, tr.cgst_rate, tr.sgst_rate, tr.igst_rate
    INTO v_tax_rate
    FROM public.tax_classes tc
    JOIN public.tax_rates tr ON tr.tax_class_id = tc.id
    WHERE tc.id = v_variant.tax_class_id
      AND tc.is_active = true
      AND tc.is_verified = true
      AND tr.is_active = true
      AND tr.is_verified = true
      AND tr.effective_from <= CURRENT_DATE
      AND (tr.effective_to IS NULL OR tr.effective_to >= CURRENT_DATE)
    ORDER BY tr.effective_from DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Verified GST tax classification is missing for %.', v_variant.product_name
        USING ERRCODE = '23514';
    END IF;

    v_unit_mrp := COALESCE(v_variant.mrp_override, v_variant.mrp);
    v_unit_sell := COALESCE(v_variant.selling_price_override, v_variant.selling_price);
    v_line_gross := ROUND(v_unit_sell * v_item.qty, 2);

    IF v_idx = v_item_count THEN
      v_line_disc := LEAST(v_remaining_disc, v_line_gross);
    ELSIF v_subtotal > 0 THEN
      v_line_disc := LEAST(ROUND(v_discount * (v_line_gross / v_subtotal), 2), v_line_gross);
    ELSE
      v_line_disc := 0;
    END IF;
    v_remaining_disc := GREATEST(0, v_remaining_disc - v_line_disc);

    v_line_taxable := GREATEST(0, v_line_gross - v_line_disc);
    IF v_is_intrastate THEN
      v_cgst := ROUND(v_line_taxable * (v_tax_rate.cgst_rate / 100.0), 2);
      v_sgst := ROUND(v_line_taxable * (v_tax_rate.sgst_rate / 100.0), 2);
      v_igst := 0;
    ELSE
      v_cgst := 0;
      v_sgst := 0;
      v_igst := ROUND(v_line_taxable * (v_tax_rate.igst_rate / 100.0), 2);
    END IF;
    v_line_tax := v_cgst + v_sgst + v_igst;
    v_line_total := v_line_taxable + v_line_tax;
    v_tax_total := v_tax_total + v_line_tax;

    INSERT INTO public.order_items (
      order_id, product_id, variant_id,
      product_name_snapshot, brand_name_snapshot, sku_snapshot,
      variant_description_snapshot, hsn_snapshot, quantity,
      mrp_snapshot, unit_price_snapshot, discount_amount,
      taxable_value, gst_rate_snapshot, cgst_amount, sgst_amount, igst_amount, tax_amount, line_total
    )
    VALUES (
      v_order_id, v_variant.product_id, v_variant.variant_id,
      v_variant.product_name, v_variant.brand_name, v_variant.sku,
      format('Size %s · %s', v_variant.size, v_variant.color),
      COALESCE(v_variant.hsn_code, v_tax_rate.class_hsn),
      v_item.qty, v_unit_mrp, v_unit_sell, v_line_disc,
      v_line_taxable, v_tax_rate.gst_rate, v_cgst, v_sgst, v_igst, v_line_tax, v_line_total
    );

    SELECT i.quantity, i.low_stock_threshold INTO v_inv
    FROM public.inventory i WHERE i.variant_id = v_item.variant_id;

    UPDATE public.inventory
    SET quantity = quantity - v_item.qty, updated_at = now()
    WHERE variant_id = v_item.variant_id;

    INSERT INTO public.stock_movements (
      variant_id, movement_type, quantity_delta, quantity_before, quantity_after,
      reason, source, reference_type, reference_id, actor_id
    )
    VALUES (
      v_item.variant_id, 'sale_deduction'::public.stock_movement_type, -v_item.qty,
      v_inv.quantity, v_inv.quantity - v_item.qty,
      format('Customer order %s', v_order_number), 'customer_checkout', 'order', v_order_id, v_user_id
    );
  END LOOP;

  v_grand_total := GREATEST(0, v_subtotal - v_discount) + v_shipping + v_tax_total;

  UPDATE public.orders
  SET tax_amount = v_tax_total,
      total_amount = v_grand_total
  WHERE id = v_order_id;

  INSERT INTO public.payments (order_id, method, gateway, amount, currency, status)
  VALUES (
    v_order_id,
    p_payment_method,
    'cod',
    v_grand_total,
    v_settings.currency,
    'cod_pending'::public.payment_status
  );

  INSERT INTO public.admin_notifications (title, message, severity, entity_type, entity_id)
  VALUES (
    'New Customer Order',
    format('Order %s placed (%s) for INR %s.', v_order_number, p_payment_method::text, to_char(v_grand_total, 'FM999999990.00')),
    'info',
    'order',
    v_order_id
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'total_amount', v_grand_total,
    'fulfillment_status', 'pending',
    'payment_status', 'cod_pending'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_customer_order(jsonb, uuid, public.payment_method_type, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_customer_order(jsonb, uuid, public.payment_method_type, text, text, text) TO authenticated, service_role;

-- ============================================================================
-- SECTION 7: VERIFICATION QUERIES
-- ============================================================================
SELECT tablename, policyname, roles, cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND policyname LIKE '%_public_%'
ORDER BY tablename, policyname;

SELECT routine_name, security_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'get_public_variant_availability',
    'get_public_store_config',
    'get_best_selling_product_ids',
    'get_public_active_offers',
    'validate_coupon_for_cart',
    'create_customer_order'
  )
ORDER BY routine_name;
