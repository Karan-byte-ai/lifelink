import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { runSosEscalationForRequest } from '@/lib/sos';
import { SosStatusClient } from '@/components/SosStatusClient';

export const dynamic = 'force-dynamic';

export default async function SosStatusPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const admin = createAdminSupabaseClient();

  if (!admin) {
    return <div className="p-8 text-center text-sm">Supabase not configured.</div>;
  }

  await runSosEscalationForRequest(admin, id);

  const { data: reqRow } = await admin
    .from('requests')
    .select(
      'id, hospital_name, blood_group, units, urgency, priority_score, escalation_stage, status, lat, lng, created_at'
    )
    .eq('id', id)
    .maybeSingle();

  if (!reqRow) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center space-y-3">
        <h1 className="text-xl font-bold text-zinc-900">SOS Request Not Found</h1>
        <Link href="/sos" className="text-xs font-bold text-red-700 hover:underline">
          ← Trigger New Emergency SOS
        </Link>
      </div>
    );
  }

  const [banksRes, matchesRes] = await Promise.all([
    admin.rpc('find_nearby_banks', {
      p_lat: reqRow.lat,
      p_lng: reqRow.lng,
      p_radius_km: 30,
    }),
    admin
      .from('sos_matches')
      .select(
        'id, radius_km, distance_km, compatibility_rank, status, eta_minutes, notified_at, responded_at, donors(blood_group, approx_area, users(name, phone))'
      )
      .eq('request_id', id)
      .order('compatibility_rank', { ascending: true })
      .order('distance_km', { ascending: true }),
  ]);

  const banksWithStock = (Array.isArray(banksRes.data) ? banksRes.data : [])
    .filter((b) => Number(b.stock_items?.[reqRow.blood_group]?.units ?? 0) > 0)
    .slice(0, 8)
    .map((b) => ({
      id: b.id,
      name: b.name,
      type: b.type,
      hospital: b.hospital,
      address: b.address,
      phone: b.phone,
      lat: b.lat,
      lng: b.lng,
      distance_km: b.distance_km,
      units_available: Number(b.stock_items?.[reqRow.blood_group]?.units ?? 0),
    }));

  const matches = (matchesRes.data ?? []).map((m) => {
    const donorObj = Array.isArray(m.donors) ? m.donors[0] : m.donors;
    const userObj = donorObj?.users
      ? Array.isArray(donorObj.users)
        ? donorObj.users[0]
        : donorObj.users
      : null;
    const accepted = m.status === 'accepted';
    const fullName = userObj?.name ?? 'Mumbai Donor';
    return {
      id: m.id,
      radius_km: m.radius_km,
      distance_km: m.distance_km,
      compatibility_rank: m.compatibility_rank,
      status: m.status,
      eta_minutes: m.eta_minutes,
      notified_at: m.notified_at,
      responded_at: m.responded_at,
      blood_group: donorObj?.blood_group ?? reqRow.blood_group,
      approx_area: donorObj?.approx_area ?? 'Mumbai',
      display_name: accepted ? fullName : fullName.split(' ')[0],
      phone: accepted ? userObj?.phone ?? null : null,
    };
  });

  const initialData = {
    request: reqRow,
    banks: banksWithStock,
    matches,
    counts: {
      notified: matches.length,
      accepted: matches.filter((m) => m.status === 'accepted').length,
      declined: matches.filter((m) => m.status === 'declined').length,
    },
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">
          <ShieldAlert className="h-3.5 w-3.5" />
          Live SOS Orchestrator
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          Emergency SOS Status
        </h1>
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <SosStatusClient requestId={id} initialData={initialData as any} />
    </div>
  );
}
