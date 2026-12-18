-- LifeLink (PS23 - Team Pacific Coders)
-- Initial PostgreSQL + PostGIS Schema, RLS Policies, Atomic RPCs, and Realtime

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Blood Banks (Real Mumbai facilities via Google Places)
CREATE TABLE IF NOT EXISTS public.blood_banks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('gov', 'private')),
  hospital text NOT NULL,
  address text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  location geography(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
  ) STORED,
  phone text,
  place_id text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_blood_banks_location ON public.blood_banks USING GIST (location);

-- 2. Application Users (linked to Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('patient', 'donor', 'bank', 'admin')) DEFAULT 'patient',
  name text NOT NULL,
  phone text,
  language text NOT NULL CHECK (language IN ('en', 'hi', 'mr')) DEFAULT 'en',
  bank_id uuid REFERENCES public.blood_banks(id) ON DELETE SET NULL,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Donors
CREATE TABLE IF NOT EXISTS public.donors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  blood_group text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  age integer NOT NULL CHECK (age BETWEEN 18 AND 65),
  gender text NOT NULL CHECK (gender IN ('male', 'female', 'other')),
  weight double precision NOT NULL CHECK (weight >= 45),
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  location geography(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
  ) STORED,
  approx_area text,
  last_donation_date date,
  available boolean NOT NULL DEFAULT true,
  consent boolean NOT NULL DEFAULT false,
  response_count integer NOT NULL DEFAULT 0,
  accepted_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_donors_location ON public.donors USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_donors_blood_group ON public.donors (blood_group);

-- 4. Donation History
CREATE TABLE IF NOT EXISTS public.donation_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id uuid NOT NULL REFERENCES public.donors(id) ON DELETE CASCADE,
  bank_id uuid REFERENCES public.blood_banks(id) ON DELETE SET NULL,
  bank_name text NOT NULL,
  donated_at date NOT NULL,
  units integer NOT NULL DEFAULT 1 CHECK (units > 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Stock (Simulated Demo Data across all 8 blood groups per bank)
CREATE TABLE IF NOT EXISTS public.stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_id uuid NOT NULL REFERENCES public.blood_banks(id) ON DELETE CASCADE,
  blood_group text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  units integer NOT NULL DEFAULT 0 CHECK (units >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bank_id, blood_group)
);

CREATE INDEX IF NOT EXISTS idx_stock_bank_group ON public.stock (bank_id, blood_group);

-- 6. Stock Audit Log (also drives 7-day AI shortage prediction)
CREATE TABLE IF NOT EXISTS public.stock_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_id uuid NOT NULL REFERENCES public.blood_banks(id) ON DELETE CASCADE,
  blood_group text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  delta integer NOT NULL,
  reason text NOT NULL,
  actor_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_log_bank_group_time ON public.stock_log (bank_id, blood_group, created_at DESC);

-- 7. Patient Blood Requests & Emergency SOS
CREATE TABLE IF NOT EXISTS public.requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  patient_name text NOT NULL,
  for_whom text NOT NULL CHECK (for_whom IN ('self', 'other')) DEFAULT 'self',
  age integer CHECK (age BETWEEN 0 AND 120),
  gender text CHECK (gender IN ('male', 'female', 'other')),
  purpose text,
  address text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  location geography(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
  ) STORED,
  blood_group text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  units integer NOT NULL DEFAULT 1 CHECK (units BETWEEN 1 AND 20),
  urgency text NOT NULL CHECK (urgency IN ('critical', 'urgent', 'planned')) DEFAULT 'urgent',
  priority_score integer NOT NULL DEFAULT 50,
  is_sos boolean NOT NULL DEFAULT false,
  hospital_name text,
  phone text,
  phone_verified boolean NOT NULL DEFAULT false,
  escalation_stage text NOT NULL CHECK (escalation_stage IN ('3km', '5km', '10km')) DEFAULT '3km',
  status text NOT NULL CHECK (status IN ('open', 'matched', 'reserved', 'fulfilled', 'cancelled')) DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Reservations (30-minute atomic hold; blood is not sold, processing fees only)
CREATE TABLE IF NOT EXISTS public.reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  bank_id uuid NOT NULL REFERENCES public.blood_banks(id) ON DELETE CASCADE,
  blood_group text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  units integer NOT NULL CHECK (units > 0),
  expires_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'collected', 'expired', 'cancelled')) DEFAULT 'active',
  qr_token text UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reservations_active_expiry ON public.reservations (status, expires_at);

-- 9. SOS Donor Matches & Escalation Tracking
CREATE TABLE IF NOT EXISTS public.sos_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  donor_id uuid NOT NULL REFERENCES public.donors(id) ON DELETE CASCADE,
  radius_km integer NOT NULL,
  distance_km double precision NOT NULL,
  compatibility_rank integer NOT NULL DEFAULT 1,
  status text NOT NULL CHECK (status IN ('notified', 'accepted', 'declined', 'expired')) DEFAULT 'notified',
  eta_minutes integer,
  notified_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  UNIQUE (request_id, donor_id)
);

-- 10. Donation Campaigns
CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  date timestamptz NOT NULL,
  location_name text NOT NULL,
  address text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  organiser text NOT NULL,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Campaign Registrations
CREATE TABLE IF NOT EXISTS public.campaign_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  phone text NOT NULL,
  blood_group text NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications (user_id, read, created_at DESC);

-- =====================================================================
-- ATOMIC POSTGRES FUNCTIONS (RPCs)
-- =====================================================================

-- Release expired reservation holds back into bank stock
CREATE OR REPLACE FUNCTION public.release_expired_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_rec RECORD;
  v_count integer := 0;
BEGIN
  FOR v_rec IN
    SELECT id, bank_id, blood_group, units
    FROM public.reservations
    WHERE status = 'active' AND expires_at < now()
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.reservations
    SET status = 'expired'
    WHERE id = v_rec.id;

    UPDATE public.stock
    SET units = units + v_rec.units,
        updated_at = now()
    WHERE bank_id = v_rec.bank_id AND blood_group = v_rec.blood_group;

    INSERT INTO public.stock_log (bank_id, blood_group, delta, reason)
    VALUES (v_rec.bank_id, v_rec.blood_group, v_rec.units, 'reservation_hold_expired');

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- Atomically reserve units with row-level lock, 30-minute hold, and audit log
CREATE OR REPLACE FUNCTION public.reserve_blood_units(
  p_request_id uuid,
  p_bank_id uuid,
  p_blood_group text,
  p_units integer
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_stock_units integer;
  v_reservation public.reservations;
BEGIN
  IF p_units IS NULL OR p_units <= 0 THEN
    RAISE EXCEPTION 'Requested units must be positive';
  END IF;

  -- Clean up any expired holds first
  PERFORM public.release_expired_reservations();

  -- Lock the target stock row
  SELECT units INTO v_stock_units
  FROM public.stock
  WHERE bank_id = p_bank_id AND blood_group = p_blood_group
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Blood group % not available at this bank', p_blood_group;
  END IF;

  IF v_stock_units < p_units THEN
    RAISE EXCEPTION 'Insufficient stock: % units available, % requested', v_stock_units, p_units;
  END IF;

  UPDATE public.stock
  SET units = units - p_units,
      updated_at = now()
  WHERE bank_id = p_bank_id AND blood_group = p_blood_group;

  INSERT INTO public.reservations (request_id, bank_id, blood_group, units, expires_at, status)
  VALUES (p_request_id, p_bank_id, p_blood_group, p_units, now() + interval '30 minutes', 'active')
  RETURNING * INTO v_reservation;

  INSERT INTO public.stock_log (bank_id, blood_group, delta, reason)
  VALUES (p_bank_id, p_blood_group, -p_units, 'patient_reservation_hold');

  UPDATE public.requests
  SET status = 'reserved'
  WHERE id = p_request_id;

  RETURN v_reservation;
END;
$$;

-- Confirm collected or cancel an active reservation atomically
CREATE OR REPLACE FUNCTION public.update_reservation_status(
  p_reservation_id uuid,
  p_new_status text,
  p_actor_id uuid DEFAULT NULL
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_res public.reservations;
BEGIN
  IF p_new_status NOT IN ('collected', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid reservation status transition: %', p_new_status;
  END IF;

  SELECT * INTO v_res
  FROM public.reservations
  WHERE id = p_reservation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found';
  END IF;

  IF v_res.status <> 'active' THEN
    RAISE EXCEPTION 'Reservation is already %', v_res.status;
  END IF;

  UPDATE public.reservations
  SET status = p_new_status
  WHERE id = p_reservation_id
  RETURNING * INTO v_res;

  IF p_new_status = 'collected' THEN
    UPDATE public.requests
    SET status = 'fulfilled'
    WHERE id = v_res.request_id;
  ELSIF p_new_status = 'cancelled' THEN
    UPDATE public.stock
    SET units = units + v_res.units,
        updated_at = now()
    WHERE bank_id = v_res.bank_id AND blood_group = v_res.blood_group;

    INSERT INTO public.stock_log (bank_id, blood_group, delta, reason, actor_id)
    VALUES (v_res.bank_id, v_res.blood_group, v_res.units, 'reservation_cancelled_by_bank', p_actor_id);
  END IF;

  RETURN v_res;
END;
$$;

-- Atomic bank stock adjustment (+/- or numeric change) with audit log
CREATE OR REPLACE FUNCTION public.adjust_bank_stock(
  p_bank_id uuid,
  p_blood_group text,
  p_delta integer,
  p_reason text,
  p_actor_id uuid DEFAULT NULL
)
RETURNS public.stock
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_stock public.stock;
BEGIN
  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Audit reason is required';
  END IF;

  SELECT * INTO v_stock
  FROM public.stock
  WHERE bank_id = p_bank_id AND blood_group = p_blood_group
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stock row not found for bank % and group %', p_bank_id, p_blood_group;
  END IF;

  IF v_stock.units + p_delta < 0 THEN
    RAISE EXCEPTION 'Stock cannot become negative (current: %, delta: %)', v_stock.units, p_delta;
  END IF;

  UPDATE public.stock
  SET units = units + p_delta,
      updated_at = now()
  WHERE id = v_stock.id
  RETURNING * INTO v_stock;

  INSERT INTO public.stock_log (bank_id, blood_group, delta, reason, actor_id)
  VALUES (p_bank_id, p_blood_group, p_delta, trim(p_reason), p_actor_id);

  RETURN v_stock;
END;
$$;

-- Nearby Mumbai blood banks sorted by PostGIS distance with stock payload
CREATE OR REPLACE FUNCTION public.find_nearby_banks(
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision DEFAULT 50
)
RETURNS TABLE (
  id uuid,
  name text,
  type text,
  hospital text,
  address text,
  lat double precision,
  lng double precision,
  phone text,
  place_id text,
  distance_km double precision,
  stock_items jsonb,
  last_updated timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  PERFORM public.release_expired_reservations();

  RETURN QUERY
  SELECT
    b.id,
    b.name,
    b.type,
    b.hospital,
    b.address,
    b.lat,
    b.lng,
    b.phone,
    b.place_id,
    round((ST_Distance(b.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography) / 1000.0)::numeric, 2)::double precision AS distance_km,
    COALESCE(
      (
        SELECT jsonb_object_agg(s.blood_group, jsonb_build_object('units', s.units, 'updated_at', s.updated_at))
        FROM public.stock s
        WHERE s.bank_id = b.id
      ),
      '{}'::jsonb
    ) AS stock_items,
    (SELECT max(s2.updated_at) FROM public.stock s2 WHERE s2.bank_id = b.id) AS last_updated
  FROM public.blood_banks b
  WHERE ST_DWithin(
    b.location,
    ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
    p_radius_km * 1000.0
  )
  ORDER BY distance_km ASC;
END;
$$;

-- Privacy-safe donor matching (never exposes phone, exact coords, or street address)
CREATE OR REPLACE FUNCTION public.find_eligible_donors(
  p_lat double precision,
  p_lng double precision,
  p_compatible_groups text[],
  p_radius_km double precision DEFAULT 3
)
RETURNS TABLE (
  donor_id uuid,
  user_id uuid,
  display_name text,
  blood_group text,
  approx_area text,
  approx_distance_km double precision,
  response_rate double precision
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    d.id AS donor_id,
    d.user_id,
    split_part(u.name, ' ', 1) AS display_name,
    d.blood_group,
    COALESCE(d.approx_area, 'Mumbai') AS approx_area,
    round((ST_Distance(d.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography) / 1000.0)::numeric, 1)::double precision AS approx_distance_km,
    CASE
      WHEN d.response_count = 0 THEN 0.75
      ELSE round((d.accepted_count::numeric / d.response_count::numeric), 2)::double precision
    END AS response_rate
  FROM public.donors d
  JOIN public.users u ON u.id = d.user_id
  WHERE d.available = true
    AND d.consent = true
    AND d.age BETWEEN 18 AND 65
    AND d.weight >= 45
    AND d.blood_group = ANY(p_compatible_groups)
    AND (
      d.last_donation_date IS NULL
      OR (d.gender = 'female' AND d.last_donation_date <= (CURRENT_DATE - INTERVAL '120 days'))
      OR (d.gender <> 'female' AND d.last_donation_date <= (CURRENT_DATE - INTERVAL '90 days'))
    )
    AND ST_DWithin(
      d.location,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      p_radius_km * 1000.0
    )
  ORDER BY approx_distance_km ASC, response_rate DESC;
END;
$$;

-- =====================================================================
-- RLS HELPER FUNCTIONS (SECURITY DEFINER to prevent policy recursion)
-- =====================================================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_user_bank_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT bank_id FROM public.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_bank_staff_for(p_bank_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    public.current_user_role() = 'bank' AND public.current_user_bank_id() = p_bank_id,
    false
  );
$$;

-- =====================================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blood_banks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sos_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Users: read/update own profile; admins can read all
CREATE POLICY users_self_read ON public.users
  FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY users_self_update ON public.users
  FOR UPDATE USING (auth.uid() = id);

-- Blood banks & stock: public read (demo stock), bank staff & admin write
CREATE POLICY banks_public_read ON public.blood_banks FOR SELECT USING (true);
CREATE POLICY stock_public_read ON public.stock FOR SELECT USING (true);
CREATE POLICY stock_log_public_read ON public.stock_log FOR SELECT USING (true);

CREATE POLICY stock_bank_insert ON public.stock
  FOR INSERT WITH CHECK (public.is_admin() OR public.is_bank_staff_for(stock.bank_id));
CREATE POLICY stock_bank_update ON public.stock
  FOR UPDATE USING (public.is_admin() OR public.is_bank_staff_for(stock.bank_id))
  WITH CHECK (public.is_admin() OR public.is_bank_staff_for(stock.bank_id));
CREATE POLICY stock_bank_delete ON public.stock
  FOR DELETE USING (public.is_admin() OR public.is_bank_staff_for(stock.bank_id));

-- Donors: strict privacy — only the donor themselves (or admin) can read raw donor rows.
-- Public matching uses the privacy-safe RPC find_eligible_donors() which strips phone/address/coords.
CREATE POLICY donors_owner_all ON public.donors
  FOR ALL USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY donation_history_owner_read ON public.donation_history
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.donors d WHERE d.id = donation_history.donor_id AND d.user_id = auth.uid())
  );

-- Requests & reservations: requester, bank staff (for their bank), and admin
CREATE POLICY requests_read ON public.requests
  FOR SELECT USING (
    requester_id = auth.uid()
    OR is_sos = true
    OR public.current_user_role() IN ('bank', 'admin')
  );
CREATE POLICY requests_insert ON public.requests
  FOR INSERT WITH CHECK (requester_id IS NULL OR requester_id = auth.uid());

CREATE POLICY reservations_read ON public.reservations
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.requests r WHERE r.id = reservations.request_id AND r.requester_id = auth.uid())
    OR public.is_admin()
    OR public.is_bank_staff_for(reservations.bank_id)
  );

-- SOS matches: involved donor, request owner, or admin
CREATE POLICY sos_matches_read ON public.sos_matches
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.donors d WHERE d.id = sos_matches.donor_id AND d.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.requests r WHERE r.id = sos_matches.request_id AND r.requester_id = auth.uid())
    OR public.is_admin()
  );
CREATE POLICY sos_matches_donor_update ON public.sos_matches
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.donors d WHERE d.id = sos_matches.donor_id AND d.user_id = auth.uid())
  );

-- Campaigns: public read, admin write; registrations readable by owner/admin
CREATE POLICY campaigns_public_read ON public.campaigns FOR SELECT USING (true);
CREATE POLICY campaigns_admin_insert ON public.campaigns
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY campaigns_admin_update ON public.campaigns
  FOR UPDATE USING (public.is_admin())
  WITH CHECK (public.is_admin());
CREATE POLICY campaigns_admin_delete ON public.campaigns
  FOR DELETE USING (public.is_admin());
CREATE POLICY campaign_reg_insert ON public.campaign_registrations
  FOR INSERT WITH CHECK (user_id IS NULL OR user_id = auth.uid());
CREATE POLICY campaign_reg_read ON public.campaign_registrations
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- Notifications: strictly owner only
CREATE POLICY notifications_owner ON public.notifications
  FOR ALL USING (user_id = auth.uid());

-- =====================================================================
-- SUPABASE REALTIME PUBLICATION
-- =====================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.stock;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reservations;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sos_matches;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.requests;
  END IF;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- =====================================================================
-- SCHEMA / TABLE / FUNCTION GRANTS (RLS still enforces row-level access)
-- =====================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
