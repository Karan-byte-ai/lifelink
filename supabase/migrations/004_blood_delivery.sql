-- LifeLink Phase 3.5: Emergency and Standard Blood Delivery
-- Migration 004: deliveries, delivery_riders, delivery_events, prescriptions, private storage bucket, non-recursive RLS

-- 1. Delivery Riders (Simulated Mumbai fleet for Uber, Ola, Rapido)
CREATE TABLE IF NOT EXISTS public.delivery_riders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider IN ('uber', 'ola', 'rapido')),
  name text NOT NULL,
  vehicle_type text NOT NULL DEFAULT 'bike',
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Deliveries
CREATE TABLE IF NOT EXISTS public.deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  requester_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  bank_id uuid NOT NULL REFERENCES public.blood_banks(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('uber', 'ola', 'rapido')),
  mode text NOT NULL CHECK (mode IN ('standard', 'emergency')) DEFAULT 'standard',
  status text NOT NULL CHECK (status IN (
    'pending_bank_approval',
    'approved',
    'rejected',
    'rider_assigned',
    'rider_accepted',
    'training_completed',
    'picked_up',
    'in_transit',
    'delivered',
    'cancelled'
  )) DEFAULT 'pending_bank_approval',
  drop_address text NOT NULL,
  drop_area text NOT NULL,
  drop_lat double precision NOT NULL,
  drop_lng double precision NOT NULL,
  fare integer NOT NULL DEFAULT 0,
  rider_bonus integer NOT NULL DEFAULT 80,
  assigned_rider_id uuid REFERENCES public.delivery_riders(id) ON DELETE SET NULL,
  pickup_code_hash text,
  pickup_code_expires_at timestamptz,
  pickup_attempts integer NOT NULL DEFAULT 0,
  delivery_otp_hash text,
  delivery_otp_expires_at timestamptz,
  otp_attempts integer NOT NULL DEFAULT 0,
  max_transit_minutes integer NOT NULL DEFAULT 30 CHECK (max_transit_minutes BETWEEN 10 AND 120),
  checklist_completed boolean NOT NULL DEFAULT false,
  bank_note text,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deliveries_reservation ON public.deliveries (reservation_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_bank_status ON public.deliveries (bank_id, status);

-- 3. Delivery Events (Audit timeline)
CREATE TABLE IF NOT EXISTS public.delivery_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL REFERENCES public.deliveries(id) ON DELETE CASCADE,
  event text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delivery_events_delivery ON public.delivery_events (delivery_id, created_at ASC);

-- 4. Prescriptions / Requisitions (Private bucket reference)
CREATE TABLE IF NOT EXISTS public.prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid UNIQUE NOT NULL REFERENCES public.deliveries(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  file_name text,
  status text NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Private Supabase Storage bucket for prescriptions
INSERT INTO storage.buckets (id, name, public)
VALUES ('prescriptions', 'prescriptions', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- 6. SECURITY DEFINER helpers (fixed search_path = public, zero RLS recursion)
CREATE OR REPLACE FUNCTION public.is_delivery_owner(p_delivery_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.deliveries d
    WHERE d.id = p_delivery_id AND d.requester_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_delivery_bank_staff(p_delivery_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.deliveries d
    WHERE d.id = p_delivery_id
      AND (public.is_admin() OR public.is_bank_staff_for(d.bank_id))
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_delivery_owner(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_delivery_bank_staff(uuid) TO anon, authenticated, service_role;

-- 7. Row Level Security
ALTER TABLE public.delivery_riders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;

-- Riders: public read for map display (contains only first name & approximate Mumbai coords)
DROP POLICY IF EXISTS riders_public_read ON public.delivery_riders;
CREATE POLICY riders_public_read ON public.delivery_riders
  FOR SELECT USING (true);

-- Deliveries: owner, assigned bank staff, or admin
DROP POLICY IF EXISTS deliveries_read ON public.deliveries;
CREATE POLICY deliveries_read ON public.deliveries
  FOR SELECT USING (
    requester_id = auth.uid()
    OR public.is_admin()
    OR public.is_bank_staff_for(deliveries.bank_id)
  );

DROP POLICY IF EXISTS deliveries_insert ON public.deliveries;
CREATE POLICY deliveries_insert ON public.deliveries
  FOR INSERT WITH CHECK (requester_id IS NULL OR requester_id = auth.uid());

DROP POLICY IF EXISTS deliveries_update ON public.deliveries;
CREATE POLICY deliveries_update ON public.deliveries
  FOR UPDATE USING (
    requester_id = auth.uid()
    OR public.is_admin()
    OR public.is_bank_staff_for(deliveries.bank_id)
  );

-- Delivery events: owner, bank staff, or admin
DROP POLICY IF EXISTS delivery_events_read ON public.delivery_events;
CREATE POLICY delivery_events_read ON public.delivery_events
  FOR SELECT USING (
    public.is_delivery_owner(delivery_events.delivery_id)
    OR public.is_delivery_bank_staff(delivery_events.delivery_id)
  );

-- Prescriptions: strictly owner, assigned bank staff, or admin (never public)
DROP POLICY IF EXISTS prescriptions_read ON public.prescriptions;
CREATE POLICY prescriptions_read ON public.prescriptions
  FOR SELECT USING (
    public.is_delivery_owner(prescriptions.delivery_id)
    OR public.is_delivery_bank_staff(prescriptions.delivery_id)
  );

-- 8. Grants for API roles
GRANT ALL PRIVILEGES ON TABLE public.delivery_riders, public.deliveries, public.delivery_events, public.prescriptions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.delivery_riders, public.deliveries, public.delivery_events, public.prescriptions TO anon, authenticated;

-- 9. Realtime publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.deliveries;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_events;
  END IF;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- 10. Seed 12 simulated Mumbai riders across Uber, Ola, and Rapido (idempotent if empty)
INSERT INTO public.delivery_riders (provider, name, vehicle_type, lat, lng, available)
SELECT v.provider, v.name, v.vehicle_type, v.lat, v.lng, v.available
FROM (
  VALUES
    ('uber',   'Sameer K.',   'Medical Bike', 19.0065, 72.8428, true),
    ('uber',   'Rajesh M.',   'Cab Mini',     19.0442, 72.8331, true),
    ('uber',   'Imran S.',    'Medical Bike', 19.0812, 72.9022, true),
    ('uber',   'Nikhil P.',   'Cab Mini',     19.1225, 72.8390, true),
    ('ola',    'Mahesh T.',   'Cab Mini',     19.0155, 72.8462, true),
    ('ola',    'Deepak R.',   'Medical Bike', 19.0598, 72.8295, true),
    ('ola',    'Sandeep V.',  'Cab Mini',     19.0920, 72.8850, true),
    ('ola',    'Arjun D.',    'Medical Bike', 19.1190, 72.9120, true),
    ('rapido', 'Karan G.',    'Medical Bike', 19.0038, 72.8401, true),
    ('rapido', 'Pratik B.',   'Medical Bike', 19.0361, 72.8588, true),
    ('rapido', 'Tushar N.',   'Medical Bike', 19.0745, 72.8780, true),
    ('rapido', 'Yogesh C.',   'Medical Bike', 19.1095, 72.8565, true)
) AS v(provider, name, vehicle_type, lat, lng, available)
WHERE NOT EXISTS (SELECT 1 FROM public.delivery_riders LIMIT 1);
