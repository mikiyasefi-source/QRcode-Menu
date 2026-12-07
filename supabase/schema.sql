-- ============================================================================
-- MESKEREM HOTEL QR CODE MENU & ROOM FOOD ORDERING SYSTEM
-- Complete Supabase PostgreSQL Schema, Enums, Triggers, RLS, RPCs & Seed Data
-- Version: 1.0 (aligned with SRS v1.0)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. ENUMS
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE staff_role AS ENUM ('kitchen', 'manager');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE room_status AS ENUM ('Available', 'Occupied', 'Maintenance');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE order_status AS ENUM (
    'Pending',
    'Accepted',
    'Preparing',
    'Ready',
    'Delivered',
    'Cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. SEQUENCE FOR HUMAN-READABLE ORDER NUMBERS (MH-000123)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS order_number_seq START WITH 101 INCREMENT BY 1;

-- ----------------------------------------------------------------------------
-- 3. CORE TABLES (9 REQUIRED TABLES WITH UUID PRIMARY KEYS)
-- ----------------------------------------------------------------------------

-- 3.1 profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT 'Hotel Staff',
  role staff_role NOT NULL DEFAULT 'kitchen',
  active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.2 rooms
CREATE TABLE IF NOT EXISTS public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_number text NOT NULL UNIQUE,
  floor_label text NOT NULL DEFAULT '1st Floor',
  status room_status NOT NULL DEFAULT 'Available',
  qr_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.3 menu_categories
CREATE TABLE IF NOT EXISTS public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.4 menu_items
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.menu_categories(id) ON DELETE RESTRICT,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  image_url text,
  available boolean NOT NULL DEFAULT true,
  featured boolean NOT NULL DEFAULT false,
  prep_minutes integer NOT NULL DEFAULT 15 CHECK (prep_minutes > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.5 orders
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE RESTRICT,
  customer_note text NOT NULL DEFAULT '',
  status order_status NOT NULL DEFAULT 'Pending',
  subtotal numeric(10, 2) NOT NULL CHECK (subtotal >= 0),
  total numeric(10, 2) NOT NULL CHECK (total >= 0),
  tracking_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(20), 'hex'),
  idempotency_key text NOT NULL UNIQUE,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  preparing_at timestamptz,
  ready_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.6 order_items (Immutable historical snapshots)
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  item_name_snapshot text NOT NULL,
  unit_price_snapshot numeric(10, 2) NOT NULL CHECK (unit_price_snapshot >= 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  line_total numeric(10, 2) NOT NULL CHECK (line_total >= 0),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3.7 notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_profile_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_role staff_role,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3.8 audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3.9 app_settings
CREATE TABLE IF NOT EXISTS public.app_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  value_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. INDEXES
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_profiles_role_active ON public.profiles(role, active);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON public.rooms(status);
CREATE INDEX IF NOT EXISTS idx_menu_items_category ON public.menu_items(category_id, available);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON public.orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_room_created ON public.orders(room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_tracking_lookup ON public.orders(order_number, tracking_token);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications(read_at) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. UTILITY & ROLE HELPER FUNCTIONS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_staff_role(target_role staff_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND active = true AND role = target_role
  );
$$;

CREATE OR REPLACE FUNCTION public.current_staff_role()
RETURNS staff_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles
  WHERE id = auth.uid() AND active = true
  LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 6. TRIGGERS (updated_at, auth profile creation, audit trail)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_rooms_updated_at ON public.rooms;
CREATE TRIGGER trg_rooms_updated_at
  BEFORE UPDATE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_menu_categories_updated_at ON public.menu_categories;
CREATE TRIGGER trg_menu_categories_updated_at
  BEFORE UPDATE ON public.menu_categories
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_menu_items_updated_at ON public.menu_items;
CREATE TRIGGER trg_menu_items_updated_at
  BEFORE UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER trg_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Auth user -> profile trigger (public signups default inactive; Edge Function sets metadata)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role staff_role := 'kitchen';
  v_active boolean := false;
  v_name text;
BEGIN
  IF (NEW.raw_user_meta_data ->> 'role') IN ('kitchen', 'manager') THEN
    v_role := (NEW.raw_user_meta_data ->> 'role')::staff_role;
  END IF;

  IF (NEW.raw_user_meta_data ->> 'active') IS NOT NULL THEN
    v_active := (NEW.raw_user_meta_data ->> 'active')::boolean;
  END IF;

  v_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(COALESCE(NEW.email, 'staff'), '@', 1));

  INSERT INTO public.profiles (id, email, full_name, role, active)
  VALUES (NEW.id, COALESCE(NEW.email, ''), v_name, v_role, v_active)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = EXCLUDED.full_name;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Automatic audit logging for menu items, rooms, and staff profiles
CREATE OR REPLACE FUNCTION public.log_entity_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_action text;
  v_entity_id uuid;
  v_meta jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := TG_TABLE_NAME || '_created';
    v_entity_id := NEW.id;
    v_meta := to_jsonb(NEW);
  ELSIF TG_OP = 'UPDATE' THEN
    v_action := TG_TABLE_NAME || '_updated';
    v_entity_id := NEW.id;
    v_meta := jsonb_build_object('before', to_jsonb(OLD), 'after', to_jsonb(NEW));
  ELSE
    v_action := TG_TABLE_NAME || '_deleted';
    v_entity_id := OLD.id;
    v_meta := to_jsonb(OLD);
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata_json)
  VALUES (auth.uid(), v_action, TG_TABLE_NAME, v_entity_id, v_meta);

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_menu_items ON public.menu_items;
CREATE TRIGGER trg_audit_menu_items
  AFTER INSERT OR UPDATE OR DELETE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.log_entity_audit();

DROP TRIGGER IF EXISTS trg_audit_rooms ON public.rooms;
CREATE TRIGGER trg_audit_rooms
  AFTER INSERT OR UPDATE OR DELETE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.log_entity_audit();

DROP TRIGGER IF EXISTS trg_audit_profiles ON public.profiles;
CREATE TRIGGER trg_audit_profiles
  AFTER UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.log_entity_audit();

-- ----------------------------------------------------------------------------
-- 7. SECURITY DEFINER RPCS (TRANSACTIONAL ORDERING, STATUS MACHINE, TRACKING)
-- ----------------------------------------------------------------------------

-- 7.1 Validate room QR token safely for anonymous guests
CREATE OR REPLACE FUNCTION public.validate_room_qr(p_qr_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room public.rooms%ROWTYPE;
BEGIN
  IF p_qr_token IS NULL OR length(trim(p_qr_token)) < 4 THEN
    RETURN jsonb_build_object(
      'valid', false,
      'reason', 'QR code is invalid. Please select your room manually or contact reception.'
    );
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE qr_token = trim(p_qr_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'valid', false,
      'reason', 'QR code is invalid. Please select your room manually or contact reception.'
    );
  END IF;

  IF v_room.status = 'Maintenance' THEN
    RETURN jsonb_build_object(
      'valid', false,
      'room_id', v_room.id,
      'room_number', v_room.room_number,
      'status', v_room.status,
      'reason', 'Room ' || v_room.room_number || ' is currently under Maintenance. Ordering is temporarily disabled.'
    );
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'room_id', v_room.id,
    'room_number', v_room.room_number,
    'floor_label', v_room.floor_label,
    'status', v_room.status
  );
END;
$$;

-- 7.2 Create room order transactionally (server-validated prices & idempotency)
CREATE OR REPLACE FUNCTION public.create_room_order(
  p_room_id uuid,
  p_qr_token text DEFAULT NULL,
  p_customer_note text DEFAULT '',
  p_idempotency_key text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room public.rooms%ROWTYPE;
  v_existing public.orders%ROWTYPE;
  v_order_id uuid;
  v_order_number text;
  v_tracking_token text;
  v_subtotal numeric(10, 2) := 0;
  v_item jsonb;
  v_menu_item public.menu_items%ROWTYPE;
  v_cat_active boolean;
  v_qty integer;
  v_line_total numeric(10, 2);
  v_item_note text;
  v_summary_parts text[] := '{}';
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 8 THEN
    RAISE EXCEPTION 'Valid idempotency key is required.';
  END IF;

  -- Idempotency check: return existing order if already submitted
  SELECT * INTO v_existing
  FROM public.orders
  WHERE idempotency_key = trim(p_idempotency_key)
  LIMIT 1;

  IF FOUND THEN
    SELECT room_number INTO v_room.room_number FROM public.rooms WHERE id = v_existing.room_id;
    RETURN jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'tracking_token', v_existing.tracking_token,
      'room_id', v_existing.room_id,
      'room_number', v_room.room_number,
      'status', v_existing.status,
      'subtotal', v_existing.subtotal,
      'total', v_existing.total,
      'created_at', v_existing.created_at,
      'idempotent_replay', true
    );
  END IF;

  -- Validate room
  IF p_room_id IS NOT NULL THEN
    SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id FOR SHARE;
  ELSIF p_qr_token IS NOT NULL THEN
    SELECT * INTO v_room FROM public.rooms WHERE qr_token = trim(p_qr_token) FOR SHARE;
  END IF;

  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'Selected room was not found.';
  END IF;

  IF v_room.status = 'Maintenance' THEN
    RAISE EXCEPTION 'Room % is under Maintenance and cannot accept orders.', v_room.room_number;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Your cart is empty.';
  END IF;

  -- Validate every line item and calculate server subtotal
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item ->> 'quantity')::integer, 0);
    IF v_qty <= 0 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity.';
    END IF;

    SELECT mi.*, mc.active INTO v_menu_item, v_cat_active
    FROM public.menu_items mi
    JOIN public.menu_categories mc ON mc.id = mi.category_id
    WHERE mi.id = (v_item ->> 'menu_item_id')::uuid;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'One of the menu items no longer exists.';
    END IF;

    IF NOT v_cat_active OR NOT v_menu_item.available THEN
      RAISE EXCEPTION 'Item "%" is currently unavailable. Please remove it from your cart.', v_menu_item.name;
    END IF;

    v_line_total := round(v_menu_item.price * v_qty, 2);
    v_subtotal := v_subtotal + v_line_total;
    v_summary_parts := array_append(v_summary_parts, v_menu_item.name || ' x' || v_qty);
  END LOOP;

  v_order_number := 'MH-' || lpad(nextval('public.order_number_seq')::text, 6, '0');
  v_tracking_token := encode(gen_random_bytes(20), 'hex');

  INSERT INTO public.orders (
    order_number,
    room_id,
    customer_note,
    status,
    subtotal,
    total,
    tracking_token,
    idempotency_key
  ) VALUES (
    v_order_number,
    v_room.id,
    COALESCE(trim(p_customer_note), ''),
    'Pending',
    v_subtotal,
    v_subtotal,
    v_tracking_token,
    trim(p_idempotency_key)
  )
  RETURNING id INTO v_order_id;

  -- Insert immutable snapshot order_items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item ->> 'quantity')::integer;
    v_item_note := COALESCE(trim(v_item ->> 'note'), '');

    SELECT * INTO v_menu_item
    FROM public.menu_items
    WHERE id = (v_item ->> 'menu_item_id')::uuid;

    v_line_total := round(v_menu_item.price * v_qty, 2);

    INSERT INTO public.order_items (
      order_id,
      menu_item_id,
      item_name_snapshot,
      unit_price_snapshot,
      quantity,
      line_total,
      note
    ) VALUES (
      v_order_id,
      v_menu_item.id,
      v_menu_item.name,
      v_menu_item.price,
      v_qty,
      v_line_total,
      v_item_note
    );
  END LOOP;

  -- Fan out broadcast notifications to Kitchen & Manager
  INSERT INTO public.notifications (recipient_role, order_id, type, title, message)
  VALUES
    (
      'kitchen',
      v_order_id,
      'NEW_ORDER',
      'New Order ' || v_order_number || ' · Room ' || v_room.room_number,
      array_to_string(v_summary_parts, ', ') || ' — ' || v_subtotal::text || ' ETB'
    ),
    (
      'manager',
      v_order_id,
      'NEW_ORDER',
      'New Order ' || v_order_number || ' · Room ' || v_room.room_number,
      array_to_string(v_summary_parts, ', ') || ' — ' || v_subtotal::text || ' ETB'
    );

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata_json)
  VALUES (
    NULL,
    'order_created',
    'orders',
    v_order_id,
    jsonb_build_object('order_number', v_order_number, 'room_number', v_room.room_number, 'total', v_subtotal)
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'tracking_token', v_tracking_token,
    'room_id', v_room.id,
    'room_number', v_room.room_number,
    'status', 'Pending',
    'subtotal', v_subtotal,
    'total', v_subtotal,
    'created_at', now(),
    'idempotent_replay', false
  );
END;
$$;

-- 7.3 Staff order state-machine transition RPC
CREATE OR REPLACE FUNCTION public.transition_order_status(
  p_order_id uuid,
  p_next_status order_status,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_room_number text;
  v_allowed boolean := false;
BEGIN
  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid() AND active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unauthorized: active staff profile required.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  SELECT room_number INTO v_room_number FROM public.rooms WHERE id = v_order.room_id;

  IF v_order.status = 'Pending' AND p_next_status IN ('Accepted', 'Cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'Accepted' AND p_next_status IN ('Preparing', 'Cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'Preparing' AND p_next_status IN ('Ready', 'Cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'Ready' AND p_next_status = 'Delivered' THEN
    v_allowed := true;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Invalid status transition from % to %.', v_order.status, p_next_status;
  END IF;

  IF p_next_status = 'Cancelled' AND (p_reason IS NULL OR length(trim(p_reason)) < 3) THEN
    RAISE EXCEPTION 'A cancellation reason is required.';
  END IF;

  UPDATE public.orders
  SET
    status = p_next_status,
    cancellation_reason = CASE WHEN p_next_status = 'Cancelled' THEN trim(p_reason) ELSE cancellation_reason END,
    accepted_at = CASE WHEN p_next_status = 'Accepted' THEN now() ELSE accepted_at END,
    preparing_at = CASE WHEN p_next_status = 'Preparing' THEN now() ELSE preparing_at END,
    ready_at = CASE WHEN p_next_status = 'Ready' THEN now() ELSE ready_at END,
    delivered_at = CASE WHEN p_next_status = 'Delivered' THEN now() ELSE delivered_at END,
    cancelled_at = CASE WHEN p_next_status = 'Cancelled' THEN now() ELSE cancelled_at END
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.notifications (recipient_role, order_id, type, title, message)
  VALUES (
    'manager',
    v_order.id,
    'ORDER_STATUS',
    'Order ' || v_order.order_number || ' → ' || p_next_status::text,
    'Room ' || COALESCE(v_room_number, '-') || ' updated by ' || v_actor.full_name ||
      CASE WHEN p_next_status = 'Cancelled' THEN ' (Reason: ' || trim(p_reason) || ')' ELSE '' END
  );

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata_json)
  VALUES (
    v_actor.id,
    'order_status_changed',
    'orders',
    v_order.id,
    jsonb_build_object(
      'order_number', v_order.order_number,
      'next_status', p_next_status,
      'reason', p_reason
    )
  );

  RETURN jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'updated_at', v_order.updated_at
  );
END;
$$;

-- 7.4 Public order tracking requiring BOTH order_number and private tracking_token
CREATE OR REPLACE FUNCTION public.get_public_order_tracking(
  p_order_number text,
  p_tracking_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_room_number text;
  v_items jsonb;
BEGIN
  IF p_order_number IS NULL OR p_tracking_token IS NULL THEN
    RAISE EXCEPTION 'Order number and tracking token are required.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE upper(trim(order_number)) = upper(trim(p_order_number))
    AND tracking_token = trim(p_tracking_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found or invalid tracking token.';
  END IF;

  SELECT room_number INTO v_room_number FROM public.rooms WHERE id = v_order.room_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', oi.id,
      'item_name_snapshot', oi.item_name_snapshot,
      'unit_price_snapshot', oi.unit_price_snapshot,
      'quantity', oi.quantity,
      'line_total', oi.line_total,
      'note', oi.note
    )
    ORDER BY oi.created_at
  ), '[]'::jsonb)
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'room_number', v_room_number,
    'status', v_order.status,
    'customer_note', v_order.customer_note,
    'subtotal', v_order.subtotal,
    'total', v_order.total,
    'cancellation_reason', v_order.cancellation_reason,
    'created_at', v_order.created_at,
    'accepted_at', v_order.accepted_at,
    'preparing_at', v_order.preparing_at,
    'ready_at', v_order.ready_at,
    'delivered_at', v_order.delivered_at,
    'cancelled_at', v_order.cancelled_at,
    'items', v_items
  );
END;
$$;

-- 7.5 Manager analytics RPC (real DB aggregates)
CREATE OR REPLACE FUNCTION public.get_manager_analytics(p_days integer DEFAULT 7)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days integer := GREATEST(1, LEAST(COALESCE(p_days, 7), 90));
  v_daily jsonb;
  v_top_items jsonb;
  v_status_dist jsonb;
BEGIN
  IF NOT public.has_staff_role('manager') THEN
    RAISE EXCEPTION 'Forbidden: Manager role required.';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(d) ORDER BY d.day), '[]'::jsonb)
  INTO v_daily
  FROM (
    SELECT
      to_char(gs::date, 'YYYY-MM-DD') AS day,
      COALESCE(COUNT(o.id), 0) AS orders_count,
      COALESCE(SUM(CASE WHEN o.status <> 'Cancelled' THEN o.total ELSE 0 END), 0) AS sales_etb
    FROM generate_series((CURRENT_DATE - (v_days - 1)), CURRENT_DATE, interval '1 day') gs
    LEFT JOIN public.orders o ON o.created_at::date = gs::date
    GROUP BY gs::date
  ) d;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_top_items
  FROM (
    SELECT
      oi.item_name_snapshot AS name,
      SUM(oi.quantity) AS quantity_sold,
      SUM(oi.line_total) AS revenue_etb
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.status <> 'Cancelled'
      AND o.created_at >= (now() - make_interval(days => v_days))
    GROUP BY oi.item_name_snapshot
    ORDER BY quantity_sold DESC
    LIMIT 8
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(s)), '[]'::jsonb)
  INTO v_status_dist
  FROM (
    SELECT status::text AS status, COUNT(*) AS count
    FROM public.orders
    WHERE created_at >= (now() - make_interval(days => v_days))
    GROUP BY status
  ) s;

  RETURN jsonb_build_object(
    'days', v_days,
    'daily', v_daily,
    'top_items', v_top_items,
    'status_distribution', v_status_dist
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (RLS) POLICIES ON ALL 9 BUSINESS TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS "profiles_select_self_or_manager" ON public.profiles;
CREATE POLICY "profiles_select_self_or_manager" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_staff_role('manager'));

DROP POLICY IF EXISTS "profiles_manager_manage" ON public.profiles;
CREATE POLICY "profiles_manager_manage" ON public.profiles
  FOR ALL TO authenticated
  USING (public.has_staff_role('manager'))
  WITH CHECK (public.has_staff_role('manager'));

-- ROOMS (Anon reads only non-maintenance rooms; staff reads all; manager mutates)
DROP POLICY IF EXISTS "rooms_anon_select_active" ON public.rooms;
CREATE POLICY "rooms_anon_select_active" ON public.rooms
  FOR SELECT TO anon
  USING (status <> 'Maintenance');

DROP POLICY IF EXISTS "rooms_staff_select" ON public.rooms;
CREATE POLICY "rooms_staff_select" ON public.rooms
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "rooms_manager_manage" ON public.rooms;
CREATE POLICY "rooms_manager_manage" ON public.rooms
  FOR ALL TO authenticated
  USING (public.has_staff_role('manager'))
  WITH CHECK (public.has_staff_role('manager'));

-- MENU CATEGORIES
DROP POLICY IF EXISTS "categories_anon_select_active" ON public.menu_categories;
CREATE POLICY "categories_anon_select_active" ON public.menu_categories
  FOR SELECT TO anon
  USING (active = true);

DROP POLICY IF EXISTS "categories_staff_select" ON public.menu_categories;
CREATE POLICY "categories_staff_select" ON public.menu_categories
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "categories_manager_manage" ON public.menu_categories;
CREATE POLICY "categories_manager_manage" ON public.menu_categories
  FOR ALL TO authenticated
  USING (public.has_staff_role('manager'))
  WITH CHECK (public.has_staff_role('manager'));

-- MENU ITEMS
DROP POLICY IF EXISTS "menu_items_anon_select_available" ON public.menu_items;
CREATE POLICY "menu_items_anon_select_available" ON public.menu_items
  FOR SELECT TO anon
  USING (
    available = true
    AND EXISTS (
      SELECT 1 FROM public.menu_categories c
      WHERE c.id = category_id AND c.active = true
    )
  );

DROP POLICY IF EXISTS "menu_items_staff_select" ON public.menu_items;
CREATE POLICY "menu_items_staff_select" ON public.menu_items
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "menu_items_manager_manage" ON public.menu_items;
CREATE POLICY "menu_items_manager_manage" ON public.menu_items
  FOR ALL TO authenticated
  USING (public.has_staff_role('manager'))
  WITH CHECK (public.has_staff_role('manager'));

-- ORDERS (No anon direct access; staff read only; mutations via RPCs)
DROP POLICY IF EXISTS "orders_staff_select" ON public.orders;
CREATE POLICY "orders_staff_select" ON public.orders
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

-- ORDER ITEMS (No anon direct access; staff read only)
DROP POLICY IF EXISTS "order_items_staff_select" ON public.order_items;
CREATE POLICY "order_items_staff_select" ON public.order_items
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

-- NOTIFICATIONS
DROP POLICY IF EXISTS "notifications_staff_select" ON public.notifications;
CREATE POLICY "notifications_staff_select" ON public.notifications
  FOR SELECT TO authenticated
  USING (
    public.is_active_staff()
    AND (
      recipient_profile_id = auth.uid()
      OR (recipient_profile_id IS NULL AND (recipient_role IS NULL OR recipient_role = public.current_staff_role()))
      OR public.has_staff_role('manager')
    )
  );

DROP POLICY IF EXISTS "notifications_staff_mark_read" ON public.notifications;
CREATE POLICY "notifications_staff_mark_read" ON public.notifications
  FOR UPDATE TO authenticated
  USING (
    public.is_active_staff()
    AND (
      recipient_profile_id = auth.uid()
      OR (recipient_profile_id IS NULL AND (recipient_role IS NULL OR recipient_role = public.current_staff_role()))
      OR public.has_staff_role('manager')
    )
  )
  WITH CHECK (public.is_active_staff());

-- AUDIT LOGS (Manager read-only)
DROP POLICY IF EXISTS "audit_logs_manager_select" ON public.audit_logs;
CREATE POLICY "audit_logs_manager_select" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.has_staff_role('manager'));

-- APP SETTINGS
DROP POLICY IF EXISTS "settings_public_hotel_info_read" ON public.app_settings;
CREATE POLICY "settings_public_hotel_info_read" ON public.app_settings
  FOR SELECT TO anon
  USING (key = 'hotel_info');

DROP POLICY IF EXISTS "settings_staff_select" ON public.app_settings;
CREATE POLICY "settings_staff_select" ON public.app_settings
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "settings_manager_manage" ON public.app_settings;
CREATE POLICY "settings_manager_manage" ON public.app_settings
  FOR ALL TO authenticated
  USING (public.has_staff_role('manager'))
  WITH CHECK (public.has_staff_role('manager'));

-- Grant RPC execution permissions explicitly
GRANT EXECUTE ON FUNCTION public.validate_room_qr(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_room_order(uuid, text, text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_order_tracking(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid, order_status, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_manager_analytics(integer) TO authenticated;

-- ----------------------------------------------------------------------------
-- 9. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 10. STARTER SEED DATA (Clearly marked; Manager can edit/replace in UI)
-- ----------------------------------------------------------------------------
INSERT INTO public.app_settings (key, value_json)
VALUES
  (
    'hotel_info',
    '{"name":"Meskerem Hotel","tagline":"Stay · Dine · Enjoy","subtitle":"QR Code Menu & Room Dining","currency":"ETB","phone":"+251 11 555 0190","address":"Bole Medhanialem, Addis Ababa"}'::jsonb
  ),
  (
    'notification_preferences',
    '{"new_order":true,"order_status":true,"low_stock_alerts":true}'::jsonb
  )
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.rooms (room_number, floor_label, status, qr_token)
VALUES
  ('101', '1st Floor · Lotus Wing', 'Available', 'MH-QR-101-A9F2'),
  ('102', '1st Floor · Lotus Wing', 'Occupied', 'MH-QR-102-B7C4'),
  ('103', '1st Floor · Lotus Wing', 'Available', 'MH-QR-103-C8D1'),
  ('110', '1st Floor · Garden Suite', 'Occupied', 'MH-QR-110-D3E6'),
  ('201', '2nd Floor · Royal Wing', 'Maintenance', 'MH-QR-201-M5K9'),
  ('205', '2nd Floor · Royal Suite', 'Available', 'MH-QR-205-E4P7')
ON CONFLICT (room_number) DO NOTHING;

INSERT INTO public.menu_categories (name, sort_order, active)
VALUES
  ('Traditional', 1, true),
  ('Food', 2, true),
  ('Breakfast', 3, true),
  ('Drinks', 4, true),
  ('Desserts', 5, true)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.menu_items (category_id, name, description, price, available, featured, prep_minutes)
SELECT c.id, v.name, v.description, v.price, v.available, v.featured, v.prep_minutes
FROM (
  VALUES
    ('Traditional', 'Doro Wot', 'Slow-simmered spiced Ethiopian chicken stew in aged berbere sauce with farm egg and warm teff injera.', 280.00, true, true, 25),
    ('Traditional', 'Special Beef Tibs', 'Sizzling prime beef cubes sautéed with red onions, fresh rosemary, garlic, and green chili in spiced butter.', 320.00, true, true, 20),
    ('Traditional', 'Shiro Tegamino', 'Velvety roasted chickpea stew simmered with garlic and aromatic spices in clay pot, served with fresh injera.', 180.00, true, true, 15),
    ('Traditional', 'Kitfo Royal', 'Hand-minced lean beef seasoned with mitmita and clarified niter kibbeh, served with ayib cottage cheese and kocho.', 360.00, true, false, 18),
    ('Food', 'Artisan Margherita Pizza', 'Wood-fired sourdough crust topped with San Marzano tomato sauce, fresh mozzarella, and sweet basil leaves.', 350.00, true, true, 18),
    ('Food', 'Meskerem Club Grill', 'Triple-decker toasted brioche with herb-grilled chicken breast, smoky beef bacon, avocado, and spiced fries.', 290.00, true, false, 16),
    ('Breakfast', 'Chechebsa & Honey Platter', 'Warm shredded flatbread tossed in spiced niter kibbeh and berbere, drizzled with golden Tigray white honey.', 195.00, true, true, 12),
    ('Breakfast', 'Addis Sunrise Omelette', 'Three-egg omelette with roasted peppers, local cheese, sourdough toast, and seasonal fruit medley.', 210.00, true, false, 12),
    ('Drinks', 'Jebena Buna Espresso', 'Single-origin Yirgacheffe coffee roasted in-house and brewed strong, served in traditional ceramic finjal.', 75.00, true, true, 6),
    ('Drinks', 'Layered Mango & Avocado Spritzer', 'Chilled fresh seasonal mango and creamy avocado purée finished with lime zest and mint.', 120.00, true, true, 5),
    ('Desserts', 'Spiced Honey Baklava', 'Crisp phyllo pastry layered with toasted walnuts, cardamom, and Ethiopian wildflower honey.', 160.00, true, false, 8),
    ('Desserts', 'Dark Espresso Tiramisu', 'Mascarpone cream layered with Yirgacheffe espresso-soaked savoiardi and cocoa dust.', 190.00, false, false, 10)
) AS v(cat_name, name, description, price, available, featured, prep_minutes)
JOIN public.menu_categories c ON c.name = v.cat_name
WHERE NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.name = v.name
);
