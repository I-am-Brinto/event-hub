-- EventHub Atomic Booking RPCs and Storage Configuration

-- ============================================================================
-- 1. ATOMIC BOOKING CREATION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.generate_booking_reference()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_ref text;
  v_i integer;
BEGIN
  LOOP
    v_code := '';
    FOR v_i IN 1..6 LOOP
      v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::integer, 1);
    END LOOP;
    v_ref := 'EH-' || v_code;

    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.bookings WHERE booking_reference = v_ref
    );
  END LOOP;

  RETURN v_ref;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_user_id uuid,
  p_event_id uuid,
  p_ticket_type_id uuid,
  p_quantity integer
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_status text;
  v_ticket public.ticket_types%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_booking_ref text;
  v_total_amount numeric(10, 2);
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero' USING ERRCODE = '22023';
  END IF;

  -- Enforce caller identity when invoked via authenticated user JWT (service role has auth.uid() IS NULL)
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized to create booking for another user' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'User profile not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT status
  INTO v_event_status
  FROM public.events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_event_status <> 'published' THEN
    RAISE EXCEPTION 'Event is not published for booking' USING ERRCODE = 'P0001';
  END IF;

  -- Acquire row-level lock on ticket_types to prevent concurrent overselling
  SELECT *
  INTO v_ticket
  FROM public.ticket_types
  WHERE id = p_ticket_type_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket type not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_ticket.event_id <> p_event_id THEN
    RAISE EXCEPTION 'Ticket type does not belong to the specified event' USING ERRCODE = '22023';
  END IF;

  IF v_ticket.available_quantity < p_quantity THEN
    RAISE EXCEPTION 'Insufficient tickets available (requested %, available %)', p_quantity, v_ticket.available_quantity
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.ticket_types
  SET available_quantity = available_quantity - p_quantity
  WHERE id = p_ticket_type_id;

  v_total_amount := round((v_ticket.price * p_quantity)::numeric, 2);
  v_booking_ref := public.generate_booking_reference();

  INSERT INTO public.bookings (
    user_id,
    event_id,
    ticket_type_id,
    quantity,
    total_amount,
    booking_reference,
    status,
    payment_mode
  )
  VALUES (
    p_user_id,
    p_event_id,
    p_ticket_type_id,
    p_quantity,
    v_total_amount,
    v_booking_ref,
    'confirmed',
    'simulated'
  )
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$$;

-- ============================================================================
-- 2. ATOMIC BOOKING CANCELLATION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.cancel_booking_atomic(
  p_booking_id uuid,
  p_actor_id uuid
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_organizer_id uuid;
  v_actor_role text;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized to act as another user' USING ERRCODE = '42501';
  END IF;

  -- Lock booking row to prevent double-cancellation race conditions
  SELECT *
  INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT organizer_id
  INTO v_organizer_id
  FROM public.events
  WHERE id = v_booking.event_id;

  SELECT role
  INTO v_actor_role
  FROM public.profiles
  WHERE id = p_actor_id;

  IF p_actor_id <> v_booking.user_id
     AND p_actor_id <> v_organizer_id
     AND coalesce(v_actor_role, '') <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized to cancel this booking' USING ERRCODE = '42501';
  END IF;

  IF v_booking.status = 'cancelled' THEN
    RAISE EXCEPTION 'Booking is already cancelled' USING ERRCODE = 'P0001';
  END IF;

  -- Lock ticket type row and atomically restore available_quantity
  PERFORM 1
  FROM public.ticket_types
  WHERE id = v_booking.ticket_type_id
  FOR UPDATE;

  UPDATE public.ticket_types
  SET available_quantity = LEAST(total_quantity, available_quantity + v_booking.quantity)
  WHERE id = v_booking.ticket_type_id;

  UPDATE public.bookings
  SET status = 'cancelled',
      updated_at = now()
  WHERE id = p_booking_id
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$$;

-- Grant execute permissions on RPCs to authenticated & service_role
GRANT EXECUTE ON FUNCTION public.create_booking_atomic(uuid, uuid, uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_booking_atomic(uuid, uuid) TO authenticated, service_role;

-- ============================================================================
-- 3. STORAGE BUCKET & RLS POLICIES (event-assets)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'event-assets',
  'event-assets',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "event_assets_public_read" ON storage.objects;
CREATE POLICY "event_assets_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'event-assets');

DROP POLICY IF EXISTS "event_assets_organizer_admin_insert" ON storage.objects;
CREATE POLICY "event_assets_organizer_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'event-assets'
    AND public.get_user_role(auth.uid()) IN ('organizer', 'admin')
  );

DROP POLICY IF EXISTS "event_assets_owner_or_admin_update" ON storage.objects;
CREATE POLICY "event_assets_owner_or_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'event-assets'
    AND (owner = auth.uid() OR public.is_admin(auth.uid()))
  )
  WITH CHECK (
    bucket_id = 'event-assets'
    AND (owner = auth.uid() OR public.is_admin(auth.uid()))
  );

DROP POLICY IF EXISTS "event_assets_owner_or_admin_delete" ON storage.objects;
CREATE POLICY "event_assets_owner_or_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'event-assets'
    AND (owner = auth.uid() OR public.is_admin(auth.uid()))
  );
