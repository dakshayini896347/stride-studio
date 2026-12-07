-- ============================================================================
-- STRIDE STUDIO — PHASE 5B: COLLEGE DEMO TAX MODE MIGRATION
-- File: phase5b_college_demo_tax_mode_migration.sql
-- ============================================================================
--
-- PURPOSE:
--   Adds an explicit Admin-only `demo_tax_mode` toggle (default false) to
--   `public.store_settings` and `is_demo_tax` snapshot flag to `public.orders`
--   so STRIDE STUDIO can run college project checkout & Razorpay Test Mode
--   demonstrations with 0% tax without fabricating GSTINs, legal entities, or
--   verified GST invoices.
--
-- PREREQUISITES:
--   - database_setup.sql, phase2_storefront_migration.sql,
--     phase3_staff_management_migration.sql, and
--     phase5_razorpay_payment_migration.sql must already be applied.
--   - Do NOT execute automatically; review and execute manually in Supabase
--     SQL Editor after taking a backup.
--
-- SECURITY & DATA PRESERVATION:
--   - `demo_tax_mode` defaults to `false`.
--   - Only Admins (`public.is_admin()`) may modify `public.store_settings`.
--   - Does NOT modify `razorpay_enabled` (Test Mode) or `cod_enabled` (COD).
--   - Preserves all existing verified GST calculations verbatim when
--     `demo_tax_mode = false`.
--   - Preserves all existing users, staff, products, inventory, shipping,
--     orders, and payments untouched.
-- ============================================================================

BEGIN;

-- ============================================================================
-- SECTION 1: SCHEMA EXTENSIONS (NON-DESTRUCTIVE & IDEMPOTENT)
-- ============================================================================

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS demo_tax_mode boolean NOT NULL DEFAULT false;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS is_demo_tax boolean NOT NULL DEFAULT false;

-- ============================================================================
-- SECTION 2: UPDATE `get_public_store_config()` TO EXPOSE `demo_tax_mode`
-- ============================================================================
-- Retains every existing Phase 2 & Phase 5A JSON key without renaming/removing.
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
    'demo_tax_mode', ss.demo_tax_mode,
    'shipping_configured', ss.shipping_configured,
    'cod_enabled', ss.cod_enabled,
    'razorpay_enabled', ss.razorpay_enabled,
    'registered_state', CASE WHEN ss.tax_configured AND NOT ss.demo_tax_mode THEN ss.registered_state ELSE NULL END,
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

-- ============================================================================
-- SECTION 3: UPDATE `create_customer_order()` FOR COLLEGE DEMO 0% TAX PATH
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
  v_is_demo_tax boolean := false;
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
  v_gst_rate_snap numeric(5,2);
  v_hsn_snap text;
  v_line_total numeric(12,2);
  v_item_count integer := 0;
  v_idx integer := 0;
  v_initial_payment_status public.payment_status;
  v_gateway_name text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
  IF NOT FOUND OR NOT v_profile.is_active THEN
    RAISE EXCEPTION 'Active account profile required.' USING ERRCODE = '42501';
  END IF;

  -- Idempotent retry guard (preserves same order across duplicate submits/retries)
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
        'currency', v_existing_order.currency,
        'fulfillment_status', v_existing_order.fulfillment_status,
        'payment_status', v_existing_order.payment_status,
        'payment_method', v_existing_order.payment_method,
        'is_demo_tax', v_existing_order.is_demo_tax,
        'idempotent_replay', true
      );
    END IF;
  END IF;

  SELECT * INTO v_settings FROM public.store_settings WHERE id = 1;
  IF NOT v_settings.shipping_configured THEN
    RAISE EXCEPTION 'Shipping configuration is incomplete; order placement is disabled until shipping rules are verified.' USING ERRCODE = '23514';
  END IF;

  v_is_demo_tax := COALESCE(v_settings.demo_tax_mode, false);

  IF NOT v_is_demo_tax AND NOT v_settings.tax_configured THEN
    RAISE EXCEPTION 'Tax configuration is incomplete; order placement is disabled until verified GST rules are active.' USING ERRCODE = '23514';
  END IF;

  IF p_payment_method = 'razorpay'::public.payment_method_type AND NOT v_settings.razorpay_enabled THEN
    RAISE EXCEPTION 'Razorpay online payment is currently disabled in store settings.' USING ERRCODE = '23514';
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

  -- Validate & reserve coupon server-side if provided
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

  -- Preserve COD fee exclusively for COD orders; never add COD fee to Razorpay orders
  IF p_payment_method = 'cod'::public.payment_method_type THEN
    v_shipping := v_shipping + COALESCE(v_rate_row.cod_fee, 0);
    v_initial_payment_status := 'cod_pending'::public.payment_status;
    v_gateway_name := 'cod';
  ELSE
    v_initial_payment_status := 'pending'::public.payment_status;
    v_gateway_name := 'razorpay';
  END IF;

  v_is_intrastate := (
    NOT v_is_demo_tax
    AND v_settings.registered_state IS NOT NULL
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
    idempotency_key,
    payment_expires_at,
    is_demo_tax
  )
  VALUES (
    v_order_number,
    v_user_id,
    'pending'::public.order_fulfillment_status,
    v_initial_payment_status,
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
    NULLIF(trim(COALESCE(p_idempotency_key, '')), ''),
    CASE
      WHEN p_payment_method = 'razorpay'::public.payment_method_type
        THEN now() + interval '20 minutes'
      ELSE NULL
    END,
    v_is_demo_tax
  )
  RETURNING id INTO v_order_id;

  -- Insert immutable order items, calculate verified GST OR 0% College Demo tax per line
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

    IF v_is_demo_tax THEN
      v_gst_rate_snap := 0;
      v_hsn_snap := NULL;
      v_cgst := 0;
      v_sgst := 0;
      v_igst := 0;
    ELSE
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

      v_gst_rate_snap := v_tax_rate.gst_rate;
      v_hsn_snap := COALESCE(v_variant.hsn_code, v_tax_rate.class_hsn);

      IF v_is_intrastate THEN
        v_cgst := ROUND(v_line_taxable * (v_tax_rate.cgst_rate / 100.0), 2);
        v_sgst := ROUND(v_line_taxable * (v_tax_rate.sgst_rate / 100.0), 2);
        v_igst := 0;
      ELSE
        v_cgst := 0;
        v_sgst := 0;
        v_igst := ROUND(v_line_taxable * (v_tax_rate.igst_rate / 100.0), 2);
      END IF;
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
      v_hsn_snap,
      v_item.qty, v_unit_mrp, v_unit_sell, v_line_disc,
      v_line_taxable, v_gst_rate_snap, v_cgst, v_sgst, v_igst, v_line_tax, v_line_total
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
    v_gateway_name,
    v_grand_total,
    v_settings.currency,
    v_initial_payment_status
  );

  -- COD notifies admin right away; Razorpay notifies admin upon server-verified payment capture
  IF p_payment_method = 'cod'::public.payment_method_type THEN
    INSERT INTO public.admin_notifications (title, message, severity, entity_type, entity_id)
    VALUES (
      'New Customer Order',
      format('Order %s placed (cod) for INR %s.', v_order_number, to_char(v_grand_total, 'FM999999990.00')),
      'info',
      'order',
      v_order_id
    );
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'total_amount', v_grand_total,
    'currency', v_settings.currency,
    'fulfillment_status', 'pending',
    'payment_status', v_initial_payment_status,
    'payment_method', p_payment_method,
    'is_demo_tax', v_is_demo_tax
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_customer_order(jsonb, uuid, public.payment_method_type, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_customer_order(jsonb, uuid, public.payment_method_type, text, text, text) TO authenticated, service_role;

COMMIT;

-- ============================================================================
-- SECTION 4: POST-EXECUTION VALIDATION QUERIES (READ-ONLY)
-- ============================================================================
-- SELECT table_name, column_name, data_type, column_default
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND (
--     (table_name = 'store_settings' AND column_name = 'demo_tax_mode')
--     OR (table_name = 'orders' AND column_name = 'is_demo_tax')
--   )
-- ORDER BY table_name, column_name;
--
-- SELECT public.get_public_store_config()->>'demo_tax_mode' AS demo_tax_mode;
