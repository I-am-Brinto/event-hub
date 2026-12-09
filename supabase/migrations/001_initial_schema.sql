-- EventHub Initial Schema Migration
-- Tables: profiles, categories, events, ticket_types, bookings, event_reviews
-- Includes PKs, FKs, check constraints, indexes, unique constraints, updated_at triggers,
-- auth.users profile sync trigger, and strict Row-Level Security (RLS) policies.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT '',
  avatar_url text,
  role text NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer', 'admin')),
  bio text,
  organization_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  icon text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  cover_image text,
  location text NOT NULL,
  venue text NOT NULL,
  start_datetime timestamptz NOT NULL,
  end_datetime timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled', 'completed')),
  is_featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT events_valid_datetime_range CHECK (end_datetime >= start_datetime)
);

CREATE TABLE IF NOT EXISTS public.ticket_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  price numeric(10, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  total_quantity integer NOT NULL CHECK (total_quantity > 0),
  available_quantity integer NOT NULL CHECK (available_quantity >= 0 AND available_quantity <= total_quantity),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  ticket_type_id uuid NOT NULL REFERENCES public.ticket_types(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity > 0),
  total_amount numeric(10, 2) NOT NULL CHECK (total_amount >= 0),
  booking_reference text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  payment_mode text NOT NULL DEFAULT 'simulated' CHECK (payment_mode = 'simulated'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT event_reviews_event_user_unique UNIQUE (event_id, user_id)
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_events_organizer_id ON public.events(organizer_id);
CREATE INDEX IF NOT EXISTS idx_events_category_id ON public.events(category_id);
CREATE INDEX IF NOT EXISTS idx_events_status ON public.events(status);
CREATE INDEX IF NOT EXISTS idx_events_start_datetime ON public.events(start_datetime);
CREATE INDEX IF NOT EXISTS idx_events_status_featured_start ON public.events(status, is_featured, start_datetime);
CREATE INDEX IF NOT EXISTS idx_ticket_types_event_id ON public.ticket_types(event_id);
CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON public.bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_event_id ON public.bookings(event_id);
CREATE INDEX IF NOT EXISTS idx_bookings_ticket_type_id ON public.bookings(ticket_type_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(status);
CREATE INDEX IF NOT EXISTS idx_event_reviews_event_id ON public.event_reviews(event_id);
CREATE INDEX IF NOT EXISTS idx_event_reviews_user_id ON public.event_reviews(user_id);

-- ============================================================================
-- 3. UPDATED_AT TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON public.bookings;
CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. AUTH USER SIGNUP TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requested_role text;
  v_safe_role text;
  v_full_name text;
BEGIN
  v_requested_role := lower(coalesce(NEW.raw_user_meta_data->>'role', 'attendee'));

  -- Allow 'attendee' or 'organizer' from signup metadata; strictly disallow self-assigning 'admin'.
  IF v_requested_role IN ('attendee', 'organizer') THEN
    v_safe_role := v_requested_role;
  ELSE
    v_safe_role := 'attendee';
  END IF;

  v_full_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(coalesce(NEW.email, ''), '@', 1),
    'EventHub User'
  );

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    avatar_url,
    role,
    organization_name
  )
  VALUES (
    NEW.id,
    coalesce(NEW.email, ''),
    v_full_name,
    nullif(trim(NEW.raw_user_meta_data->>'avatar_url'), ''),
    v_safe_role,
    nullif(trim(NEW.raw_user_meta_data->>'organization_name'), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 5. RLS ROLE HELPERS (SECURITY DEFINER to avoid recursive RLS lookups)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_user_role(p_user_id uuid DEFAULT auth.uid())
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION public.is_admin(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id AND role = 'admin'
  );
$$;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_reviews ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS "profiles_select_all" ON public.profiles;
CREATE POLICY "profiles_select_all"
  ON public.profiles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  WITH CHECK (
    auth.uid() = id
    AND role IN ('attendee', 'organizer')
  );

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = public.get_user_role(auth.uid())
  );

DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;
CREATE POLICY "profiles_admin_all"
  ON public.profiles FOR ALL
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- CATEGORIES
DROP POLICY IF EXISTS "categories_select_all" ON public.categories;
CREATE POLICY "categories_select_all"
  ON public.categories FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "categories_admin_manage" ON public.categories;
CREATE POLICY "categories_admin_manage"
  ON public.categories FOR ALL
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- EVENTS
DROP POLICY IF EXISTS "events_select_visible" ON public.events;
CREATE POLICY "events_select_visible"
  ON public.events FOR SELECT
  USING (
    status IN ('published', 'completed')
    OR organizer_id = auth.uid()
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "events_insert_organizer_or_admin" ON public.events;
CREATE POLICY "events_insert_organizer_or_admin"
  ON public.events FOR INSERT
  WITH CHECK (
    public.is_admin(auth.uid())
    OR (
      organizer_id = auth.uid()
      AND public.get_user_role(auth.uid()) = 'organizer'
    )
  );

DROP POLICY IF EXISTS "events_update_owner_or_admin" ON public.events;
CREATE POLICY "events_update_owner_or_admin"
  ON public.events FOR UPDATE
  USING (
    organizer_id = auth.uid()
    OR public.is_admin(auth.uid())
  )
  WITH CHECK (
    organizer_id = auth.uid()
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "events_delete_owner_or_admin" ON public.events;
CREATE POLICY "events_delete_owner_or_admin"
  ON public.events FOR DELETE
  USING (
    organizer_id = auth.uid()
    OR public.is_admin(auth.uid())
  );

-- TICKET TYPES
DROP POLICY IF EXISTS "ticket_types_select_visible" ON public.ticket_types;
CREATE POLICY "ticket_types_select_visible"
  ON public.ticket_types FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = ticket_types.event_id
        AND (
          e.status IN ('published', 'completed')
          OR e.organizer_id = auth.uid()
          OR public.is_admin(auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS "ticket_types_insert_owner_or_admin" ON public.ticket_types;
CREATE POLICY "ticket_types_insert_owner_or_admin"
  ON public.ticket_types FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = ticket_types.event_id
        AND (e.organizer_id = auth.uid() OR public.is_admin(auth.uid()))
    )
  );

DROP POLICY IF EXISTS "ticket_types_update_owner_or_admin" ON public.ticket_types;
CREATE POLICY "ticket_types_update_owner_or_admin"
  ON public.ticket_types FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = ticket_types.event_id
        AND (e.organizer_id = auth.uid() OR public.is_admin(auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = ticket_types.event_id
        AND (e.organizer_id = auth.uid() OR public.is_admin(auth.uid()))
    )
  );

DROP POLICY IF EXISTS "ticket_types_delete_owner_or_admin" ON public.ticket_types;
CREATE POLICY "ticket_types_delete_owner_or_admin"
  ON public.ticket_types FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = ticket_types.event_id
        AND (e.organizer_id = auth.uid() OR public.is_admin(auth.uid()))
    )
  );

-- BOOKINGS
DROP POLICY IF EXISTS "bookings_select_authorized" ON public.bookings;
CREATE POLICY "bookings_select_authorized"
  ON public.bookings FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = bookings.event_id
        AND e.organizer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "bookings_insert_own_or_admin" ON public.bookings;
CREATE POLICY "bookings_insert_own_or_admin"
  ON public.bookings FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "bookings_update_authorized" ON public.bookings;
CREATE POLICY "bookings_update_authorized"
  ON public.bookings FOR UPDATE
  USING (
    user_id = auth.uid()
    OR public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = bookings.event_id
        AND e.organizer_id = auth.uid()
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = bookings.event_id
        AND e.organizer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "bookings_delete_admin" ON public.bookings;
CREATE POLICY "bookings_delete_admin"
  ON public.bookings FOR DELETE
  USING (public.is_admin(auth.uid()));

-- EVENT REVIEWS
DROP POLICY IF EXISTS "event_reviews_select_all" ON public.event_reviews;
CREATE POLICY "event_reviews_select_all"
  ON public.event_reviews FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "event_reviews_insert_own" ON public.event_reviews;
CREATE POLICY "event_reviews_insert_own"
  ON public.event_reviews FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_reviews.event_id
        AND e.status IN ('published', 'completed')
    )
  );

DROP POLICY IF EXISTS "event_reviews_update_own_or_admin" ON public.event_reviews;
CREATE POLICY "event_reviews_update_own_or_admin"
  ON public.event_reviews FOR UPDATE
  USING (
    user_id = auth.uid()
    OR public.is_admin(auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "event_reviews_delete_own_or_admin" ON public.event_reviews;
CREATE POLICY "event_reviews_delete_own_or_admin"
  ON public.event_reviews FOR DELETE
  USING (
    user_id = auth.uid()
    OR public.is_admin(auth.uid())
  );
