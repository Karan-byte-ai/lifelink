import Link from 'next/link';
import { HeartHandshake, LogIn } from 'lucide-react';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { checkDonorEligibility } from '@/lib/blood';
import { DonorDashboardClient } from '@/components/DonorDashboardClient';
import type { DonorProfile, Gender } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function DonorDashboardPage() {
  const user = await getCurrentUserProfile();

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <LogIn className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-zinc-900">Sign in to view your Donor Dashboard</h1>
        <p className="text-sm text-zinc-600">
          Use the Demo Donor account or create your own donor profile to track eligibility,
          next-eligible date, and donation history.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/login"
            className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
          >
            Sign In / Demo Mode
          </Link>
          <Link
            href="/donor/register"
            className="rounded-xl border border-zinc-200 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
          >
            Register as Donor
          </Link>
        </div>
      </div>
    );
  }

  const admin = createAdminSupabaseClient();
  const { data: donorRow } = admin
    ? await admin.from('donors').select('*').eq('user_id', user.id).maybeSingle()
    : { data: null };

  if (!donorRow) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <HeartHandshake className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-zinc-900">Complete Your Donor Registration</h1>
        <p className="text-sm text-zinc-600">
          You are signed in as <strong>{user.name}</strong> ({user.role}), but you haven&apos;t
          set up a Mumbai donor profile yet.
        </p>
        <Link
          href="/donor/register"
          className="inline-block rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
        >
          Register as a Donor →
        </Link>
      </div>
    );
  }

  const { data: history } = admin
    ? await admin
        .from('donation_history')
        .select('id, bank_name, donated_at, units, notes')
        .eq('donor_id', donorRow.id)
        .order('donated_at', { ascending: false })
    : { data: [] };

  const eligibility = checkDonorEligibility({
    age: donorRow.age,
    weight: donorRow.weight,
    gender: donorRow.gender as Gender,
    lastDonationDate: donorRow.last_donation_date,
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">Donor Dashboard</h1>
        <p className="text-sm text-zinc-600">
          Track your donation eligibility, recovery countdown, SOS availability, and past
          donations.
        </p>
      </div>

      <DonorDashboardClient
        userName={user.name}
        initialDonor={donorRow as DonorProfile}
        initialHistory={history ?? []}
        initialEligibility={eligibility}
      />
    </div>
  );
}
