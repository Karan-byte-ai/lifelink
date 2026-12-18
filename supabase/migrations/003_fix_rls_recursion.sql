-- LifeLink: Fix RLS infinite recursion on public.users
-- Safe to run once in Supabase SQL Editor on an existing database.

-- 1. SECURITY DEFINER helpers (fixed search_path = public; bypass RLS safely)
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

GRANT EXECUTE ON FUNCTION public.current_user_role() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_bank_id() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_bank_staff_for(uuid) TO anon, authenticated, service_role;

-- 2. Drop and recreate all policies that queried public.users directly

-- public.users
DROP POLICY IF EXISTS users_self_read ON public.users;
CREATE POLICY users_self_read ON public.users
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

-- public.blood_banks, public.stock, public.stock_log (keep public read for unauthenticated visitors)
DROP POLICY IF EXISTS banks_public_read ON public.blood_banks;
CREATE POLICY banks_public_read ON public.blood_banks
  FOR SELECT USING (true);

DROP POLICY IF EXISTS stock_public_read ON public.stock;
CREATE POLICY stock_public_read ON public.stock
  FOR SELECT USING (true);

DROP POLICY IF EXISTS stock_log_public_read ON public.stock_log;
CREATE POLICY stock_log_public_read ON public.stock_log
  FOR SELECT USING (true);

DROP POLICY IF EXISTS stock_bank_write ON public.stock;
CREATE POLICY stock_bank_insert ON public.stock
  FOR INSERT WITH CHECK (public.is_admin() OR public.is_bank_staff_for(stock.bank_id));
CREATE POLICY stock_bank_update ON public.stock
  FOR UPDATE USING (public.is_admin() OR public.is_bank_staff_for(stock.bank_id))
  WITH CHECK (public.is_admin() OR public.is_bank_staff_for(stock.bank_id));
CREATE POLICY stock_bank_delete ON public.stock
  FOR DELETE USING (public.is_admin() OR public.is_bank_staff_for(stock.bank_id));

-- public.donors
DROP POLICY IF EXISTS donors_owner_all ON public.donors;
CREATE POLICY donors_owner_all ON public.donors
  FOR ALL USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- public.requests
DROP POLICY IF EXISTS requests_read ON public.requests;
CREATE POLICY requests_read ON public.requests
  FOR SELECT USING (
    requester_id = auth.uid()
    OR is_sos = true
    OR public.current_user_role() IN ('bank', 'admin')
  );

-- public.reservations
DROP POLICY IF EXISTS reservations_read ON public.reservations;
CREATE POLICY reservations_read ON public.reservations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.requests r
      WHERE r.id = reservations.request_id AND r.requester_id = auth.uid()
    )
    OR public.is_admin()
    OR public.is_bank_staff_for(reservations.bank_id)
  );

-- public.sos_matches
DROP POLICY IF EXISTS sos_matches_read ON public.sos_matches;
CREATE POLICY sos_matches_read ON public.sos_matches
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.donors d
      WHERE d.id = sos_matches.donor_id AND d.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.requests r
      WHERE r.id = sos_matches.request_id AND r.requester_id = auth.uid()
    )
    OR public.is_admin()
  );

-- public.campaigns (keep public read for unauthenticated visitors)
DROP POLICY IF EXISTS campaigns_public_read ON public.campaigns;
CREATE POLICY campaigns_public_read ON public.campaigns
  FOR SELECT USING (true);

DROP POLICY IF EXISTS campaigns_admin_write ON public.campaigns;
CREATE POLICY campaigns_admin_insert ON public.campaigns
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY campaigns_admin_update ON public.campaigns
  FOR UPDATE USING (public.is_admin())
  WITH CHECK (public.is_admin());
CREATE POLICY campaigns_admin_delete ON public.campaigns
  FOR DELETE USING (public.is_admin());

-- public.campaign_registrations
DROP POLICY IF EXISTS campaign_reg_read ON public.campaign_registrations;
CREATE POLICY campaign_reg_read ON public.campaign_registrations
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());
