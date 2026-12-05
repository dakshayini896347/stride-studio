-- ============================================================================
-- STRIDE STUDIO - PHASE 3A: STAFF MANAGEMENT & RBAC MIGRATION (HARDENED)
-- ============================================================================
-- Additive, non-destructive migration for Phase 3 (Staff Panel & Management).
--
-- Security & Correctness Hardening Summary:
--   1. Last Active Admin Concurrency Guard:
--      protect_last_active_admin() acquires a transaction-level advisory lock
--      (pg_advisory_xact_lock) and FOR UPDATE row locks in deterministic ID
--      order so concurrent demotions/deactivations/deletes cannot leave 0 active
--      administrators.
--   2. Order Staff Customer Privacy:
--      Order Staff have ZERO direct SELECT access on public.profiles (other
--      than own profile) and ZERO access on public.customer_addresses. Access to
--      orders/order_items/shipments/return_requests is scoped via
--      is_order_in_staff_scope(order_id), and customer summary details are
--      exposed only per single active fulfillment order via
--      get_order_fulfillment_customer(p_order_id).
--   3. Staff Task Audit & Assignment Protection:
--      staff_tasks_before_update() runs SECURITY INVOKER so current_user is the
--      actual caller, blocking staff from mutating id, title, description,
--      priority, assigned_to, assigned_role, entity_*, due_at, created_by,
--      created_at, completed_by, completed_at, or cancelling tasks.
--   4. Inventory Write Security:
--      Inventory write guards run SECURITY INVOKER (preserving caller
--      current_user) so direct PostgREST quantity updates and non-zero direct
--      inserts are blocked, while SECURITY DEFINER RPCs adjust_variant_stock()
--      (with GUC marker) and create_customer_order() remain preserved.
--   5. Existing RLS Interaction & Payment/Refund Boundary:
--      All existing Admin and Customer policies in database_setup.sql and
--      phase2_storefront_migration.sql remain intact; Manager cannot access
--      customer_addresses, alter customer review text/ratings, modify order
--      payment_status/payment_method, or process/authorize refunds (payment and
--      refund operations remain strictly Admin-only).
--   6. Record-Level Notification Authorization (Dependency-Ordered):
--      can_access_notification(entity_type, entity_id) is created AFTER
--      public.staff_tasks exists (end of Part 4) and BEFORE Part 6 policies,
--      verifying target record existence and fulfillment/task scope.
--   7. Migration Safety & Rerunnability:
--      All policies use DROP POLICY IF EXISTS + CREATE POLICY, all triggers use
--      DROP TRIGGER IF EXISTS + CREATE TRIGGER, and legacy v1 objects are
--      cleaned up safely before function updates.
--
-- IMPORTANT EXECUTION NOTES (Supabase SQL Editor / psql):
--   - Execute in two separate runs inside Supabase SQL Editor:
--       Step 1: Run ONLY Part 1 (the three ALTER TYPE ... ADD VALUE statements)
--               so PostgreSQL commits the new enum labels immediately.
--       Step 2: Run Parts 2 through 6 (BEGIN; ... COMMIT;).
--     Running Part 1 in the same uncommitted batch as Parts 2-6 triggers
--     PostgreSQL SQLSTATE 55P04 ("unsafe use of new value ...").
--   - Run Part 7 (Validation Queries) separately AFTER Step 2 completes.
--
-- ROLLBACK GUIDANCE:
--   - Reversible cleanly: drop public.staff_tasks, drop the Phase 3A triggers,
--     guard functions, scoped RPCs/helpers (is_internal_user, has_any_role,
--     is_order_in_staff_scope, get_order_fulfillment_customer,
--     can_access_notification, protect_last_active_admin), drop *_staff_* /
--     *_manager_* / catalog_media_manager_* policies, and restore original
--     prevent_profile_privilege_escalation() + adjust_variant_stock(...) from
--     database_setup.sql.
--   - NOT safely reversible in PostgreSQL without recreating the type:
--     enum values ('manager', 'inventory_staff', 'order_staff') added to
--     public.user_role. Reassign any rows holding those roles back to
--     'customer' or 'admin' before reverting application code.
-- ============================================================================

-- ============================================================================
-- PART 1: EXTEND public.user_role ENUM (MUST RUN OUTSIDE TRANSACTION BLOCK)
-- ============================================================================
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'manager';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'inventory_staff';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'order_staff';

BEGIN;

-- ============================================================================
-- CLEANUP OF REMOVED LEGACY / OBSOLETE DRAFT OBJECTS (RERUN SAFETY)
-- ============================================================================
DROP POLICY IF EXISTS "profiles_select_staff_scoped" ON public.profiles;
DROP POLICY IF EXISTS "customer_addresses_manager_select" ON public.customer_addresses;
DROP FUNCTION IF EXISTS public.is_order_customer(uuid);

-- ============================================================================
-- PART 2: NON-RECURSIVE RBAC HELPER FUNCTIONS & SCOPED ORDER CONTEXT RPC
-- ============================================================================

-- Preserves existing Admin-only boundary (database_setup.sql).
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

-- Returns true when caller is an active internal user (Admin or Staff).
CREATE OR REPLACE FUNCTION public.is_internal_user()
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
      AND p.role IN ('admin', 'manager', 'inventory_staff', 'order_staff')
      AND p.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_internal_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_internal_user() TO authenticated, service_role;

-- Returns true when caller is active and holds any role listed in p_roles.
CREATE OR REPLACE FUNCTION public.has_any_role(p_roles text[])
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
      AND p.is_active = true
      AND p.role::text = ANY (COALESCE(p_roles, ARRAY[]::text[]))
  );
$$;

REVOKE ALL ON FUNCTION public.has_any_role(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_any_role(text[]) TO authenticated, service_role;

-- Scopes Order Staff visibility to orders in active fulfillment or return
-- workflows (plus a 30-day active post-update window so recent status changes
-- remain visible to RETURNING / UI without exposing historical order archives).
-- SECURITY DEFINER prevents RLS recursion when referenced on public.orders.
CREATE OR REPLACE FUNCTION public.is_order_in_staff_scope(p_order_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = p_order_id
      AND (
        o.fulfillment_status IN (
          'pending'::public.order_fulfillment_status,
          'confirmed'::public.order_fulfillment_status,
          'processing'::public.order_fulfillment_status,
          'ready_to_ship'::public.order_fulfillment_status,
          'shipped'::public.order_fulfillment_status,
          'return_requested'::public.order_fulfillment_status
        )
        OR o.updated_at >= (now() - interval '30 days')
        OR EXISTS (
          SELECT 1
          FROM public.return_requests rr
          WHERE rr.order_id = o.id
            AND rr.status IN (
              'requested'::public.return_status,
              'approved'::public.return_status,
              'received'::public.return_status
            )
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_order_in_staff_scope(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_order_in_staff_scope(uuid) TO authenticated, service_role;

-- Single-order customer fulfillment context RPC for Order Staff / Manager / Admin.
-- Replaces directory-style customer profile browsing with per-order lookup
-- restricted strictly to authorized orders in active fulfillment scope.
CREATE OR REPLACE FUNCTION public.get_order_fulfillment_customer(p_order_id uuid)
RETURNS TABLE (
  order_id uuid,
  order_number text,
  fulfillment_status public.order_fulfillment_status,
  customer_name text,
  customer_email text,
  recipient_phone text,
  shipping_address_snapshot jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_any_role(ARRAY['admin', 'manager', 'order_staff']) THEN
    RAISE EXCEPTION 'Forbidden: order fulfillment authorization required'
      USING ERRCODE = '42501';
  END IF;

  IF p_order_id IS NULL THEN
    RAISE EXCEPTION 'p_order_id is required'
      USING ERRCODE = '22023';
  END IF;

  IF public.has_any_role(ARRAY['order_staff'])
     AND NOT public.has_any_role(ARRAY['admin', 'manager'])
     AND NOT public.is_order_in_staff_scope(p_order_id) THEN
    RAISE EXCEPTION 'Forbidden: order is outside authorized fulfillment scope'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    o.id AS order_id,
    o.order_number,
    o.fulfillment_status,
    COALESCE(NULLIF(trim(o.shipping_address_snapshot ->> 'full_name'), ''), p.full_name) AS customer_name,
    p.email AS customer_email,
    NULLIF(trim(o.shipping_address_snapshot ->> 'phone'), '') AS recipient_phone,
    o.shipping_address_snapshot
  FROM public.orders o
  JOIN public.profiles p ON p.id = o.user_id
  WHERE o.id = p_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_order_fulfillment_customer(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_order_fulfillment_customer(uuid) TO authenticated, service_role;

-- ============================================================================
-- PART 3: PROFILE PRIVILEGE-ESCALATION & LAST-ACTIVE-ADMIN TRIGGERS
-- ============================================================================

-- Hardens existing trigger function (trg_profiles_prevent_escalation) while
-- preserving signup defaults and Admin/service_role provisioning flows.
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.role := 'customer';
      NEW.is_active := true;
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.is_active = false THEN
        RAISE EXCEPTION 'Forbidden: inactive account cannot update profile'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Forbidden: role cannot be modified by non-admin users'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
        RAISE EXCEPTION 'Forbidden: is_active cannot be modified by non-admin users'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.email IS DISTINCT FROM OLD.email THEN
        RAISE EXCEPTION 'Forbidden: email cannot be modified directly'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Concurrent-safe protection preventing demotion, deactivation, or deletion of
-- the last active administrator.
-- Mechanism:
--   1. pg_advisory_xact_lock serializes all concurrent admin demotion/
--      deactivation/deletion transactions globally without row-lock deadlocks.
--   2. ORDER BY p.id FOR UPDATE locks remaining active admin rows under the
--      serialized window (also causing repeatable-read serialization error 40001
--      if another snapshot committed an overlapping change).
CREATE OR REPLACE FUNCTION public.protect_last_active_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_other_active_admins integer;
BEGIN
  IF OLD.role = 'admin' AND OLD.is_active = true THEN
    IF TG_OP = 'DELETE' OR NEW.role IS DISTINCT FROM 'admin' OR NEW.is_active = false THEN
      PERFORM pg_advisory_xact_lock(hashtext('stride_studio_last_active_admin'));

      SELECT COUNT(*)
      INTO v_other_active_admins
      FROM (
        SELECT p.id
        FROM public.profiles p
        WHERE p.role = 'admin'
          AND p.is_active = true
          AND p.id <> OLD.id
        ORDER BY p.id
        FOR UPDATE
      ) active_admins;

      IF v_other_active_admins = 0 THEN
        RAISE EXCEPTION 'Forbidden: cannot demote, deactivate, or delete the last active administrator'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_protect_last_admin ON public.profiles;
CREATE TRIGGER trg_profiles_protect_last_admin
  BEFORE UPDATE OR DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_last_active_admin();

-- ============================================================================
-- PART 4: LIGHTWEIGHT INTERNAL STAFF TASKS TABLE & TRIGGERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.staff_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  description text,
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  assigned_role public.user_role
    CHECK (
      assigned_role IS NULL
      OR assigned_role IN ('admin', 'manager', 'inventory_staff', 'order_staff')
    ),
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  entity_type text,
  entity_id uuid,
  due_at timestamptz,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  completed_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_staff_tasks_assignment_target
    CHECK (assigned_to IS NOT NULL OR assigned_role IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_staff_tasks_status_created
  ON public.staff_tasks (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_tasks_assigned_to_status
  ON public.staff_tasks (assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_staff_tasks_assigned_role_status
  ON public.staff_tasks (assigned_role, status);

-- SECURITY INVOKER so auth.uid() & current_user remain native to the caller.
CREATE OR REPLACE FUNCTION public.staff_tasks_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'anon' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_user = 'authenticated' THEN
    NEW.created_by := auth.uid();
    NEW.created_at := now();
    NEW.updated_at := now();
  ELSE
    NEW.created_by := COALESCE(auth.uid(), NEW.created_by);
  END IF;

  IF NEW.status = 'completed' THEN
    NEW.completed_by := COALESCE(auth.uid(), NEW.completed_by);
    NEW.completed_at := now();
  ELSE
    NEW.completed_by := NULL;
    NEW.completed_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- SECURITY INVOKER (CRITICAL): preserves current_user = 'authenticated' on
-- PostgREST updates so operational staff cannot modify audit or assignment columns.
CREATE OR REPLACE FUNCTION public.staff_tasks_before_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'anon' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_user = 'authenticated'
     AND NOT public.has_any_role(ARRAY['admin', 'manager']) THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.priority IS DISTINCT FROM OLD.priority
       OR NEW.assigned_role IS DISTINCT FROM OLD.assigned_role
       OR NEW.assigned_to IS DISTINCT FROM OLD.assigned_to
       OR NEW.entity_type IS DISTINCT FROM OLD.entity_type
       OR NEW.entity_id IS DISTINCT FROM OLD.entity_id
       OR NEW.due_at IS DISTINCT FROM OLD.due_at
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.completed_by IS DISTINCT FROM OLD.completed_by
       OR NEW.completed_at IS DISTINCT FROM OLD.completed_at THEN
      RAISE EXCEPTION 'Forbidden: staff members can only update task status'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.status = 'cancelled' THEN
      RAISE EXCEPTION 'Forbidden: cancelled tasks cannot be modified by staff'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.status NOT IN ('open', 'in_progress', 'completed') THEN
      RAISE EXCEPTION 'Forbidden: only admin or manager can set status to %', NEW.status
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Server-authoritative completion metadata (never trust client-supplied audit timestamps)
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    NEW.completed_by := COALESCE(auth.uid(), NEW.completed_by);
    NEW.completed_at := now();
  ELSIF NEW.status = 'completed' AND OLD.status = 'completed' THEN
    NEW.completed_by := OLD.completed_by;
    NEW.completed_at := OLD.completed_at;
  ELSIF NEW.status IN ('open', 'in_progress', 'cancelled') THEN
    NEW.completed_by := NULL;
    NEW.completed_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_staff_tasks_set_updated_at ON public.staff_tasks;
CREATE TRIGGER trg_staff_tasks_set_updated_at
  BEFORE UPDATE ON public.staff_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_staff_tasks_before_insert ON public.staff_tasks;
CREATE TRIGGER trg_staff_tasks_before_insert
  BEFORE INSERT ON public.staff_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.staff_tasks_before_insert();

DROP TRIGGER IF EXISTS trg_staff_tasks_before_update ON public.staff_tasks;
CREATE TRIGGER trg_staff_tasks_before_update
  BEFORE UPDATE ON public.staff_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.staff_tasks_before_update();

ALTER TABLE public.staff_tasks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.staff_tasks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_tasks TO authenticated, service_role;

-- Record-level notification authorization helper.
-- Placed here after public.staff_tasks is created so LANGUAGE sql relation
-- validation succeeds cleanly on initial migration runs, and before Part 6 RLS.
CREATE OR REPLACE FUNCTION public.can_access_notification(
  p_entity_type text,
  p_entity_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    CASE
      WHEN public.is_admin() THEN true

      WHEN public.has_any_role(ARRAY['manager']) THEN
        p_entity_id IS NOT NULL
        AND (
          (p_entity_type = 'order' AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = p_entity_id))
          OR (p_entity_type = 'shipment' AND EXISTS (SELECT 1 FROM public.shipments s WHERE s.id = p_entity_id))
          OR (p_entity_type = 'return_request' AND EXISTS (SELECT 1 FROM public.return_requests rr WHERE rr.id = p_entity_id))
          OR (p_entity_type = 'product_variant' AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.id = p_entity_id))
          OR (p_entity_type = 'inventory' AND EXISTS (SELECT 1 FROM public.inventory i WHERE i.id = p_entity_id OR i.variant_id = p_entity_id))
          OR (p_entity_type = 'product' AND EXISTS (SELECT 1 FROM public.products pr WHERE pr.id = p_entity_id))
          OR (p_entity_type = 'product_review' AND EXISTS (SELECT 1 FROM public.product_reviews r WHERE r.id = p_entity_id))
          OR (p_entity_type = 'staff_task' AND EXISTS (SELECT 1 FROM public.staff_tasks st WHERE st.id = p_entity_id))
        )

      WHEN public.has_any_role(ARRAY['inventory_staff']) THEN
        p_entity_id IS NOT NULL
        AND (
          (p_entity_type = 'product_variant' AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.id = p_entity_id))
          OR (p_entity_type = 'inventory' AND EXISTS (SELECT 1 FROM public.inventory i WHERE i.id = p_entity_id OR i.variant_id = p_entity_id))
          OR (p_entity_type = 'product' AND EXISTS (SELECT 1 FROM public.products pr WHERE pr.id = p_entity_id))
          OR (
            p_entity_type = 'staff_task'
            AND EXISTS (
              SELECT 1
              FROM public.staff_tasks st
              WHERE st.id = p_entity_id
                AND (
                  st.assigned_to = auth.uid()
                  OR (st.assigned_to IS NULL AND st.assigned_role = 'inventory_staff'::public.user_role)
                )
            )
          )
        )

      WHEN public.has_any_role(ARRAY['order_staff']) THEN
        p_entity_id IS NOT NULL
        AND (
          (p_entity_type = 'order' AND public.is_order_in_staff_scope(p_entity_id))
          OR (
            p_entity_type = 'shipment'
            AND EXISTS (
              SELECT 1
              FROM public.shipments s
              WHERE s.id = p_entity_id
                AND public.is_order_in_staff_scope(s.order_id)
            )
          )
          OR (
            p_entity_type = 'return_request'
            AND EXISTS (
              SELECT 1
              FROM public.return_requests rr
              WHERE rr.id = p_entity_id
                AND public.is_order_in_staff_scope(rr.order_id)
            )
          )
          OR (
            p_entity_type = 'staff_task'
            AND EXISTS (
              SELECT 1
              FROM public.staff_tasks st
              WHERE st.id = p_entity_id
                AND (
                  st.assigned_to = auth.uid()
                  OR (st.assigned_to IS NULL AND st.assigned_role = 'order_staff'::public.user_role)
                )
            )
          )
        )

      ELSE false
    END;
$$;

REVOKE ALL ON FUNCTION public.can_access_notification(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_notification(text, uuid) TO authenticated, service_role;

-- ============================================================================
-- PART 5: SAFE STOCK RPC & OPERATIONAL WRITE-GUARD TRIGGERS
-- ============================================================================

-- Expands adjust_variant_stock authorization from is_admin() to active
-- admin, manager, and inventory_staff while keeping signature & audit trail exact.
-- Runs SECURITY DEFINER (postgres owner), so inventory triggers see current_user = 'postgres'
-- AND additionally sets transaction-local stride.inventory_rpc marker.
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
  IF NOT public.has_any_role(ARRAY['admin', 'manager', 'inventory_staff']) THEN
    RAISE EXCEPTION 'Forbidden: inventory adjustment authorization required'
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

  PERFORM set_config('stride.inventory_rpc', 'adjust_variant_stock', true);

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

  PERFORM set_config('stride.inventory_rpc', '', true);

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

-- SECURITY INVOKER: Blocks direct PostgREST INSERT with non-zero stock quantity.
-- Zero-stock initialization rows (InventoryPage / ProductEditorModal) continue
-- to work cleanly; positive initial stock must use adjust_variant_stock().
CREATE OR REPLACE FUNCTION public.guard_inventory_direct_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'anon' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_user = 'authenticated' AND NEW.quantity <> 0 THEN
    RAISE EXCEPTION 'Forbidden: new inventory rows must start at quantity 0; use adjust_variant_stock() to add stock'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inventory_guard_direct_insert ON public.inventory;
CREATE TRIGGER trg_inventory_guard_direct_insert
  BEFORE INSERT ON public.inventory
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_inventory_direct_insert();

-- SECURITY INVOKER (CRITICAL): When PostgREST runs UPDATE on inventory,
-- current_user IS 'authenticated', so direct quantity tampering is blocked for
-- all API callers while low_stock_threshold updates remain allowed.
-- Meanwhile SECURITY DEFINER RPCs adjust_variant_stock() and Phase 2
-- create_customer_order() execute as postgres (current_user <> 'authenticated'),
-- preserving stock adjustment and checkout deduction cleanly.
CREATE OR REPLACE FUNCTION public.guard_inventory_direct_quantity_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'anon' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_user = 'authenticated' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.variant_id IS DISTINCT FROM OLD.variant_id THEN
      RAISE EXCEPTION 'Forbidden: inventory identifiers cannot be altered'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.quantity IS DISTINCT FROM OLD.quantity THEN
      RAISE EXCEPTION 'Forbidden: use adjust_variant_stock() to adjust stock quantity'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inventory_guard_direct_qty ON public.inventory;
CREATE TRIGGER trg_inventory_guard_direct_qty
  BEFORE UPDATE ON public.inventory
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_inventory_direct_quantity_update();

-- SECURITY INVOKER: Enforces field-level protections on direct PostgREST updates
-- to public.orders by Order Staff and Managers. Payment status/method edits and
-- refund status transitions remain strictly Admin-only.
CREATE OR REPLACE FUNCTION public.guard_staff_order_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'anon' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_user = 'authenticated' AND NOT public.is_admin() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.order_number IS DISTINCT FROM OLD.order_number
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.currency IS DISTINCT FROM OLD.currency
       OR NEW.subtotal_amount IS DISTINCT FROM OLD.subtotal_amount
       OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
       OR NEW.shipping_amount IS DISTINCT FROM OLD.shipping_amount
       OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount
       OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
       OR NEW.coupon_id IS DISTINCT FROM OLD.coupon_id
       OR NEW.coupon_code_snapshot IS DISTINCT FROM OLD.coupon_code_snapshot
       OR NEW.shipping_address_snapshot IS DISTINCT FROM OLD.shipping_address_snapshot
       OR NEW.billing_address_snapshot IS DISTINCT FROM OLD.billing_address_snapshot
       OR NEW.place_of_supply_state IS DISTINCT FROM OLD.place_of_supply_state
       OR NEW.customer_notes IS DISTINCT FROM OLD.customer_notes
       OR NEW.placed_at IS DISTINCT FROM OLD.placed_at
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Forbidden: historical order snapshots and totals cannot be altered'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.payment_status IS DISTINCT FROM OLD.payment_status
       OR NEW.payment_method IS DISTINCT FROM OLD.payment_method THEN
      RAISE EXCEPTION 'Forbidden: payment status and payment method updates require admin authorization'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.fulfillment_status = 'refunded'
       AND OLD.fulfillment_status IS DISTINCT FROM 'refunded' THEN
      RAISE EXCEPTION 'Forbidden: refunds require admin authorization'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.fulfillment_status = 'refunded'
       AND NEW.fulfillment_status IS DISTINCT FROM 'refunded' THEN
      RAISE EXCEPTION 'Forbidden: refunded orders cannot be reopened by staff'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_guard_staff_update ON public.orders;
CREATE TRIGGER trg_orders_guard_staff_update
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_staff_order_update();

-- SECURITY INVOKER: Prevents staff (both Order Staff and Managers) from
-- modifying refund_amount or issuing 'refunded' status on return_requests.
-- Financial refunds remain strictly Admin-only.
CREATE OR REPLACE FUNCTION public.guard_staff_return_request_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'anon' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_user = 'authenticated' AND NOT public.is_admin() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.order_id IS DISTINCT FROM OLD.order_id
       OR NEW.order_item_id IS DISTINCT FROM OLD.order_item_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.request_type IS DISTINCT FROM OLD.request_type
       OR NEW.requested_variant_id IS DISTINCT FROM OLD.requested_variant_id
       OR NEW.reason IS DISTINCT FROM OLD.reason
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Forbidden: return request core details cannot be altered'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.refund_amount IS DISTINCT FROM OLD.refund_amount THEN
      RAISE EXCEPTION 'Forbidden: refund_amount requires admin authorization'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.status = 'refunded' AND OLD.status IS DISTINCT FROM 'refunded' THEN
      RAISE EXCEPTION 'Forbidden: return refund completion requires admin authorization'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_return_requests_guard_staff_update ON public.return_requests;
CREATE TRIGGER trg_return_requests_guard_staff_update
  BEFORE UPDATE ON public.return_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_staff_return_request_update();

-- SECURITY INVOKER: Ensures staff marking notifications read cannot alter payload
-- fields and keeps read_at server-managed.
CREATE OR REPLACE FUNCTION public.guard_staff_notification_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'anon' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_user = 'authenticated' AND NOT public.is_admin() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.message IS DISTINCT FROM OLD.message
       OR NEW.severity IS DISTINCT FROM OLD.severity
       OR NEW.entity_type IS DISTINCT FROM OLD.entity_type
       OR NEW.entity_id IS DISTINCT FROM OLD.entity_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Forbidden: staff can only mark notifications read/unread'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.is_read = true AND OLD.is_read = false THEN
      NEW.read_at := now();
    ELSIF NEW.is_read = false THEN
      NEW.read_at := NULL;
    ELSE
      NEW.read_at := OLD.read_at;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_notifications_guard_staff_update ON public.admin_notifications;
CREATE TRIGGER trg_admin_notifications_guard_staff_update
  BEFORE UPDATE ON public.admin_notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_staff_notification_update();

-- SECURITY INVOKER: Ensures Managers moderating product reviews can only change
-- moderation fields and cannot alter customer ratings, text, or verified status.
CREATE OR REPLACE FUNCTION public.guard_manager_product_review_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'anon' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_user = 'authenticated' AND NOT public.is_admin() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.product_id IS DISTINCT FROM OLD.product_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.order_id IS DISTINCT FROM OLD.order_id
       OR NEW.rating IS DISTINCT FROM OLD.rating
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.body IS DISTINCT FROM OLD.body
       OR NEW.is_verified_purchase IS DISTINCT FROM OLD.is_verified_purchase
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Forbidden: managers can only update review moderation status'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status THEN
      NEW.moderated_by := auth.uid();
      NEW.moderated_at := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_product_reviews_guard_manager_update ON public.product_reviews;
CREATE TRIGGER trg_product_reviews_guard_manager_update
  BEFORE UPDATE ON public.product_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_manager_product_review_update();

-- ============================================================================
-- PART 6: ADDITIVE ROLE-SCOPED RLS POLICIES (ADMIN & CUSTOMER POLICIES KEPT)
-- ============================================================================

-- 6A. Profiles:
--   - Admin: all profiles (existing profiles_select_own_or_admin / update / insert)
--   - Customer, Inventory Staff, Order Staff: ONLY own profile (id = auth.uid())
--   - Manager: internal team roster (for task assignment) + order-linked customer
--     profiles only (never full arbitrary signup directory; zero customer_addresses)
CREATE POLICY "profiles_select_staff_scoped" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['manager'])
    AND (
      profiles.role IN ('admin', 'manager', 'inventory_staff', 'order_staff')
      OR (
        profiles.role = 'customer'
        AND EXISTS (
          SELECT 1
          FROM public.orders o
          WHERE o.user_id = profiles.id
        )
      )
    )
  );

-- 6B. Catalog & Suppliers:
--   - Manager: full CRUD on catalog & suppliers
--   - Inventory Staff: read all SKUs/variants/brands/categories/collections/suppliers
--     including inactive/draft items (writes remain Admin/Manager only)
DO $$
DECLARE
  v_tbl text;
  v_catalog_tables text[] := ARRAY[
    'brands',
    'categories',
    'collections',
    'suppliers',
    'products',
    'product_categories',
    'product_collections',
    'product_suppliers',
    'product_images',
    'product_variants'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_catalog_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', v_tbl || '_manager_all', v_tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.has_any_role(ARRAY[''manager''])) WITH CHECK (public.has_any_role(ARRAY[''manager'']));',
      v_tbl || '_manager_all',
      v_tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', v_tbl || '_inventory_staff_select', v_tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.has_any_role(ARRAY[''inventory_staff'']));',
      v_tbl || '_inventory_staff_select',
      v_tbl
    );
  END LOOP;
END $$;

-- 6C. Inventory & Append-Only Stock Movements:
--   - Manager & Inventory Staff:
--       * SELECT inventory rows
--       * INSERT zero-quantity rows only (enforced by WITH CHECK + trigger)
--       * UPDATE low_stock_threshold only (quantity blocked by trigger)
--       * SELECT stock_movements audit history (no direct INSERT)
DROP POLICY IF EXISTS "inventory_staff_select" ON public.inventory;
CREATE POLICY "inventory_staff_select" ON public.inventory
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['manager', 'inventory_staff']));

DROP POLICY IF EXISTS "inventory_staff_insert" ON public.inventory;
CREATE POLICY "inventory_staff_insert" ON public.inventory
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['manager', 'inventory_staff'])
    AND quantity = 0
  );

DROP POLICY IF EXISTS "inventory_staff_update" ON public.inventory;
CREATE POLICY "inventory_staff_update" ON public.inventory
  FOR UPDATE TO authenticated
  USING (public.has_any_role(ARRAY['manager', 'inventory_staff']))
  WITH CHECK (public.has_any_role(ARRAY['manager', 'inventory_staff']));

DROP POLICY IF EXISTS "stock_movements_staff_select" ON public.stock_movements;
CREATE POLICY "stock_movements_staff_select" ON public.stock_movements
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['manager', 'inventory_staff']));

-- 6D. Orders, Order Items, Shipments & Return Requests:
--   - Manager: full operational order/shipment/return visibility & updates
--   - Order Staff: scoped strictly to active/recent fulfillment scope via
--     is_order_in_staff_scope(order_id); financial fields & refunds blocked
DROP POLICY IF EXISTS "orders_staff_select" ON public.orders;
CREATE POLICY "orders_staff_select" ON public.orders
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(id)
    )
  );

DROP POLICY IF EXISTS "orders_staff_update" ON public.orders;
CREATE POLICY "orders_staff_update" ON public.orders
  FOR UPDATE TO authenticated
  USING (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(id)
    )
  )
  WITH CHECK (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(id)
    )
  );

DROP POLICY IF EXISTS "order_items_staff_select" ON public.order_items;
CREATE POLICY "order_items_staff_select" ON public.order_items
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(order_id)
    )
  );

DROP POLICY IF EXISTS "shipments_staff_select" ON public.shipments;
CREATE POLICY "shipments_staff_select" ON public.shipments
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(order_id)
    )
  );

DROP POLICY IF EXISTS "shipments_staff_insert" ON public.shipments;
CREATE POLICY "shipments_staff_insert" ON public.shipments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(order_id)
    )
  );

DROP POLICY IF EXISTS "shipments_staff_update" ON public.shipments;
CREATE POLICY "shipments_staff_update" ON public.shipments
  FOR UPDATE TO authenticated
  USING (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(order_id)
    )
  )
  WITH CHECK (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(order_id)
    )
  );

DROP POLICY IF EXISTS "return_requests_staff_select" ON public.return_requests;
CREATE POLICY "return_requests_staff_select" ON public.return_requests
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(order_id)
    )
  );

DROP POLICY IF EXISTS "return_requests_staff_update" ON public.return_requests;
CREATE POLICY "return_requests_staff_update" ON public.return_requests
  FOR UPDATE TO authenticated
  USING (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(order_id)
    )
  )
  WITH CHECK (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.has_any_role(ARRAY['order_staff'])
      AND public.is_order_in_staff_scope(order_id)
    )
  );

-- 6E. Manager Merchandising & Operational Support Reads
--     (Note: customer_addresses remains strictly owner + Admin only;
--      tax_classes, tax_rates, shipping_*, store_settings, payments writes,
--      and invoices writes remain strictly Admin only.)
DO $$
DECLARE
  v_tbl text;
  v_manager_merch_tables text[] := ARRAY[
    'coupons',
    'coupon_categories',
    'coupon_products',
    'banners'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_manager_merch_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', v_tbl || '_manager_all', v_tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.has_any_role(ARRAY[''manager''])) WITH CHECK (public.has_any_role(ARRAY[''manager'']));',
      v_tbl || '_manager_all',
      v_tbl
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS "product_reviews_manager_select" ON public.product_reviews;
CREATE POLICY "product_reviews_manager_select" ON public.product_reviews
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['manager']));

DROP POLICY IF EXISTS "product_reviews_manager_update" ON public.product_reviews;
CREATE POLICY "product_reviews_manager_update" ON public.product_reviews
  FOR UPDATE TO authenticated
  USING (public.has_any_role(ARRAY['manager']))
  WITH CHECK (public.has_any_role(ARRAY['manager']));

DROP POLICY IF EXISTS "payments_manager_select" ON public.payments;
CREATE POLICY "payments_manager_select" ON public.payments
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['manager']));

DROP POLICY IF EXISTS "invoices_manager_select" ON public.invoices;
CREATE POLICY "invoices_manager_select" ON public.invoices
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['manager']));

DROP POLICY IF EXISTS "invoice_items_manager_select" ON public.invoice_items;
CREATE POLICY "invoice_items_manager_select" ON public.invoice_items
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['manager']));

-- 6F. Admin Notifications: Record-Level Authorization + Read-Toggle Only
DROP POLICY IF EXISTS "admin_notifications_staff_select" ON public.admin_notifications;
CREATE POLICY "admin_notifications_staff_select" ON public.admin_notifications
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['manager', 'inventory_staff', 'order_staff'])
    AND public.can_access_notification(entity_type, entity_id)
  );

DROP POLICY IF EXISTS "admin_notifications_staff_update" ON public.admin_notifications;
CREATE POLICY "admin_notifications_staff_update" ON public.admin_notifications
  FOR UPDATE TO authenticated
  USING (
    public.has_any_role(ARRAY['manager', 'inventory_staff', 'order_staff'])
    AND public.can_access_notification(entity_type, entity_id)
  )
  WITH CHECK (
    public.has_any_role(ARRAY['manager', 'inventory_staff', 'order_staff'])
    AND public.can_access_notification(entity_type, entity_id)
  );

-- 6G. Append-Only Activity Logs:
--   - Manager reads all activity logs; operational staff read only their own actor_id
--   - All active internal staff may insert logs attributed exclusively to auth.uid()
DROP POLICY IF EXISTS "activity_logs_staff_select" ON public.activity_logs;
CREATE POLICY "activity_logs_staff_select" ON public.activity_logs
  FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['manager'])
    OR (
      public.is_internal_user()
      AND actor_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "activity_logs_staff_insert" ON public.activity_logs;
CREATE POLICY "activity_logs_staff_insert" ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_internal_user()
    AND actor_id = auth.uid()
  );

-- 6H. Staff Tasks RLS Policies
DROP POLICY IF EXISTS "staff_tasks_admin_manager_all" ON public.staff_tasks;
CREATE POLICY "staff_tasks_admin_manager_all" ON public.staff_tasks
  FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['admin', 'manager']))
  WITH CHECK (public.has_any_role(ARRAY['admin', 'manager']));

DROP POLICY IF EXISTS "staff_tasks_assignee_select" ON public.staff_tasks;
CREATE POLICY "staff_tasks_assignee_select" ON public.staff_tasks
  FOR SELECT TO authenticated
  USING (
    public.is_internal_user()
    AND (
      assigned_to = auth.uid()
      OR (
        assigned_to IS NULL
        AND assigned_role IS NOT NULL
        AND public.has_any_role(ARRAY[assigned_role::text])
      )
    )
  );

DROP POLICY IF EXISTS "staff_tasks_assignee_update" ON public.staff_tasks;
CREATE POLICY "staff_tasks_assignee_update" ON public.staff_tasks
  FOR UPDATE TO authenticated
  USING (
    public.is_internal_user()
    AND status <> 'cancelled'
    AND (
      assigned_to = auth.uid()
      OR (
        assigned_to IS NULL
        AND assigned_role IS NOT NULL
        AND public.has_any_role(ARRAY[assigned_role::text])
      )
    )
  )
  WITH CHECK (
    public.is_internal_user()
    AND status IN ('open', 'in_progress', 'completed')
    AND (
      assigned_to = auth.uid()
      OR (
        assigned_to IS NULL
        AND assigned_role IS NOT NULL
        AND public.has_any_role(ARRAY[assigned_role::text])
      )
    )
  );

-- 6I. Storage Objects: Manager catalog-media writes (private-documents remains Admin-only)
DROP POLICY IF EXISTS "catalog_media_manager_insert" ON storage.objects;
CREATE POLICY "catalog_media_manager_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'catalog-media' AND public.has_any_role(ARRAY['manager']));

DROP POLICY IF EXISTS "catalog_media_manager_update" ON storage.objects;
CREATE POLICY "catalog_media_manager_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'catalog-media' AND public.has_any_role(ARRAY['manager']))
  WITH CHECK (bucket_id = 'catalog-media' AND public.has_any_role(ARRAY['manager']));

DROP POLICY IF EXISTS "catalog_media_manager_delete" ON storage.objects;
CREATE POLICY "catalog_media_manager_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'catalog-media' AND public.has_any_role(ARRAY['manager']));

COMMIT;

-- ============================================================================
-- PART 7: POST-MIGRATION VALIDATION QUERIES (READ-ONLY - RUN SEPARATELY)
-- ============================================================================
/*
-- 1. Verify all 5 user_role enum values exist in order
SELECT enumsortorder, enumlabel
FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public' AND t.typname = 'user_role'
ORDER BY enumsortorder;

-- 2. Verify active admin count (must be >= 1) and existing role distribution
SELECT role, is_active, COUNT(*) AS account_count
FROM public.profiles
GROUP BY role, is_active
ORDER BY role, is_active DESC;

-- 3. Verify functions, security mode (prosecdef), and search_path = public
SELECT p.proname, p.prosecdef, p.proconfig
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'is_admin',
    'is_internal_user',
    'has_any_role',
    'is_order_in_staff_scope',
    'get_order_fulfillment_customer',
    'can_access_notification',
    'prevent_profile_privilege_escalation',
    'protect_last_active_admin',
    'adjust_variant_stock',
    'guard_inventory_direct_insert',
    'guard_inventory_direct_quantity_update',
    'guard_staff_order_update',
    'guard_staff_return_request_update',
    'guard_staff_notification_update',
    'guard_manager_product_review_update',
    'staff_tasks_before_insert',
    'staff_tasks_before_update'
  )
ORDER BY p.proname;

-- 4. Verify removed legacy function is_order_customer does not exist
SELECT COUNT(*) AS legacy_fn_count
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'is_order_customer';

-- 5. Verify RLS is enabled on public.staff_tasks and core tables
SELECT relname, relrowsecurity
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND relname IN ('profiles', 'staff_tasks', 'orders', 'inventory', 'stock_movements', 'admin_notifications', 'activity_logs')
ORDER BY relname;

-- 6. Verify all triggers on protected tables (zero duplicate triggers)
SELECT event_object_table AS table_name, trigger_name, action_timing, event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND event_object_table IN ('profiles', 'staff_tasks', 'inventory', 'orders', 'return_requests', 'admin_notifications', 'product_reviews')
ORDER BY event_object_table, trigger_name;

-- 7. Verify new policies across public and storage.objects
SELECT schemaname, tablename, policyname, cmd
FROM pg_policies
WHERE (schemaname = 'public' AND (policyname LIKE '%staff%' OR policyname LIKE '%manager%'))
   OR (schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'catalog_media_manager_%')
ORDER BY schemaname, tablename, policyname;

-- 8. Verify anon role has zero privileges on staff_tasks and profiles
SELECT table_schema, table_name, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('staff_tasks', 'profiles')
  AND grantee = 'anon';
*/
