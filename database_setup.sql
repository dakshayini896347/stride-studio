-- ============================================================================
-- STRIDE STUDIO — CONSOLIDATED SUPABASE / POSTGRESQL DATABASE SETUP
-- File: database_setup.sql
-- Phase: Phase 1 (Admin Panel & Core Commerce Schema Foundation)
-- ============================================================================
--
-- SECTION 1: HEADER & PREREQUISITES
-- ----------------------------------------------------------------------------
-- PURPOSE:
--   Creates the complete normalized PostgreSQL schema, functions, triggers,
--   Row-Level Security (RLS) policies, Supabase Storage buckets/policies,
--   minimal safe configuration seed, and verification queries for STRIDE STUDIO.
--
-- EXECUTION INSTRUCTIONS FOR OWNER:
--   1. Open your Supabase development project -> SQL Editor -> New Query.
--   2. Paste this entire file and run it ONCE from top to bottom.
--   3. Do NOT ignore errors; partial completion is not a valid setup.
--   4. Run Section 30 verification queries after execution.
--   5. Create your first admin user in Supabase Dashboard -> Authentication ->
--      Users (using your real email/password), copy the generated User UUID,
--      and run the documented bootstrap UPDATE in SQL Editor (see Section 5 & 30).
--
-- RERUN & SCHEMA DRIFT POLICY:
--   - Tables, indexes, types, policies, and seeds use IF NOT EXISTS / ON CONFLICT
--     DO NOTHING guards; functions and triggers use CREATE OR REPLACE.
--   - Re-running on an already-initialized database will NOT drop tables or
--     overwrite existing rows, and will NOT silently swallow setup errors.
--   - Column-level alterations (schema drift) on existing tables are NOT
--     auto-migrated by CREATE TABLE IF NOT EXISTS; future schema changes must
--     be applied via explicit, versioned ALTER TABLE statements.
--   - Destructive DROP/CASCADE commands are intentionally omitted.
--
-- SECURITY GUARANTEES:
--   - No secrets, project IDs, service-role keys, or hard-coded credentials.
--   - RLS is enabled on every public table; anonymous/non-admin access to
--     private/admin tables is denied at the database layer.
--   - Never expose the Supabase service-role key in Vite/browser code.
-- ============================================================================

-- ============================================================================
-- SECTION 2: REQUIRED EXTENSIONS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- SECTION 3: ENUMS / LOOKUPS
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'user_role') THEN
    CREATE TYPE public.user_role AS ENUM ('admin', 'customer');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'product_status') THEN
    CREATE TYPE public.product_status AS ENUM ('draft', 'active', 'archived');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'category_kind') THEN
    CREATE TYPE public.category_kind AS ENUM ('audience', 'footwear_type');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'stock_movement_type') THEN
    CREATE TYPE public.stock_movement_type AS ENUM (
      'initial',
      'restock',
      'sale_deduction',
      'return_restock',
      'adjustment',
      'damage_loss'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'discount_type') THEN
    CREATE TYPE public.discount_type AS ENUM ('percentage', 'fixed');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'order_fulfillment_status') THEN
    CREATE TYPE public.order_fulfillment_status AS ENUM (
      'pending',
      'confirmed',
      'processing',
      'ready_to_ship',
      'shipped',
      'delivered',
      'cancelled',
      'return_requested',
      'refunded'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'payment_status') THEN
    CREATE TYPE public.payment_status AS ENUM (
      'pending',
      'authorized',
      'captured',
      'failed',
      'refunded',
      'cod_pending',
      'cod_collected'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'payment_method_type') THEN
    CREATE TYPE public.payment_method_type AS ENUM ('razorpay', 'cod');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'invoice_status') THEN
    CREATE TYPE public.invoice_status AS ENUM ('draft', 'issued', 'cancelled', 'void');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'return_request_type') THEN
    CREATE TYPE public.return_request_type AS ENUM ('return', 'exchange');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'return_status') THEN
    CREATE TYPE public.return_status AS ENUM (
      'requested',
      'approved',
      'rejected',
      'received',
      'refunded',
      'exchanged'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'review_moderation_status') THEN
    CREATE TYPE public.review_moderation_status AS ENUM ('pending', 'approved', 'rejected');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'banner_slot') THEN
    CREATE TYPE public.banner_slot AS ENUM ('announcement', 'hero', 'promo_left', 'promo_right', 'secondary');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'notification_severity') THEN
    CREATE TYPE public.notification_severity AS ENUM ('info', 'warning', 'critical');
  END IF;
END $$;

-- ============================================================================
-- SECTION 4: TIMESTAMP / UPDATE FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- SECTION 5: PROFILES & ADMIN AUTHORIZATION HELPER
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE,
  full_name text,
  phone text,
  role public.user_role NOT NULL DEFAULT 'customer',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Non-recursive admin check (SECURITY DEFINER + fixed search_path)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
      AND p.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- Prevent non-admin users from self-promoting or toggling is_active via PostgREST
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- SQL Editor / service_role runs with auth.uid() IS NULL and is permitted to bootstrap admins.
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.role := 'customer';
      NEW.is_active := true;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Forbidden: role cannot be modified by non-admin users'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
        RAISE EXCEPTION 'Forbidden: is_active cannot be modified by non-admin users'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Automatically create a safe 'customer' profile row whenever a new auth.users entry is created
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, is_active)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), ''),
    'customer',
    true
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- SECTION 6: BRANDS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  logo_path text,
  website_url text,
  is_active boolean NOT NULL DEFAULT true,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 7: CATEGORIES AND COLLECTIONS / TAGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  kind public.category_kind NOT NULL DEFAULT 'footwear_type',
  description text,
  image_path text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT categories_no_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE OR REPLACE FUNCTION public.prevent_category_cycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_curr uuid;
  v_hops integer := 0;
BEGIN
  v_curr := NEW.parent_id;
  WHILE v_curr IS NOT NULL LOOP
    IF v_curr = NEW.id THEN
      RAISE EXCEPTION 'Circular category parent hierarchy detected'
        USING ERRCODE = '23514';
    END IF;
    v_hops := v_hops + 1;
    IF v_hops > 20 THEN
      RAISE EXCEPTION 'Category hierarchy depth exceeds safe limit (20)'
        USING ERRCODE = '23514';
    END IF;
    SELECT parent_id INTO v_curr FROM public.categories WHERE id = v_curr;
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  group_name text NOT NULL,
  description text,
  image_path text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 8: SUPPLIERS (INTERNAL REGISTER)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text UNIQUE,
  contact_person text,
  email text,
  phone text,
  address text,
  city text,
  state text,
  gstin text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 9: PRODUCTS & TAXONOMY / SUPPLIER LINKS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE RESTRICT,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  short_description text,
  description text,
  materials_care text,
  currency char(3) NOT NULL DEFAULT 'INR',
  mrp numeric(12,2) NOT NULL CHECK (mrp >= 0),
  selling_price numeric(12,2) NOT NULL CHECK (selling_price >= 0),
  hsn_code text,
  tax_class_id uuid,
  status public.product_status NOT NULL DEFAULT 'draft',
  is_featured boolean NOT NULL DEFAULT false,
  is_trending boolean NOT NULL DEFAULT false,
  is_best_seller boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT products_selling_price_lte_mrp CHECK (selling_price <= mrp)
);

CREATE TABLE IF NOT EXISTS public.product_categories (
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, category_id)
);

CREATE TABLE IF NOT EXISTS public.product_collections (
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  collection_id uuid NOT NULL REFERENCES public.collections(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, collection_id)
);

CREATE TABLE IF NOT EXISTS public.product_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  supplier_product_code text,
  cost_price numeric(12,2) CHECK (cost_price IS NULL OR cost_price >= 0),
  is_primary boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_product_suppliers UNIQUE (product_id, supplier_id)
);

-- ============================================================================
-- SECTION 10: PRODUCT IMAGES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  alt_text text,
  color text,
  sort_order integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_primary
  ON public.product_images (product_id)
  WHERE is_primary = true;

-- ============================================================================
-- SECTION 11: PRODUCT VARIANTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  sku text NOT NULL UNIQUE,
  size text NOT NULL,
  color text NOT NULL,
  color_hex text,
  barcode text,
  mrp_override numeric(12,2) CHECK (mrp_override IS NULL OR mrp_override >= 0),
  selling_price_override numeric(12,2) CHECK (selling_price_override IS NULL OR selling_price_override >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_product_variant_size_color UNIQUE (product_id, size, color)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_variants_barcode
  ON public.product_variants (barcode)
  WHERE barcode IS NOT NULL AND length(trim(barcode)) > 0;

-- Validate effective variant selling_price <= mrp
CREATE OR REPLACE FUNCTION public.validate_variant_prices()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_mrp numeric(12,2);
  v_selling numeric(12,2);
BEGIN
  SELECT mrp, selling_price INTO v_mrp, v_selling
  FROM public.products
  WHERE id = NEW.product_id;

  v_mrp := COALESCE(NEW.mrp_override, v_mrp);
  v_selling := COALESCE(NEW.selling_price_override, v_selling);

  IF v_selling > v_mrp THEN
    RAISE EXCEPTION 'Variant effective selling price (%) cannot exceed effective MRP (%)', v_selling, v_mrp
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

-- Active products require at least one active sellable variant
CREATE OR REPLACE FUNCTION public.enforce_active_product_has_variant()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'active' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.product_variants pv
      WHERE pv.product_id = NEW.id
        AND pv.is_active = true
    ) THEN
      RAISE EXCEPTION 'Cannot activate product without at least one active size/color variant'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ============================================================================
-- SECTION 12: INVENTORY & APPEND-ONLY STOCK MOVEMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL UNIQUE REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  low_stock_threshold integer NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  movement_type public.stock_movement_type NOT NULL,
  quantity_delta integer NOT NULL CHECK (quantity_delta <> 0),
  quantity_before integer NOT NULL CHECK (quantity_before >= 0),
  quantity_after integer NOT NULL CHECK (quantity_after >= 0),
  reason text NOT NULL,
  source text NOT NULL DEFAULT 'admin_manual',
  reference_type text,
  reference_id uuid,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.prevent_stock_movement_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'stock_movements is append-only and cannot be updated or deleted'
    USING ERRCODE = '42501';
END;
$$;

-- Atomic variant stock adjustment RPC (prevents negative stock, records audit history & low-stock alerts)
CREATE OR REPLACE FUNCTION public.adjust_variant_stock(
  p_variant_id uuid,
  p_quantity_delta integer,
  p_movement_type public.stock_movement_type,
  p_reason text,
  p_source text DEFAULT 'admin_manual',
  p_reference_type text DEFAULT NULL,
  p_reference_id uuid DEFAULT NULL
)
RETURNS TABLE (
  variant_id uuid,
  quantity_before integer,
  quantity_after integer,
  is_low_stock boolean,
  movement_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_before integer;
  v_after integer;
  v_threshold integer;
  v_movement_id uuid;
  v_sku text;
  v_product_name text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin authorization required'
      USING ERRCODE = '42501';
  END IF;

  IF p_quantity_delta = 0 THEN
    RAISE EXCEPTION 'quantity_delta cannot be zero'
      USING ERRCODE = '22023';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Adjustment reason is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT pv.sku, p.name
  INTO v_sku, v_product_name
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  WHERE pv.id = p_variant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Variant not found: %', p_variant_id
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold)
  VALUES (p_variant_id, 0, 5)
  ON CONFLICT (variant_id) DO NOTHING;

  SELECT i.quantity, i.low_stock_threshold
  INTO v_before, v_threshold
  FROM public.inventory i
  WHERE i.variant_id = p_variant_id
  FOR UPDATE;

  v_after := v_before + p_quantity_delta;
  IF v_after < 0 THEN
    RAISE EXCEPTION 'Insufficient stock for SKU % (current: %, delta: %)', v_sku, v_before, p_quantity_delta
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.inventory
  SET quantity = v_after,
      updated_at = now()
  WHERE inventory.variant_id = p_variant_id;

  INSERT INTO public.stock_movements (
    variant_id,
    movement_type,
    quantity_delta,
    quantity_before,
    quantity_after,
    reason,
    source,
    reference_type,
    reference_id,
    actor_id
  )
  VALUES (
    p_variant_id,
    p_movement_type,
    p_quantity_delta,
    v_before,
    v_after,
    trim(p_reason),
    COALESCE(NULLIF(trim(p_source), ''), 'admin_manual'),
    p_reference_type,
    p_reference_id,
    auth.uid()
  )
  RETURNING id INTO v_movement_id;

  -- Generate genuine low-stock / out-of-stock notification when crossing threshold downward
  IF v_after = 0 AND v_before > 0 THEN
    INSERT INTO public.admin_notifications (title, message, severity, entity_type, entity_id)
    VALUES (
      'Out of Stock Alert',
      format('%s (SKU: %s) is now out of stock.', v_product_name, v_sku),
      'critical',
      'product_variant',
      p_variant_id
    );
  ELSIF v_after <= v_threshold AND v_before > v_threshold THEN
    INSERT INTO public.admin_notifications (title, message, severity, entity_type, entity_id)
    VALUES (
      'Low Stock Alert',
      format('%s (SKU: %s) dropped to %s unit(s) (threshold: %s).', v_product_name, v_sku, v_after, v_threshold),
      'warning',
      'product_variant',
      p_variant_id
    );
  END IF;

  RETURN QUERY
  SELECT p_variant_id, v_before, v_after, (v_after <= v_threshold), v_movement_id;
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_variant_stock(uuid, integer, public.stock_movement_type, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.adjust_variant_stock(uuid, integer, public.stock_movement_type, text, text, text, uuid) TO authenticated, service_role;

-- ============================================================================
-- SECTION 13: TAX CONFIGURATION (GST / CGST / SGST / IGST)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tax_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  hsn_code text,
  description text,
  is_verified boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tax_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_class_id uuid NOT NULL REFERENCES public.tax_classes(id) ON DELETE RESTRICT,
  gst_rate numeric(5,2) NOT NULL CHECK (gst_rate >= 0 AND gst_rate <= 100),
  cgst_rate numeric(5,2) NOT NULL CHECK (cgst_rate >= 0 AND cgst_rate <= 100),
  sgst_rate numeric(5,2) NOT NULL CHECK (sgst_rate >= 0 AND sgst_rate <= 100),
  igst_rate numeric(5,2) NOT NULL CHECK (igst_rate >= 0 AND igst_rate <= 100),
  effective_from date NOT NULL,
  effective_to date,
  is_verified boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tax_rates_gst_split_check CHECK (cgst_rate + sgst_rate = gst_rate AND igst_rate = gst_rate),
  CONSTRAINT tax_rates_dates_check CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_tax_class_id_fkey'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_tax_class_id_fkey
      FOREIGN KEY (tax_class_id) REFERENCES public.tax_classes(id) ON DELETE RESTRICT;
  END IF;
END $$;

-- ============================================================================
-- SECTION 14: COUPONS & PROMOTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description text,
  discount_type public.discount_type NOT NULL,
  discount_value numeric(12,2) NOT NULL CHECK (discount_value > 0),
  min_order_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount_amount numeric(12,2) CHECK (max_discount_amount IS NULL OR max_discount_amount > 0),
  usage_limit integer CHECK (usage_limit IS NULL OR usage_limit > 0),
  usage_count integer NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  per_user_limit integer CHECK (per_user_limit IS NULL OR per_user_limit > 0),
  is_stackable boolean NOT NULL DEFAULT false,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupons_pct_max CHECK (discount_type <> 'percentage' OR discount_value <= 100),
  CONSTRAINT coupons_dates_check CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);

CREATE TABLE IF NOT EXISTS public.coupon_categories (
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  PRIMARY KEY (coupon_id, category_id)
);

CREATE TABLE IF NOT EXISTS public.coupon_products (
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  PRIMARY KEY (coupon_id, product_id)
);

-- ============================================================================
-- SECTION 15: CUSTOMER ADDRESSES (SCHEMA PREP FOR LATER CHECKOUT)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  recipient_name text NOT NULL,
  phone text NOT NULL,
  line1 text NOT NULL,
  line2 text,
  city text NOT NULL,
  state text NOT NULL,
  state_code text,
  postal_code text NOT NULL,
  country char(2) NOT NULL DEFAULT 'IN',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 16: ORDERS & IMMUTABLE ORDER-ITEM SNAPSHOTS (SCHEMA PREP)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  fulfillment_status public.order_fulfillment_status NOT NULL DEFAULT 'pending',
  payment_status public.payment_status NOT NULL DEFAULT 'pending',
  payment_method public.payment_method_type NOT NULL,
  currency char(3) NOT NULL DEFAULT 'INR',
  subtotal_amount numeric(12,2) NOT NULL CHECK (subtotal_amount >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  shipping_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (shipping_amount >= 0),
  tax_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(12,2) NOT NULL CHECK (total_amount >= 0),
  coupon_id uuid REFERENCES public.coupons(id) ON DELETE RESTRICT,
  coupon_code_snapshot text,
  shipping_address_snapshot jsonb NOT NULL,
  billing_address_snapshot jsonb,
  place_of_supply_state text,
  customer_notes text,
  admin_notes text,
  placed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  product_name_snapshot text NOT NULL,
  brand_name_snapshot text NOT NULL,
  sku_snapshot text NOT NULL,
  variant_description_snapshot text NOT NULL,
  hsn_snapshot text,
  quantity integer NOT NULL CHECK (quantity > 0),
  mrp_snapshot numeric(12,2) NOT NULL CHECK (mrp_snapshot >= 0),
  unit_price_snapshot numeric(12,2) NOT NULL CHECK (unit_price_snapshot >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  taxable_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (taxable_value >= 0),
  gst_rate_snapshot numeric(5,2) NOT NULL DEFAULT 0 CHECK (gst_rate_snapshot >= 0),
  cgst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (cgst_amount >= 0),
  sgst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (sgst_amount >= 0),
  igst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (igst_amount >= 0),
  tax_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  line_total numeric(12,2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 17: PAYMENT RECORDS (SCHEMA ONLY — NO CARD DATA / NO LIVE GATEWAY)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  method public.payment_method_type NOT NULL,
  gateway text NOT NULL DEFAULT 'razorpay',
  gateway_order_id text,
  gateway_payment_id text,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency char(3) NOT NULL DEFAULT 'INR',
  status public.payment_status NOT NULL DEFAULT 'pending',
  method_detail text,
  verified_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 18: SHIPPING SETTINGS & SHIPMENTS (SCHEMA PREP)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.shipping_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  states text[] NOT NULL DEFAULT '{}',
  pin_prefixes text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shipping_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES public.shipping_zones(id) ON DELETE RESTRICT,
  name text NOT NULL,
  flat_rate numeric(12,2) CHECK (flat_rate IS NULL OR flat_rate >= 0),
  free_shipping_threshold numeric(12,2) CHECK (free_shipping_threshold IS NULL OR free_shipping_threshold >= 0),
  cod_supported boolean NOT NULL DEFAULT false,
  cod_fee numeric(12,2) CHECK (cod_fee IS NULL OR cod_fee >= 0),
  estimated_days_min integer CHECK (estimated_days_min IS NULL OR estimated_days_min > 0),
  estimated_days_max integer CHECK (estimated_days_max IS NULL OR estimated_days_max >= estimated_days_min),
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  courier_name text,
  tracking_number text,
  tracking_url text,
  status text NOT NULL DEFAULT 'pending',
  shipped_at timestamptz,
  delivered_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 19: GST INVOICES & IMMUTABLE INVOICE-LINE SNAPSHOTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  issue_date timestamptz NOT NULL DEFAULT now(),
  status public.invoice_status NOT NULL DEFAULT 'draft',
  currency char(3) NOT NULL DEFAULT 'INR',
  seller_legal_name_snapshot text NOT NULL,
  seller_gstin_snapshot text,
  seller_address_snapshot jsonb NOT NULL,
  seller_state_code_snapshot text,
  buyer_name_snapshot text NOT NULL,
  buyer_gstin_snapshot text,
  buyer_address_snapshot jsonb NOT NULL,
  place_of_supply_state text,
  subtotal_taxable numeric(12,2) NOT NULL DEFAULT 0 CHECK (subtotal_taxable >= 0),
  cgst_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (cgst_total >= 0),
  sgst_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (sgst_total >= 0),
  igst_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (igst_total >= 0),
  tax_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
  grand_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
  document_path text,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
  order_item_id uuid REFERENCES public.order_items(id) ON DELETE RESTRICT,
  line_description text NOT NULL,
  sku text NOT NULL,
  hsn_code text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  taxable_value numeric(12,2) NOT NULL CHECK (taxable_value >= 0),
  gst_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (gst_rate >= 0),
  cgst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (cgst_amount >= 0),
  sgst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (sgst_amount >= 0),
  igst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (igst_amount >= 0),
  line_total numeric(12,2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Protect issued invoices from silent financial or identity mutations
CREATE OR REPLACE FUNCTION public.protect_issued_invoice()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Invoices cannot be deleted; cancel or void instead'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.status IN ('issued', 'cancelled', 'void') THEN
    IF NEW.invoice_number IS DISTINCT FROM OLD.invoice_number
       OR NEW.order_id IS DISTINCT FROM OLD.order_id
       OR NEW.issue_date IS DISTINCT FROM OLD.issue_date
       OR NEW.seller_legal_name_snapshot IS DISTINCT FROM OLD.seller_legal_name_snapshot
       OR NEW.seller_gstin_snapshot IS DISTINCT FROM OLD.seller_gstin_snapshot
       OR NEW.seller_address_snapshot IS DISTINCT FROM OLD.seller_address_snapshot
       OR NEW.buyer_name_snapshot IS DISTINCT FROM OLD.buyer_name_snapshot
       OR NEW.buyer_address_snapshot IS DISTINCT FROM OLD.buyer_address_snapshot
       OR NEW.subtotal_taxable IS DISTINCT FROM OLD.subtotal_taxable
       OR NEW.cgst_total IS DISTINCT FROM OLD.cgst_total
       OR NEW.sgst_total IS DISTINCT FROM OLD.sgst_total
       OR NEW.igst_total IS DISTINCT FROM OLD.igst_total
       OR NEW.tax_total IS DISTINCT FROM OLD.tax_total
       OR NEW.grand_total IS DISTINCT FROM OLD.grand_total THEN
      RAISE EXCEPTION 'Issued invoice snapshots are immutable; create an auditable cancellation/adjustment instead'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_issued_invoice_item()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_status public.invoice_status;
BEGIN
  SELECT status INTO v_status FROM public.invoices WHERE id = COALESCE(OLD.invoice_id, NEW.invoice_id);
  IF v_status IN ('issued', 'cancelled', 'void') THEN
    RAISE EXCEPTION 'Cannot mutate lines of an issued/finalized invoice'
      USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- ============================================================================
-- SECTION 20: RETURN / EXCHANGE & PRODUCT REVIEWS RECORDS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.return_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  order_item_id uuid NOT NULL REFERENCES public.order_items(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  request_type public.return_request_type NOT NULL,
  requested_variant_id uuid REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  status public.return_status NOT NULL DEFAULT 'requested',
  refund_amount numeric(12,2) CHECK (refund_amount IS NULL OR refund_amount >= 0),
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  order_id uuid REFERENCES public.orders(id) ON DELETE RESTRICT,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title text,
  body text,
  is_verified_purchase boolean NOT NULL DEFAULT false,
  moderation_status public.review_moderation_status NOT NULL DEFAULT 'pending',
  moderated_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  moderated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 21: BANNERS & HOMEPAGE CONTENT
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot public.banner_slot NOT NULL,
  title text NOT NULL,
  subtitle text,
  cta_label text,
  cta_url text,
  image_path text,
  sort_order integer NOT NULL DEFAULT 0,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT banners_dates_check CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);

-- ============================================================================
-- SECTION 22: STORE SETTINGS (SINGLETON)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.store_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name text NOT NULL DEFAULT 'STRIDE STUDIO',
  tagline text DEFAULT 'Step in Style',
  support_email text,
  support_phone text,
  currency char(3) NOT NULL DEFAULT 'INR',
  legal_entity_name text,
  gstin text,
  registered_address text,
  registered_state text,
  registered_state_code text,
  invoice_prefix text,
  tax_configured boolean NOT NULL DEFAULT false,
  shipping_configured boolean NOT NULL DEFAULT false,
  cod_enabled boolean NOT NULL DEFAULT false,
  announcement_text text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 23: ADMIN NOTIFICATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  message text NOT NULL,
  severity public.notification_severity NOT NULL DEFAULT 'info',
  entity_type text,
  entity_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 24: ACTIVITY LOGS (APPEND-ONLY)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.prevent_activity_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'activity_logs is append-only and cannot be updated or deleted'
    USING ERRCODE = '42501';
END;
$$;

-- ============================================================================
-- SECTION 25: ADDITIONAL INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);
CREATE INDEX IF NOT EXISTS idx_categories_parent ON public.categories (parent_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_collections_group ON public.collections (group_name, sort_order);
CREATE INDEX IF NOT EXISTS idx_products_brand_status ON public.products (brand_id, status);
CREATE INDEX IF NOT EXISTS idx_products_status_created ON public.products (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_images_product_sort ON public.product_images (product_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_product_variants_product_active ON public.product_variants (product_id, is_active);
CREATE INDEX IF NOT EXISTS idx_inventory_qty ON public.inventory (quantity);
CREATE INDEX IF NOT EXISTS idx_stock_movements_variant_created ON public.stock_movements (variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tax_rates_class_active ON public.tax_rates (tax_class_id, is_active);
CREATE INDEX IF NOT EXISTS idx_customer_addresses_user ON public.customer_addresses (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_user_placed ON public.orders (user_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_statuses ON public.orders (fulfillment_status, payment_status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments (order_id);
CREATE INDEX IF NOT EXISTS idx_shipments_order ON public.shipments (order_id);
CREATE INDEX IF NOT EXISTS idx_return_requests_order ON public.return_requests (order_id, status);
CREATE INDEX IF NOT EXISTS idx_product_reviews_product ON public.product_reviews (product_id, moderation_status);
CREATE INDEX IF NOT EXISTS idx_banners_slot_active ON public.banners (slot, is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_unread ON public.admin_notifications (is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity ON public.activity_logs (entity_type, entity_id);

-- ============================================================================
-- SECTION 26: TRIGGERS
-- ============================================================================
CREATE OR REPLACE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_profiles_prevent_escalation
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE TRIGGER trg_brands_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_categories_no_cycle
  BEFORE INSERT OR UPDATE OF parent_id ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.prevent_category_cycle();

CREATE OR REPLACE TRIGGER trg_collections_updated_at
  BEFORE UPDATE ON public.collections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_products_require_active_variant
  BEFORE INSERT OR UPDATE OF status ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.enforce_active_product_has_variant();

CREATE OR REPLACE TRIGGER trg_product_suppliers_updated_at
  BEFORE UPDATE ON public.product_suppliers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_product_variants_updated_at
  BEFORE UPDATE ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_product_variants_validate_price
  BEFORE INSERT OR UPDATE OF mrp_override, selling_price_override, product_id ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION public.validate_variant_prices();

CREATE OR REPLACE TRIGGER trg_stock_movements_append_only
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.prevent_stock_movement_mutation();

CREATE OR REPLACE TRIGGER trg_tax_classes_updated_at
  BEFORE UPDATE ON public.tax_classes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_tax_rates_updated_at
  BEFORE UPDATE ON public.tax_rates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_coupons_updated_at
  BEFORE UPDATE ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_customer_addresses_updated_at
  BEFORE UPDATE ON public.customer_addresses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_shipping_zones_updated_at
  BEFORE UPDATE ON public.shipping_zones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_shipping_rates_updated_at
  BEFORE UPDATE ON public.shipping_rates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_shipments_updated_at
  BEFORE UPDATE ON public.shipments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_invoices_updated_at
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_invoices_protect_issued
  BEFORE UPDATE OR DELETE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.protect_issued_invoice();

CREATE OR REPLACE TRIGGER trg_invoice_items_protect_issued
  BEFORE INSERT OR UPDATE OR DELETE ON public.invoice_items
  FOR EACH ROW EXECUTE FUNCTION public.protect_issued_invoice_item();

CREATE OR REPLACE TRIGGER trg_return_requests_updated_at
  BEFORE UPDATE ON public.return_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_product_reviews_updated_at
  BEFORE UPDATE ON public.product_reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_banners_updated_at
  BEFORE UPDATE ON public.banners
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_store_settings_updated_at
  BEFORE UPDATE ON public.store_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER trg_activity_logs_append_only
  BEFORE UPDATE OR DELETE ON public.activity_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_activity_log_mutation();

-- ============================================================================
-- SECTION 27: GRANTS, RLS ENABLEMENT & POLICIES
-- ============================================================================
-- Phase 1 runs Admin Panel only: revoke anonymous access on all public tables,
-- grant authenticated privileges aligned strictly with RLS policies.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

-- Append-only tables should not even have UPDATE/DELETE granted to authenticated
REVOKE UPDATE, DELETE ON public.stock_movements FROM authenticated;
REVOKE UPDATE, DELETE ON public.activity_logs FROM authenticated;
REVOKE DELETE ON public.invoices FROM authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.return_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Profiles policies: user can read/update own safe profile columns; admins manage all
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'profiles_select_own_or_admin') THEN
    CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
      FOR SELECT TO authenticated
      USING (id = auth.uid() OR public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'profiles_update_own_or_admin') THEN
    CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
      FOR UPDATE TO authenticated
      USING (id = auth.uid() OR public.is_admin())
      WITH CHECK (id = auth.uid() OR public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'profiles_insert_admin_only') THEN
    CREATE POLICY "profiles_insert_admin_only" ON public.profiles
      FOR INSERT TO authenticated
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- Admin-only full-management policies across all operational/catalog/config tables
DO $$
DECLARE
  v_tbl text;
  v_admin_tables text[] := ARRAY[
    'brands',
    'categories',
    'collections',
    'suppliers',
    'products',
    'product_categories',
    'product_collections',
    'product_suppliers',
    'product_images',
    'product_variants',
    'inventory',
    'tax_classes',
    'tax_rates',
    'coupons',
    'coupon_categories',
    'coupon_products',
    'shipping_zones',
    'shipping_rates',
    'shipments',
    'banners',
    'store_settings',
    'admin_notifications'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_admin_tables LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = v_tbl AND policyname = v_tbl || '_admin_all'
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());',
        v_tbl || '_admin_all',
        v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- Append-only tables: admin SELECT + INSERT only (mutations blocked by grants + triggers)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stock_movements' AND policyname = 'stock_movements_admin_select') THEN
    CREATE POLICY "stock_movements_admin_select" ON public.stock_movements
      FOR SELECT TO authenticated USING (public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stock_movements' AND policyname = 'stock_movements_admin_insert') THEN
    CREATE POLICY "stock_movements_admin_insert" ON public.stock_movements
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'activity_logs' AND policyname = 'activity_logs_admin_select') THEN
    CREATE POLICY "activity_logs_admin_select" ON public.activity_logs
      FOR SELECT TO authenticated USING (public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'activity_logs' AND policyname = 'activity_logs_admin_insert') THEN
    CREATE POLICY "activity_logs_admin_insert" ON public.activity_logs
      FOR INSERT TO authenticated WITH CHECK (public.is_admin());
  END IF;
END $$;

-- Future customer-owned entities: admin full access + owner-scoped read (no cross-user reads)
DO $$
BEGIN
  -- customer_addresses
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'customer_addresses' AND policyname = 'customer_addresses_owner_or_admin') THEN
    CREATE POLICY "customer_addresses_owner_or_admin" ON public.customer_addresses
      FOR ALL TO authenticated
      USING (user_id = auth.uid() OR public.is_admin())
      WITH CHECK (user_id = auth.uid() OR public.is_admin());
  END IF;

  -- orders
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_select_owner_or_admin') THEN
    CREATE POLICY "orders_select_owner_or_admin" ON public.orders
      FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_admin_write') THEN
    CREATE POLICY "orders_admin_write" ON public.orders
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- order_items
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'order_items' AND policyname = 'order_items_select_owner_or_admin') THEN
    CREATE POLICY "order_items_select_owner_or_admin" ON public.order_items
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid())
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'order_items' AND policyname = 'order_items_admin_write') THEN
    CREATE POLICY "order_items_admin_write" ON public.order_items
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- payments
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'payments' AND policyname = 'payments_select_owner_or_admin') THEN
    CREATE POLICY "payments_select_owner_or_admin" ON public.payments
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid())
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'payments' AND policyname = 'payments_admin_write') THEN
    CREATE POLICY "payments_admin_write" ON public.payments
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- invoices & invoice_items
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'invoices' AND policyname = 'invoices_select_owner_or_admin') THEN
    CREATE POLICY "invoices_select_owner_or_admin" ON public.invoices
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid())
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'invoices' AND policyname = 'invoices_admin_write') THEN
    CREATE POLICY "invoices_admin_write" ON public.invoices
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'invoice_items' AND policyname = 'invoice_items_select_owner_or_admin') THEN
    CREATE POLICY "invoice_items_select_owner_or_admin" ON public.invoice_items
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.invoices i
          JOIN public.orders o ON o.id = i.order_id
          WHERE i.id = invoice_id AND o.user_id = auth.uid()
        )
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'invoice_items' AND policyname = 'invoice_items_admin_write') THEN
    CREATE POLICY "invoice_items_admin_write" ON public.invoice_items
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- return_requests
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'return_requests' AND policyname = 'return_requests_select_owner_or_admin') THEN
    CREATE POLICY "return_requests_select_owner_or_admin" ON public.return_requests
      FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'return_requests' AND policyname = 'return_requests_admin_write') THEN
    CREATE POLICY "return_requests_admin_write" ON public.return_requests
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- product_reviews
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_reviews' AND policyname = 'product_reviews_select_owner_or_admin') THEN
    CREATE POLICY "product_reviews_select_owner_or_admin" ON public.product_reviews
      FOR SELECT TO authenticated
      USING (user_id = auth.uid() OR moderation_status = 'approved' OR public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_reviews' AND policyname = 'product_reviews_admin_write') THEN
    CREATE POLICY "product_reviews_admin_write" ON public.product_reviews
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ============================================================================
-- SECTION 28: STORAGE BUCKETS & OBJECT POLICIES
-- ============================================================================
-- 1. catalog-media: public-read for product images, brand logos, banners;
--    admin-only uploads/updates/deletes; max 5 MB; image MIME types only.
-- 2. private-documents: private bucket reserved for future GST invoice PDFs;
--    admin-only access; max 10 MB; PDF only.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'catalog-media',
    'catalog-media',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'private-documents',
    'private-documents',
    false,
    10485760,
    ARRAY['application/pdf']
  )
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'catalog_media_public_read') THEN
    CREATE POLICY "catalog_media_public_read" ON storage.objects
      FOR SELECT TO public
      USING (bucket_id = 'catalog-media');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'catalog_media_admin_insert') THEN
    CREATE POLICY "catalog_media_admin_insert" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'catalog-media' AND public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'catalog_media_admin_update') THEN
    CREATE POLICY "catalog_media_admin_update" ON storage.objects
      FOR UPDATE TO authenticated
      USING (bucket_id = 'catalog-media' AND public.is_admin())
      WITH CHECK (bucket_id = 'catalog-media' AND public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'catalog_media_admin_delete') THEN
    CREATE POLICY "catalog_media_admin_delete" ON storage.objects
      FOR DELETE TO authenticated
      USING (bucket_id = 'catalog-media' AND public.is_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'private_documents_admin_all') THEN
    CREATE POLICY "private_documents_admin_all" ON storage.objects
      FOR ALL TO authenticated
      USING (bucket_id = 'private-documents' AND public.is_admin())
      WITH CHECK (bucket_id = 'private-documents' AND public.is_admin());
  END IF;
END $$;

-- ============================================================================
-- SECTION 29: MINIMAL SAFE SEED DATA
-- ============================================================================
-- Only singleton store_settings (with tax/shipping marked incomplete) and the
-- confirmed top-level audience categories & collection groupings from
-- ref/PROJECT_OVERVIEW.md. Zero brands, products, suppliers, tax rates, or coupons.
INSERT INTO public.store_settings (
  id,
  store_name,
  tagline,
  currency,
  tax_configured,
  shipping_configured,
  cod_enabled
)
VALUES (
  1,
  'STRIDE STUDIO',
  'Step in Style',
  'INR',
  false,
  false,
  false
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
VALUES
  ('Men', 'men', 'audience', 1, true),
  ('Women', 'women', 'audience', 2, true),
  ('Kids', 'kids', 'audience', 3, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.collections (name, slug, group_name, sort_order, is_active)
VALUES
  ('Running', 'running', 'Sports & Performance', 1, true),
  ('Basketball', 'basketball', 'Sports & Performance', 2, true),
  ('Training', 'training', 'Sports & Performance', 3, true),
  ('Walking', 'walking', 'Sports & Performance', 4, true),
  ('Lifestyle Sneakers', 'lifestyle-sneakers', 'Lifestyle & Fashion', 5, true),
  ('Everyday Footwear', 'everyday-footwear', 'Lifestyle & Fashion', 6, true),
  ('Casual Collection', 'casual-collection', 'Lifestyle & Fashion', 7, true),
  ('Premium Collection', 'premium-collection', 'Lifestyle & Fashion', 8, true)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- SECTION 30: VERIFICATION QUERIES & OWNER BOOTSTRAP TEMPLATE
-- ============================================================================
-- Run these verification checks after executing database_setup.sql.
--
-- A. Verify all public tables have RLS enabled (expect 0 rows with rowsecurity = false):
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- B. Verify RLS policy counts per public table:
SELECT tablename, count(*) AS policy_count
FROM pg_policies
WHERE schemaname = 'public'
GROUP BY tablename
ORDER BY tablename;

-- C. Verify storage buckets & policies:
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('catalog-media', 'private-documents');

SELECT policyname, cmd
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
ORDER BY policyname;

-- D. Verify minimal seed state (store_settings + base audiences/collections):
SELECT store_name, currency, tax_configured, shipping_configured, cod_enabled FROM public.store_settings;
SELECT name, slug, kind FROM public.categories ORDER BY sort_order;
SELECT group_name, name, slug FROM public.collections ORDER BY sort_order;

-- E. FIRST ADMIN BOOTSTRAP (RUN MANUALLY AFTER CREATING AUTH USER IN DASHBOARD):
--    Step 1: Supabase Dashboard -> Authentication -> Users -> Add User (your email + strong password).
--    Step 2: Copy the new user's UUID from the Users table.
--    Step 3: Replace <PASTE_AUTH_USER_UUID_HERE> below and run in SQL Editor:
--
--    UPDATE / UPSERT the profile for that UUID (works whether user was created before or after this script):
--
--    INSERT INTO public.profiles (id, email, role, is_active)
--    SELECT id, email, 'admin'::public.user_role, true
--    FROM auth.users
--    WHERE id = '<PASTE_AUTH_USER_UUID_HERE>'
--    ON CONFLICT (id) DO UPDATE
--      SET role = 'admin'::public.user_role,
--          is_active = true,
--          updated_at = now();
--
--    Step 4: Verify admin assignment:
--    SELECT id, email, role, is_active FROM public.profiles WHERE role = 'admin';
-- ============================================================================
