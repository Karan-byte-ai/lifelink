-- LifeLink Rapido/Uber-style Rider Profile Details
-- Safe to run on existing database.

ALTER TABLE public.delivery_riders
  ADD COLUMN IF NOT EXISTS phone text DEFAULT '+91-9820055100',
  ADD COLUMN IF NOT EXISTS vehicle_model text DEFAULT 'Honda Activa 6G',
  ADD COLUMN IF NOT EXISTS vehicle_number text DEFAULT 'MH-03-LL-4821',
  ADD COLUMN IF NOT EXISTS rating numeric(2,1) DEFAULT 4.9,
  ADD COLUMN IF NOT EXISTS completed_deliveries integer DEFAULT 142;

ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS rider_name text,
  ADD COLUMN IF NOT EXISTS rider_phone text,
  ADD COLUMN IF NOT EXISTS rider_vehicle_model text,
  ADD COLUMN IF NOT EXISTS rider_vehicle_number text;
