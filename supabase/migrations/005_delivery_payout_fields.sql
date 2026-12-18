-- LifeLink Phase 4 + Delivery Single Source of Truth
-- Adds base_fare and rider_payout columns to deliveries and backfills existing rows.

ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS base_fare integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rider_payout integer NOT NULL DEFAULT 0;

UPDATE public.deliveries
SET
  base_fare = CASE WHEN base_fare = 0 THEN fare ELSE base_fare END,
  rider_payout = CASE WHEN rider_payout = 0 THEN fare + rider_bonus ELSE rider_payout END;
