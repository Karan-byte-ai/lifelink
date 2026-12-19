-- LifeLink Real-Time Blood Delivery State Machine + Live Rider GPS
-- Safe to run on existing database.

ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS rider_lat double precision,
  ADD COLUMN IF NOT EXISTS rider_lng double precision,
  ADD COLUMN IF NOT EXISTS rider_updated_at timestamptz;

-- Allow 'reserved' in deliveries.status check constraint
ALTER TABLE public.deliveries DROP CONSTRAINT IF EXISTS deliveries_status_check;
ALTER TABLE public.deliveries ADD CONSTRAINT deliveries_status_check CHECK (
  status IN (
    'reserved',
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
  )
);
