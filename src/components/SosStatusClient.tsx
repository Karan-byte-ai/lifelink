'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  Clock,
  Navigation,
  Phone,
  Radio,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Zap,
} from 'lucide-react';

interface SosStatusPayload {
  request: {
    id: string;
    hospital_name: string;
    blood_group: string;
    units: number;
    urgency: string;
    priority_score: number;
    escalation_stage: '3km' | '5km' | '10km';
    status: string;
    lat: number;
    lng: number;
    created_at: string;
  };
  banks: {
    id: string;
    name: string;
    type: string;
    hospital: string;
    address: string;
    phone: string | null;
    lat: number;
    lng: number;
    distance_km: number;
    units_available: number;
  }[];
  matches: {
    id: string;
    radius_km: number;
    distance_km: number;
    compatibility_rank: number;
    status: 'notified' | 'accepted' | 'declined' | 'expired';
    eta_minutes: number | null;
    notified_at: string;
    responded_at: string | null;
    blood_group: string;
    approx_area: string;
    display_name: string;
    phone: string | null;
  }[];
  counts: {
    notified: number;
    accepted: number;
    declined: number;
  };
}

export function SosStatusClient({
  requestId,
  initialData,
}: {
  requestId: string;
  initialData: SosStatusPayload;
}) {
  const [data, setData] = useState(initialData);
  const [escalating, setEscalating] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/sos/${requestId}`);
    const json = await res.json();
    if (res.ok && json.request) {
      setData(json);
    }
  }, [requestId]);

  useEffect(() => {
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, [refresh]);

  async function handleForceEscalate() {
    setEscalating(true);
    try {
      await fetch(`/api/sos/${requestId}`, { method: 'POST' });
      await refresh();
    } finally {
      setEscalating(false);
    }
  }

  const { request, banks, matches, counts } = data;

  return (
    <div className="space-y-6">
      {/* Top Status & Escalation Ladder */}
      <div className="rounded-3xl border-2 border-red-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1 text-xs font-extrabold uppercase text-white">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                {request.urgency} · Priority {request.priority_score}/100
              </span>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                Radius Stage: {request.escalation_stage}
              </span>
              <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-bold uppercase text-zinc-700">
                {request.status}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-extrabold text-zinc-900">
              {request.units} unit(s) of <span className="text-red-700">{request.blood_group}</span>{' '}
              at {request.hospital_name}
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {request.escalation_stage !== '10km' && (
              <button
                type="button"
                disabled={escalating}
                onClick={handleForceEscalate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                <Zap className="h-3.5 w-3.5" />
                {escalating ? 'Widening...' : 'Widen Radius Now (Demo)'}
              </button>
            )}
            <button
              type="button"
              onClick={refresh}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* Escalation Progress Bar */}
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          {(['3km', '5km', '10km'] as const).map((stage) => {
            const active =
              stage === '3km' ||
              (stage === '5km' && request.escalation_stage !== '3km') ||
              (stage === '10km' && request.escalation_stage === '10km');
            return (
              <div
                key={stage}
                className={`rounded-xl border px-3 py-2 font-bold ${
                  active
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-400'
                }`}
              >
                {stage} Radius {active ? '✓ Active' : 'Pending'}
              </div>
            );
          })}
        </div>

        {/* Live Counts */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-center">
            <div className="text-xs text-zinc-500">Donors Notified</div>
            <div className="text-2xl font-extrabold text-zinc-900">{counts.notified}</div>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-center">
            <div className="text-xs text-emerald-700">Accepted</div>
            <div className="text-2xl font-extrabold text-emerald-700">{counts.accepted}</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-center">
            <div className="text-xs text-zinc-500">Banks With Stock</div>
            <div className="text-2xl font-extrabold text-red-600">{banks.length}</div>
          </div>
        </div>
      </div>

      {/* Parallel Results: Banks with Stock + Matched Donors */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-3">
          <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900">
            <Building2 className="h-5 w-5 text-red-600" />
            Nearby Blood Banks With {request.blood_group} Stock
          </h3>

          {banks.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No nearby bank currently has {request.blood_group} in demo stock. Relying on matched
              eligible donors.
            </p>
          ) : (
            <div className="space-y-3">
              {banks.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-zinc-900">{b.name}</span>
                      <div className="text-zinc-500">
                        {b.distance_km} km away · {b.type.toUpperCase()} · Demo data
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                      {b.units_available}u {request.blood_group}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/find-blood"
                      className="rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white hover:bg-red-700"
                    >
                      Reserve (30m hold)
                    </Link>
                    <Link
                      href="/reservations"
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-semibold text-zinc-800 hover:bg-zinc-50"
                    >
                      Deliver
                    </Link>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&origin=${request.lat},${request.lng}&destination=${b.lat},${b.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Navigation className="h-3 w-3" /> Directions
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900">
              <UserCheck className="h-5 w-5 text-red-600" />
              Matched Eligible Donors ({matches.length})
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" /> Privacy protected
            </span>
          </div>

          {matches.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Searching eligible donors in {request.escalation_stage} radius...
            </p>
          ) : (
            <div className="space-y-3">
              {matches.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-2xl border p-3.5 text-xs space-y-1.5 ${
                    m.status === 'accepted'
                      ? 'border-emerald-300 bg-emerald-50/70'
                      : 'border-zinc-200 bg-zinc-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-red-600 px-2 py-0.5 font-bold text-white">
                        {m.blood_group}
                      </span>
                      <span className="font-bold text-zinc-900">{m.display_name}</span>
                      <span className="text-zinc-500">
                        ~{m.distance_km} km · {m.approx_area}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        m.status === 'accepted'
                          ? 'bg-emerald-600 text-white'
                          : m.status === 'declined'
                            ? 'bg-zinc-200 text-zinc-600'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>

                  {m.status === 'accepted' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-emerald-900">
                      <span className="inline-flex items-center gap-1 font-bold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        ETA: {m.eta_minutes ?? 15} mins
                      </span>
                      {m.phone && (
                        <a
                          href={`tel:${m.phone}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 font-bold text-white"
                        >
                          <Phone className="h-3 w-3" /> {m.phone}
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                      <Clock className="h-3 w-3" />
                      Contact number hidden until donor accepts
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
