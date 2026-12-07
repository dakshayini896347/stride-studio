-- ============================================================================
-- STRIDE STUDIO — PHASE 5A: RAZORPAY TEST MODE PAYMENT DATABASE MIGRATION
-- File: phase5_razorpay_payment_migration.sql
-- ============================================================================
--
-- PURPOSE:
--   Prepares the STRIDE STUDIO PostgreSQL schema, store settings, RLS rules,
--   webhook deduplication, and server-authoritative RPCs for Razorpay Test Mode
--   while preserving existing COD checkout, inventory locks, coupon integrity,
--   and Admin / Staff / Customer RBAC boundaries.
--
-- PREREQUISITES:
--   - database_setup.sql, phase2_storefront_migration.sql, and
--     phase3_staff_management_migration.sql must already be applied.
--   - Do NOT execute without project-owner approval in Supabase SQL Editor.
--
-- SECURITY GUARANTEES:
--   - No Razorpay Key Secret or Webhook Secret is stored in PostgreSQL.
--   - Customers cannot directly update `orders.payment_status` or `payments`.
--   - Payment capture, failure, restock, and webhook RPCs are strictly granted
--     ONLY to `service_role` (invoked by verified Supabase Edge Functions).
--   - All inventory deductions/restocks remain append-only audited in
--     `public.stock_movements`.
-- ============================================================================

BEGIN;

-- ============================================================================
-- SECTION 1: SCHEMA EXTENSIONS (IDEMPOTENT & NON-DESTRUCTIVE)
-- ============================================================================

-- 1A. Public toggle in store_settings for Razorpay Test Mode (no secrets in DB)
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS razorpay_enabled boolean NOT NULL DEFAULT false;

-- 1B. Audit timestamps, expiry window, partial-refund & failure tracking on orders and payments
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_failure_reason text,
  ADD COLUMN IF NOT EXISTS refunded_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  ADD COLUMN IF NOT EXISTS refund_status text NOT NULL DEFAULT 'none' CHECK (refund_status IN ('none', 'partial', 'full'));

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS attempt_number integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS gateway_signature text,
  ADD COLUMN IF NOT EXISTS failure_reason text,
  ADD COLUMN IF NOT EXISTS failed_at timestamptz,
  ADD COLUMN IF NOT EXISTS refunded_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  ADD COLUMN IF NOT EXISTS refund_status text NOT NULL DEFAULT 'none' CHECK (refund_status IN ('none', 'partial', 'full'));

-- 1C. Duplicate & replay protection on Razorpay gateway IDs
CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_gateway_order_id
  ON public.payments (gateway, gateway_order_id)
  WHERE gateway_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_gateway_payment_id
  ON public.payments (gateway, gateway_payment_id)
  WHERE gateway_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_order_created
  ON public.payments (order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_unpaid_razorpay_expiry
  ON public.orders (payment_expires_at)
  WHERE payment_method = 'razorpay'::public.payment_method_type
    AND payment_status IN ('pending'::public.payment_status, 'failed'::public.payment_status)
    AND fulfillment_status = 'pending'::public.order_fulfillment_status;

-- 1D. Webhook event deduplication table (server/admin audit only)
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gateway text NOT NULL DEFAULT 'razorpay',
  event_id text NOT NULL,
  event_type text NOT NULL,
  gateway_order_id text,
  gateway_payment_id text,
  order_id uuid REFERENCES public.orders(id) ON DELETE RESTRICT,
  signature_verified boolean NOT NULL DEFAULT true,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_payment_webhook_events_gateway_event UNIQUE (gateway, event_id)
);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_order
  ON public.payment_webhook_events (order_id, processed_at DESC);

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.payment_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.payment_webhook_events TO authenticated;
GRANT ALL ON public.payment_webhook_events TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'payment_webhook_events'
      AND policyname = 'payment_webhook_events_admin_select'
  ) THEN
    CREATE POLICY "payment_webhook_events_admin_select"
      ON public.payment_webhook_events
      FOR SELECT TO authenticated
      USING (public.is_admin());
  END IF;
END $$;

-- ============================================================================
-- SECTION 2: UPDATE PUBLIC STORE CONFIG RPC (EXPOSE `razorpay_enabled`)
-- ============================================================================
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
    'razorpay_enabled', ss.razorpay_enabled,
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

-- ============================================================================
-- SECTION 3: UPDATE `create_customer_order` FOR COD + RAZORPAY PENDING FLOW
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
    idempotency_key,
    payment_expires_at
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
    END
  )
  RETURNING id INTO v_order_id;

  -- Insert immutable order items, calculate verified GST per line, reserve inventory & log movements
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
    'payment_method', p_payment_method
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_customer_order(jsonb, uuid, public.payment_method_type, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_customer_order(jsonb, uuid, public.payment_method_type, text, text, text) TO authenticated, service_role;

-- ============================================================================
-- SECTION 4: SERVICE-ROLE-ONLY RAZORPAY PAYMENT TRANSITION & RESTOCK RPCS
-- ============================================================================

-- 4A. Attach or reuse Razorpay gateway_order_id for an unpaid Razorpay order
CREATE OR REPLACE FUNCTION public.attach_razorpay_gateway_order(
  p_order_id uuid,
  p_gateway_order_id text,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_clean_gw_order text := NULLIF(trim(COALESCE(p_gateway_order_id, '')), '');
  v_next_attempt integer := 1;
BEGIN
  IF v_clean_gw_order IS NULL THEN
    RAISE EXCEPTION 'p_gateway_order_id is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.' USING ERRCODE = '22023';
  END IF;

  IF v_order.payment_method <> 'razorpay'::public.payment_method_type THEN
    RAISE EXCEPTION 'Order is not a Razorpay order.' USING ERRCODE = '23514';
  END IF;

  IF v_order.payment_status IN ('captured'::public.payment_status, 'refunded'::public.payment_status) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'already_paid', true,
      'order_id', v_order.id,
      'payment_status', v_order.payment_status
    );
  END IF;

  IF v_order.fulfillment_status = 'cancelled'::public.order_fulfillment_status THEN
    RAISE EXCEPTION 'Cancelled order cannot attach a new Razorpay order.' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE order_id = v_order.id
    AND gateway = 'razorpay'
    AND gateway_order_id = v_clean_gw_order
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.orders
    SET payment_status = CASE
          WHEN payment_status = 'failed'::public.payment_status THEN 'pending'::public.payment_status
          ELSE payment_status
        END,
        payment_failure_reason = NULL,
        payment_expires_at = GREATEST(COALESCE(payment_expires_at, now()), now() + interval '20 minutes'),
        updated_at = now()
    WHERE id = v_order.id;

    RETURN jsonb_build_object(
      'ok', true,
      'reused', true,
      'attempt_number', v_payment.attempt_number,
      'order_id', v_order.id,
      'gateway_order_id', v_payment.gateway_order_id
    );
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE order_id = v_order.id
    AND gateway = 'razorpay'
    AND gateway_order_id IS NULL
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.payments
    SET gateway_order_id = v_clean_gw_order,
        status = 'pending'::public.payment_status,
        metadata = COALESCE(metadata, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb),
        updated_at = now()
    WHERE id = v_payment.id;
    v_next_attempt := COALESCE(v_payment.attempt_number, 1);
  ELSE
    SELECT COALESCE(MAX(attempt_number), 0) + 1 INTO v_next_attempt
    FROM public.payments
    WHERE order_id = v_order.id
      AND gateway = 'razorpay';

    INSERT INTO public.payments (
      order_id, method, gateway, attempt_number, gateway_order_id, amount, currency, status, metadata
    )
    VALUES (
      v_order.id,
      'razorpay'::public.payment_method_type,
      'razorpay',
      v_next_attempt,
      v_clean_gw_order,
      v_order.total_amount,
      v_order.currency,
      'pending'::public.payment_status,
      COALESCE(p_metadata, '{}'::jsonb)
    );
  END IF;

  UPDATE public.orders
  SET payment_status = CASE
        WHEN payment_status = 'failed'::public.payment_status THEN 'pending'::public.payment_status
        ELSE payment_status
      END,
      payment_failure_reason = NULL,
      payment_expires_at = GREATEST(COALESCE(payment_expires_at, now()), now() + interval '20 minutes'),
      updated_at = now()
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'ok', true,
    'reused', false,
    'attempt_number', v_next_attempt,
    'order_id', v_order.id,
    'gateway_order_id', v_clean_gw_order
  );
END;
$$;

REVOKE ALL ON FUNCTION public.attach_razorpay_gateway_order(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_razorpay_gateway_order(uuid, text, jsonb) TO service_role;

-- 4B. Atomically record server-verified Razorpay payment capture (verify endpoint or webhook)
CREATE OR REPLACE FUNCTION public.record_razorpay_payment_capture(
  p_order_id uuid DEFAULT NULL,
  p_gateway_order_id text DEFAULT NULL,
  p_gateway_payment_id text DEFAULT NULL,
  p_gateway_signature text DEFAULT NULL,
  p_method_detail text DEFAULT NULL,
  p_captured_amount numeric DEFAULT NULL,
  p_webhook_event_id text DEFAULT NULL,
  p_source text DEFAULT 'verify_edge_fn',
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_target_order_id uuid := p_order_id;
  v_gw_order_owner uuid;
  v_gw_payment_owner uuid;
  v_webhook_row_id uuid;
  v_clean_gw_order text := NULLIF(trim(COALESCE(p_gateway_order_id, '')), '');
  v_clean_gw_payment text := NULLIF(trim(COALESCE(p_gateway_payment_id, '')), '');
  v_clean_event_id text := NULLIF(trim(COALESCE(p_webhook_event_id, '')), '');
  v_late_after_cancel boolean := false;
  v_existing_same_payment boolean := false;
  v_prior_failed jsonb := '[]'::jsonb;
BEGIN
  IF v_clean_gw_payment IS NULL THEN
    RAISE EXCEPTION 'p_gateway_payment_id is required to capture payment.' USING ERRCODE = '22023';
  END IF;

  IF v_clean_gw_order IS NULL THEN
    RAISE EXCEPTION 'p_gateway_order_id is required to capture Razorpay payment.' USING ERRCODE = '22023';
  END IF;

  IF p_captured_amount IS NULL OR p_captured_amount <= 0 THEN
    RAISE EXCEPTION 'Valid positive p_captured_amount is required to capture payment.' USING ERRCODE = '22023';
  END IF;

  SELECT p.order_id INTO v_gw_order_owner
  FROM public.payments p
  WHERE p.gateway = 'razorpay'
    AND p.gateway_order_id = v_clean_gw_order
  LIMIT 1;

  IF v_gw_order_owner IS NULL THEN
    RAISE EXCEPTION 'Unregistered Razorpay gateway_order_id % cannot be captured.', v_clean_gw_order USING ERRCODE = '23514';
  END IF;

  IF v_target_order_id IS NULL THEN
    v_target_order_id := v_gw_order_owner;
  ELSIF v_gw_order_owner <> v_target_order_id THEN
    RAISE EXCEPTION 'Razorpay gateway_order_id % belongs to a different order.', v_clean_gw_order USING ERRCODE = '23514';
  END IF;

  SELECT p.order_id INTO v_gw_payment_owner
  FROM public.payments p
  WHERE p.gateway = 'razorpay'
    AND p.gateway_payment_id = v_clean_gw_payment
  LIMIT 1;

  IF v_gw_payment_owner IS NOT NULL AND v_gw_payment_owner <> v_target_order_id THEN
    RAISE EXCEPTION 'Razorpay gateway_payment_id % belongs to a different order.', v_clean_gw_payment USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_target_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.' USING ERRCODE = '22023';
  END IF;

  IF v_order.payment_method <> 'razorpay'::public.payment_method_type THEN
    RAISE EXCEPTION 'Cannot capture Razorpay payment on a non-Razorpay order.' USING ERRCODE = '23514';
  END IF;

  IF abs(p_captured_amount - v_order.total_amount) > 0.01 THEN
    RAISE EXCEPTION 'Captured amount % does not match order total %.', p_captured_amount, v_order.total_amount USING ERRCODE = '23514';
  END IF;

  -- Atomic webhook deduplication inside the same transaction so errors roll back cleanly
  IF v_clean_event_id IS NOT NULL THEN
    INSERT INTO public.payment_webhook_events (
      gateway, event_id, event_type, gateway_order_id, gateway_payment_id, order_id, payload
    )
    VALUES (
      'razorpay',
      v_clean_event_id,
      'payment.captured',
      v_clean_gw_order,
      v_clean_gw_payment,
      v_order.id,
      COALESCE(p_metadata, '{}'::jsonb)
    )
    ON CONFLICT (gateway, event_id) DO NOTHING
    RETURNING id INTO v_webhook_row_id;

    IF v_webhook_row_id IS NULL THEN
      RETURN jsonb_build_object(
        'ok', true,
        'duplicate_webhook', true,
        'already_captured', (v_order.payment_status IN ('captured'::public.payment_status, 'refunded'::public.payment_status)),
        'event_id', v_clean_event_id,
        'order_id', v_order.id,
        'order_number', v_order.order_number,
        'payment_status', v_order.payment_status,
        'fulfillment_status', v_order.fulfillment_status
      );
    END IF;
  END IF;

  -- Idempotent replay & duplicate-payment conflict detection
  IF v_order.payment_status IN ('captured'::public.payment_status, 'refunded'::public.payment_status) THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.payments p
      WHERE p.order_id = v_order.id
        AND p.gateway = 'razorpay'
        AND p.status IN ('captured'::public.payment_status, 'refunded'::public.payment_status)
        AND p.gateway_payment_id = v_clean_gw_payment
    ) INTO v_existing_same_payment;

    IF NOT v_existing_same_payment THEN
      INSERT INTO public.admin_notifications (title, message, severity, entity_type, entity_id)
      VALUES (
        'Duplicate Razorpay Payment Detected',
        format('Second payment %s (gateway order %s) arrived for already paid order %s. Investigate refund if double-charged.',
          v_clean_gw_payment, v_clean_gw_order, v_order.order_number),
        'critical',
        'order',
        v_order.id
      );
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'already_captured', true,
      'duplicate_payment_conflict', NOT v_existing_same_payment,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'payment_status', v_order.payment_status,
      'fulfillment_status', v_order.fulfillment_status
    );
  END IF;

  -- Strict lookup: capture MUST match a previously registered gateway_order_id on this order
  SELECT * INTO v_payment
  FROM public.payments
  WHERE order_id = v_order.id
    AND gateway = 'razorpay'
    AND gateway_order_id = v_clean_gw_order
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registered Razorpay payment record for gateway_order_id % not found on order %.', v_clean_gw_order, v_order.order_number USING ERRCODE = '23514';
  END IF;

  IF abs(p_captured_amount - v_payment.amount) > 0.01 THEN
    RAISE EXCEPTION 'Captured amount % does not match registered payment amount %.', p_captured_amount, v_payment.amount USING ERRCODE = '23514';
  END IF;

  IF v_payment.status IN ('captured'::public.payment_status, 'refunded'::public.payment_status)
     AND v_payment.gateway_payment_id IS NOT NULL
     AND v_payment.gateway_payment_id <> v_clean_gw_payment THEN
    RAISE EXCEPTION 'Payment row already captured with a different gateway_payment_id.' USING ERRCODE = '23514';
  END IF;

  IF v_payment.gateway_payment_id IS NOT NULL
     AND v_payment.gateway_payment_id <> v_clean_gw_payment THEN
    v_prior_failed := COALESCE(v_payment.metadata->'prior_failed_payment_ids', '[]'::jsonb) || to_jsonb(v_payment.gateway_payment_id);
  ELSE
    v_prior_failed := COALESCE(v_payment.metadata->'prior_failed_payment_ids', '[]'::jsonb);
  END IF;

  UPDATE public.payments
  SET gateway_payment_id = v_clean_gw_payment,
      gateway_signature = COALESCE(NULLIF(trim(COALESCE(p_gateway_signature, '')), ''), gateway_signature),
      method_detail = COALESCE(NULLIF(trim(COALESCE(p_method_detail, '')), ''), method_detail),
      status = 'captured'::public.payment_status,
      verified_at = COALESCE(verified_at, now()),
      failure_reason = NULL,
      failed_at = NULL,
      metadata = COALESCE(metadata, '{}'::jsonb)
        || jsonb_build_object('capture_source', p_source, 'prior_failed_payment_ids', v_prior_failed)
        || COALESCE(p_metadata, '{}'::jsonb),
      updated_at = now()
  WHERE id = v_payment.id;

  -- Guard: if order was already cancelled/restocked before a delayed capture webhook arrived,
  -- record captured funds and raise a critical admin alert without silently un-cancelling stock.
  v_late_after_cancel := (v_order.fulfillment_status = 'cancelled'::public.order_fulfillment_status);

  UPDATE public.orders
  SET payment_status = 'captured'::public.payment_status,
      fulfillment_status = CASE
        WHEN fulfillment_status = 'pending'::public.order_fulfillment_status
          THEN 'confirmed'::public.order_fulfillment_status
        ELSE fulfillment_status
      END,
      paid_at = COALESCE(paid_at, now()),
      payment_failure_reason = NULL,
      payment_expires_at = NULL,
      updated_at = now()
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  IF v_late_after_cancel THEN
    INSERT INTO public.admin_notifications (title, message, severity, entity_type, entity_id)
    VALUES (
      'Late Razorpay Capture on Cancelled Order',
      format('Payment %s captured for cancelled order %s (INR %s). Review stock or issue refund.',
        v_clean_gw_payment, v_order.order_number, to_char(v_order.total_amount, 'FM999999990.00')),
      'critical',
      'order',
      v_order.id
    );
  ELSE
    INSERT INTO public.admin_notifications (title, message, severity, entity_type, entity_id)
    VALUES (
      'New Paid Customer Order (Razorpay)',
      format('Order %s paid via Razorpay (%s) for INR %s.',
        v_order.order_number, v_clean_gw_payment, to_char(v_order.total_amount, 'FM999999990.00')),
      'info',
      'order',
      v_order.id
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'already_captured', false,
    'duplicate_payment_conflict', false,
    'late_after_cancel', v_late_after_cancel,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'payment_status', v_order.payment_status,
    'fulfillment_status', v_order.fulfillment_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_razorpay_payment_capture(uuid, text, text, text, text, numeric, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_razorpay_payment_capture(uuid, text, text, text, text, numeric, text, text, jsonb) TO service_role;

-- 4C. Record failed / cancelled Razorpay payment and safely restock + release coupon once
CREATE OR REPLACE FUNCTION public.record_razorpay_payment_failure(
  p_order_id uuid DEFAULT NULL,
  p_gateway_order_id text DEFAULT NULL,
  p_gateway_payment_id text DEFAULT NULL,
  p_failure_reason text DEFAULT NULL,
  p_cancel_and_restore boolean DEFAULT false,
  p_allow_pre_gateway_cancel boolean DEFAULT false,
  p_require_expired boolean DEFAULT false,
  p_webhook_event_id text DEFAULT NULL,
  p_source text DEFAULT 'verify_edge_fn',
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_target_order_id uuid := p_order_id;
  v_gw_order_owner uuid;
  v_gw_payment_owner uuid;
  v_webhook_row_id uuid;
  v_clean_gw_order text := NULLIF(trim(COALESCE(p_gateway_order_id, '')), '');
  v_clean_gw_payment text := NULLIF(trim(COALESCE(p_gateway_payment_id, '')), '');
  v_clean_event_id text := NULLIF(trim(COALESCE(p_webhook_event_id, '')), '');
  v_clean_reason text := COALESCE(NULLIF(trim(COALESCE(p_failure_reason, '')), ''), 'Payment failed or cancelled by customer.');
  v_item record;
  v_inv record;
  v_restored boolean := false;
  v_has_newer_or_paid_attempt boolean := false;
BEGIN
  IF v_clean_gw_order IS NOT NULL THEN
    SELECT p.order_id INTO v_gw_order_owner
    FROM public.payments p
    WHERE p.gateway = 'razorpay'
      AND p.gateway_order_id = v_clean_gw_order
    LIMIT 1;

    IF v_target_order_id IS NULL THEN
      v_target_order_id := v_gw_order_owner;
    ELSIF v_gw_order_owner IS NOT NULL AND v_gw_order_owner <> v_target_order_id THEN
      RAISE EXCEPTION 'Razorpay gateway_order_id % belongs to a different order.', v_clean_gw_order USING ERRCODE = '23514';
    END IF;
  END IF;

  IF v_clean_gw_payment IS NOT NULL THEN
    SELECT p.order_id INTO v_gw_payment_owner
    FROM public.payments p
    WHERE p.gateway = 'razorpay'
      AND p.gateway_payment_id = v_clean_gw_payment
    LIMIT 1;

    IF v_gw_payment_owner IS NOT NULL AND v_target_order_id IS NOT NULL AND v_gw_payment_owner <> v_target_order_id THEN
      RAISE EXCEPTION 'Razorpay gateway_payment_id % belongs to a different order.', v_clean_gw_payment USING ERRCODE = '23514';
    END IF;
  END IF;

  IF v_target_order_id IS NULL THEN
    RAISE EXCEPTION 'Unable to resolve target order for failure/cancellation.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_target_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.' USING ERRCODE = '22023';
  END IF;

  IF v_order.payment_method <> 'razorpay'::public.payment_method_type THEN
    RAISE EXCEPTION 'Cannot record Razorpay failure on a non-Razorpay order.' USING ERRCODE = '23514';
  END IF;

  -- Atomic webhook deduplication inside the same transaction so errors roll back cleanly
  IF v_clean_event_id IS NOT NULL THEN
    INSERT INTO public.payment_webhook_events (
      gateway, event_id, event_type, gateway_order_id, gateway_payment_id, order_id, payload
    )
    VALUES (
      'razorpay',
      v_clean_event_id,
      'payment.failed',
      v_clean_gw_order,
      v_clean_gw_payment,
      v_order.id,
      COALESCE(p_metadata, '{}'::jsonb)
    )
    ON CONFLICT (gateway, event_id) DO NOTHING
    RETURNING id INTO v_webhook_row_id;

    IF v_webhook_row_id IS NULL THEN
      RETURN jsonb_build_object(
        'ok', true,
        'duplicate_webhook', true,
        'ignored_already_paid', (v_order.payment_status IN ('captured'::public.payment_status, 'authorized'::public.payment_status, 'refunded'::public.payment_status)),
        'restored', false,
        'event_id', v_clean_event_id,
        'order_id', v_order.id,
        'order_number', v_order.order_number,
        'payment_status', v_order.payment_status,
        'fulfillment_status', v_order.fulfillment_status
      );
    END IF;
  END IF;

  -- Expiry race protection: if customer just retried and extended payment_expires_at, do not cancel
  IF p_require_expired AND (v_order.payment_expires_at IS NULL OR v_order.payment_expires_at > now()) THEN
    RETURN jsonb_build_object(
      'ok', true,
      'skipped_not_expired', true,
      'ignored_already_paid', false,
      'restored', false,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'payment_status', v_order.payment_status,
      'fulfillment_status', v_order.fulfillment_status
    );
  END IF;

  -- Non-downgrade protection: never fail or restock an already paid/refunded/fulfilled order
  IF v_order.payment_status IN ('captured'::public.payment_status, 'authorized'::public.payment_status, 'refunded'::public.payment_status)
     OR v_order.fulfillment_status IN (
       'confirmed'::public.order_fulfillment_status,
       'processing'::public.order_fulfillment_status,
       'ready_to_ship'::public.order_fulfillment_status,
       'shipped'::public.order_fulfillment_status,
       'delivered'::public.order_fulfillment_status,
       'refunded'::public.order_fulfillment_status
     ) THEN
    RETURN jsonb_build_object(
      'ok', true,
      'ignored_already_paid', true,
      'restored', false,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'payment_status', v_order.payment_status,
      'fulfillment_status', v_order.fulfillment_status
    );
  END IF;

  -- Require an exact matching payment record (or explicit pre-gateway-order cancel on an unattached row)
  IF v_clean_gw_order IS NOT NULL THEN
    SELECT * INTO v_payment
    FROM public.payments
    WHERE order_id = v_order.id
      AND gateway = 'razorpay'
      AND gateway_order_id = v_clean_gw_order
    ORDER BY attempt_number DESC, created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Matching Razorpay payment record for gateway_order_id % not found on order %.', v_clean_gw_order, v_order.order_number USING ERRCODE = '23514';
    END IF;
  ELSE
    IF NOT p_allow_pre_gateway_cancel THEN
      RAISE EXCEPTION 'p_gateway_order_id is required unless p_allow_pre_gateway_cancel is true.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_payment
    FROM public.payments
    WHERE order_id = v_order.id
      AND gateway = 'razorpay'
      AND gateway_order_id IS NULL
    ORDER BY attempt_number DESC, created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Pre-gateway cancellation rejected: no unattached Razorpay payment record found on order %.', v_order.order_number USING ERRCODE = '23514';
    END IF;
  END IF;

  IF v_payment.status IN ('captured'::public.payment_status, 'authorized'::public.payment_status, 'refunded'::public.payment_status) THEN
    RETURN jsonb_build_object(
      'ok', true,
      'ignored_already_paid', true,
      'restored', false,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'payment_status', v_order.payment_status,
      'fulfillment_status', v_order.fulfillment_status
    );
  END IF;

  UPDATE public.payments
  SET gateway_payment_id = COALESCE(gateway_payment_id, v_clean_gw_payment),
      status = 'failed'::public.payment_status,
      failure_reason = v_clean_reason,
      failed_at = COALESCE(failed_at, now()),
      metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('failure_source', p_source) || COALESCE(p_metadata, '{}'::jsonb),
      updated_at = now()
  WHERE id = v_payment.id;

  -- Guard: if a newer or already-paid Razorpay attempt exists on this order, do not downgrade or restock it
  SELECT EXISTS (
    SELECT 1
    FROM public.payments p
    WHERE p.order_id = v_order.id
      AND p.gateway = 'razorpay'
      AND p.id <> v_payment.id
      AND (
        p.status IN ('captured'::public.payment_status, 'authorized'::public.payment_status, 'refunded'::public.payment_status)
        OR (
          p.gateway_order_id IS NOT NULL
          AND (
            p.attempt_number > v_payment.attempt_number
            OR (p.attempt_number = v_payment.attempt_number AND p.created_at > v_payment.created_at)
          )
        )
      )
  ) INTO v_has_newer_or_paid_attempt;

  IF v_has_newer_or_paid_attempt THEN
    RETURN jsonb_build_object(
      'ok', true,
      'ignored_already_paid', false,
      'stale_attempt_ignored', true,
      'restored', false,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'payment_status', v_order.payment_status,
      'fulfillment_status', v_order.fulfillment_status
    );
  END IF;

  UPDATE public.orders
  SET payment_status = 'failed'::public.payment_status,
      payment_failure_reason = v_clean_reason,
      updated_at = now()
  WHERE id = v_order.id;

  -- Restore inventory & coupon usage strictly ONCE when transitioning pending -> cancelled
  IF p_cancel_and_restore AND v_order.fulfillment_status = 'pending'::public.order_fulfillment_status THEN
    FOR v_item IN
      SELECT oi.variant_id, SUM(oi.quantity)::integer AS qty
      FROM public.order_items oi
      WHERE oi.order_id = v_order.id
      GROUP BY oi.variant_id
      ORDER BY oi.variant_id
    LOOP
      SELECT i.quantity INTO v_inv
      FROM public.inventory i
      WHERE i.variant_id = v_item.variant_id
      FOR UPDATE;

      IF FOUND THEN
        UPDATE public.inventory
        SET quantity = quantity + v_item.qty,
            updated_at = now()
        WHERE variant_id = v_item.variant_id;

        INSERT INTO public.stock_movements (
          variant_id, movement_type, quantity_delta, quantity_before, quantity_after,
          reason, source, reference_type, reference_id, actor_id
        )
        VALUES (
          v_item.variant_id,
          'return_restock'::public.stock_movement_type,
          v_item.qty,
          v_inv.quantity,
          v_inv.quantity + v_item.qty,
          format('Restocked unpaid cancelled Razorpay order %s', v_order.order_number),
          'razorpay_unpaid_release',
          'order',
          v_order.id,
          NULL
        );
      END IF;
    END LOOP;

    IF v_order.coupon_id IS NOT NULL THEN
      UPDATE public.coupons
      SET usage_count = GREATEST(0, usage_count - 1),
          updated_at = now()
      WHERE id = v_order.coupon_id;
    END IF;

    UPDATE public.orders
    SET fulfillment_status = 'cancelled'::public.order_fulfillment_status,
        payment_expires_at = NULL,
        updated_at = now()
    WHERE id = v_order.id
    RETURNING * INTO v_order;

    v_restored := true;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'ignored_already_paid', false,
    'stale_attempt_ignored', false,
    'restored', v_restored,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'payment_status', v_order.payment_status,
    'fulfillment_status', v_order.fulfillment_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_razorpay_payment_failure(uuid, text, text, text, boolean, boolean, boolean, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_razorpay_payment_failure(uuid, text, text, text, boolean, boolean, boolean, text, text, jsonb) TO service_role;

-- 4D. Record Razorpay refund event (partial or full) from webhook or admin/server flow cleanly
CREATE OR REPLACE FUNCTION public.record_razorpay_refund(
  p_gateway_payment_id text,
  p_refund_id text DEFAULT NULL,
  p_refund_amount numeric DEFAULT NULL,
  p_total_refunded numeric DEFAULT NULL,
  p_gateway_order_id text DEFAULT NULL,
  p_webhook_event_id text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_webhook_row_id uuid;
  v_clean_gw_payment text := NULLIF(trim(COALESCE(p_gateway_payment_id, '')), '');
  v_clean_gw_order text := NULLIF(trim(COALESCE(p_gateway_order_id, '')), '');
  v_clean_refund_id text := NULLIF(trim(COALESCE(p_refund_id, '')), '');
  v_clean_event_id text := NULLIF(trim(COALESCE(p_webhook_event_id, '')), '');
  v_refund_ids jsonb := '[]'::jsonb;
  v_new_refunded numeric(12,2);
  v_is_full boolean := false;
  v_refund_status text := 'none';
BEGIN
  IF v_clean_gw_payment IS NULL THEN
    RAISE EXCEPTION 'p_gateway_payment_id is required.' USING ERRCODE = '22023';
  END IF;

  IF p_refund_amount IS NULL AND p_total_refunded IS NULL THEN
    RAISE EXCEPTION 'Either p_refund_amount or p_total_refunded is required to distinguish partial vs full refund.' USING ERRCODE = '22023';
  END IF;

  IF p_refund_amount IS NOT NULL AND p_refund_amount <= 0 THEN
    RAISE EXCEPTION 'p_refund_amount must be greater than zero.' USING ERRCODE = '22023';
  END IF;

  IF p_total_refunded IS NOT NULL AND p_total_refunded <= 0 THEN
    RAISE EXCEPTION 'p_total_refunded must be greater than zero.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE gateway = 'razorpay'
    AND gateway_payment_id = v_clean_gw_payment
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Captured Razorpay payment record % not found for refund.', v_clean_gw_payment USING ERRCODE = '22023';
  END IF;

  IF v_clean_gw_order IS NOT NULL
     AND v_payment.gateway_order_id IS NOT NULL
     AND v_payment.gateway_order_id <> v_clean_gw_order THEN
    RAISE EXCEPTION 'Razorpay refund gateway_order_id mismatch for payment %.', v_clean_gw_payment USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_payment.order_id
  FOR UPDATE;

  -- Atomic webhook deduplication inside the same transaction so errors roll back cleanly
  IF v_clean_event_id IS NOT NULL THEN
    INSERT INTO public.payment_webhook_events (
      gateway, event_id, event_type, gateway_order_id, gateway_payment_id, order_id, payload
    )
    VALUES (
      'razorpay',
      v_clean_event_id,
      'refund.processed',
      COALESCE(v_clean_gw_order, v_payment.gateway_order_id),
      v_clean_gw_payment,
      v_order.id,
      COALESCE(p_metadata, '{}'::jsonb)
    )
    ON CONFLICT (gateway, event_id) DO NOTHING
    RETURNING id INTO v_webhook_row_id;

    IF v_webhook_row_id IS NULL THEN
      RETURN jsonb_build_object(
        'ok', true,
        'duplicate_webhook', true,
        'already_refunded', (v_order.payment_status = 'refunded'::public.payment_status),
        'refund_status', v_order.refund_status,
        'refunded_amount', v_order.refunded_amount,
        'event_id', v_clean_event_id,
        'order_id', v_order.id,
        'order_number', v_order.order_number
      );
    END IF;
  END IF;

  IF v_payment.status NOT IN ('captured'::public.payment_status, 'refunded'::public.payment_status) THEN
    RAISE EXCEPTION 'Cannot record refund for payment % in status %.', v_clean_gw_payment, v_payment.status USING ERRCODE = '23514';
  END IF;

  v_refund_ids := COALESCE(v_payment.metadata->'refund_ids', '[]'::jsonb);
  IF v_clean_refund_id IS NOT NULL AND v_refund_ids ? v_clean_refund_id THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_processed', true,
      'already_refunded', (v_order.payment_status = 'refunded'::public.payment_status),
      'refund_status', v_order.refund_status,
      'refunded_amount', v_order.refunded_amount,
      'order_id', v_order.id,
      'order_number', v_order.order_number
    );
  END IF;

  IF v_order.refund_status = 'full' AND v_payment.status = 'refunded'::public.payment_status THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_refunded', true,
      'refund_status', v_order.refund_status,
      'refunded_amount', v_order.refunded_amount,
      'order_id', v_order.id,
      'order_number', v_order.order_number
    );
  END IF;

  IF p_total_refunded IS NOT NULL THEN
    IF p_total_refunded > v_payment.amount + 0.01 THEN
      RAISE EXCEPTION 'Total refunded % exceeds captured payment amount %.', p_total_refunded, v_payment.amount USING ERRCODE = '23514';
    END IF;
    v_new_refunded := LEAST(v_payment.amount, GREATEST(v_payment.refunded_amount, round(p_total_refunded, 2)));
  ELSE
    IF (v_payment.refunded_amount + p_refund_amount) > v_payment.amount + 0.01 THEN
      RAISE EXCEPTION 'Cumulative refunded amount % exceeds captured payment amount %.', (v_payment.refunded_amount + p_refund_amount), v_payment.amount USING ERRCODE = '23514';
    END IF;
    v_new_refunded := LEAST(v_payment.amount, round(v_payment.refunded_amount + p_refund_amount, 2));
  END IF;

  v_is_full := (v_new_refunded >= (v_payment.amount - 0.01));
  v_refund_status := CASE WHEN v_is_full THEN 'full' ELSE 'partial' END;

  IF v_clean_refund_id IS NOT NULL THEN
    v_refund_ids := v_refund_ids || to_jsonb(v_clean_refund_id);
  END IF;

  UPDATE public.payments
  SET refunded_amount = v_new_refunded,
      refund_status = v_refund_status,
      status = CASE
        WHEN v_is_full THEN 'refunded'::public.payment_status
        ELSE 'captured'::public.payment_status
      END,
      metadata = COALESCE(metadata, '{}'::jsonb)
        || jsonb_build_object('refund_ids', v_refund_ids)
        || COALESCE(p_metadata, '{}'::jsonb),
      updated_at = now()
  WHERE id = v_payment.id;

  UPDATE public.orders
  SET refunded_amount = v_new_refunded,
      refund_status = v_refund_status,
      payment_status = CASE
        WHEN v_is_full THEN 'refunded'::public.payment_status
        ELSE v_order.payment_status
      END,
      fulfillment_status = CASE
        WHEN v_is_full THEN 'refunded'::public.order_fulfillment_status
        ELSE v_order.fulfillment_status
      END,
      updated_at = now()
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  INSERT INTO public.admin_notifications (title, message, severity, entity_type, entity_id)
  VALUES (
    CASE WHEN v_is_full THEN 'Razorpay Full Refund Processed' ELSE 'Razorpay Partial Refund Processed' END,
    format('%s refund recorded for order %s (%s). Refunded INR %s of INR %s.',
      CASE WHEN v_is_full THEN 'Full' ELSE 'Partial' END,
      v_order.order_number,
      v_clean_gw_payment,
      to_char(v_new_refunded, 'FM999999990.00'),
      to_char(v_payment.amount, 'FM999999990.00')),
    'warning',
    'order',
    v_order.id
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_refunded', false,
    'refund_status', v_refund_status,
    'refunded_amount', v_new_refunded,
    'is_full_refund', v_is_full,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'payment_status', v_order.payment_status,
    'fulfillment_status', v_order.fulfillment_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_razorpay_refund(text, text, numeric, numeric, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_razorpay_refund(text, text, numeric, numeric, text, text, jsonb) TO service_role;

-- 4E. List expired unpaid Razorpay orders for Edge-Function Razorpay API reconciliation before restock
CREATE OR REPLACE FUNCTION public.list_expired_unpaid_razorpay_orders(
  p_limit integer DEFAULT 25
)
RETURNS TABLE (
  order_id uuid,
  order_number text,
  gateway_order_ids text[],
  payment_expires_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    o.id AS order_id,
    o.order_number,
    COALESCE(
      (
        SELECT ARRAY_AGG(p.gateway_order_id ORDER BY p.attempt_number DESC, p.created_at DESC)
        FROM public.payments p
        WHERE p.order_id = o.id
          AND p.gateway = 'razorpay'
          AND p.gateway_order_id IS NOT NULL
      ),
      ARRAY[]::text[]
    ) AS gateway_order_ids,
    o.payment_expires_at
  FROM public.orders o
  WHERE o.payment_method = 'razorpay'::public.payment_method_type
    AND o.payment_status IN ('pending'::public.payment_status, 'failed'::public.payment_status)
    AND o.fulfillment_status = 'pending'::public.order_fulfillment_status
    AND o.payment_expires_at IS NOT NULL
    AND o.payment_expires_at <= now()
  ORDER BY o.payment_expires_at ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 25), 1), 100);
$$;

REVOKE ALL ON FUNCTION public.list_expired_unpaid_razorpay_orders(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_expired_unpaid_razorpay_orders(integer) TO service_role;

COMMIT;

-- ============================================================================
-- SECTION 5: POST-EXECUTION VALIDATION QUERIES (READ-ONLY)
-- ============================================================================
-- 1. Confirm store_settings, orders, payments & webhook schema additions:
-- SELECT table_name, column_name, data_type, is_nullable, column_default
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND table_name IN ('store_settings', 'orders', 'payments', 'payment_webhook_events')
--   AND column_name IN (
--     'razorpay_enabled', 'paid_at', 'payment_failure_reason', 'payment_expires_at',
--     'refunded_amount', 'refund_status', 'attempt_number', 'gateway_signature',
--     'failure_reason', 'failed_at', 'event_id'
--   )
-- ORDER BY table_name, column_name;
--
-- 2. Confirm unique & partial expiry indexes on orders, payments & payment_webhook_events:
-- SELECT tablename, indexname, indexdef
-- FROM pg_indexes
-- WHERE schemaname = 'public'
--   AND tablename IN ('orders', 'payments', 'payment_webhook_events')
--   AND (
--     indexname LIKE 'uq_payments_%'
--     OR indexname LIKE 'idx_orders_unpaid_razorpay%'
--     OR indexname LIKE 'idx_payment_webhook_%'
--     OR tablename = 'payment_webhook_events'
--   )
-- ORDER BY tablename, indexname;
--
-- 3. Confirm payment state transition RPCs are restricted ONLY to service_role:
-- SELECT routine_name,
--        grantee,
--        privilege_type
-- FROM information_schema.routine_privileges
-- WHERE routine_schema = 'public'
--   AND routine_name IN (
--     'create_customer_order',
--     'attach_razorpay_gateway_order',
--     'record_razorpay_payment_capture',
--     'record_razorpay_payment_failure',
--     'record_razorpay_refund',
--     'list_expired_unpaid_razorpay_orders'
--   )
-- ORDER BY routine_name, grantee;
--
-- 4. Confirm get_public_store_config includes razorpay_enabled:
-- SELECT public.get_public_store_config()->>'razorpay_enabled' AS razorpay_enabled;
