'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bike,
  CheckCircle2,
  Clock,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Truck,
} from 'lucide-react';

interface DeliveryData {
  id: string;
  provider: string;
  mode: string;
  status: string;
  drop_address: string;
  drop_area: string;
  base_fare?: number;
  fare: number;
  rider_bonus: number;
  rider_payout?: number;
  max_transit_minutes: number;
  bank_note: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  blood_banks: { name: string; address: string; phone: string | null } | null;
  delivery_riders: { name: string; vehicle_type: string; provider: string } | null;
  prescriptions: { status: string }[] | { status: string } | null;
}

interface EventItem {
  id: string;
  event: string;
  actor: string;
  created_at: string;
}

export function DeliveryTrackerClient({
  deliveryId,
  initialDelivery,
  initialEvents,
}: {
  deliveryId: string;
  initialDelivery: DeliveryData;
  initialEvents: EventItem[];
}) {
  const [delivery, setDelivery] = useState(initialDelivery);
  const [events, setEvents] = useState(initialEvents);
  const [otp, setOtp] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`lifelink_otp_${deliveryId}`);
      if (saved) setOtp(saved);
    } catch {
      // ignore
    }
  }, [deliveryId]);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/deliveries/${deliveryId}`);
    const json = await res.json();
    if (res.ok && json.delivery) {
      setDelivery(json.delivery);
      setEvents(json.events ?? []);
    }
  }, [deliveryId]);

  useEffect(() => {
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, [refresh]);

  async function handleRegenerateOtp() {
    setRegenerating(true);
    try {
      const res = await fetch(`/api/deliveries/${deliveryId}`, { method: 'POST' });
      const json = await res.json();
      if (res.ok && json.delivery_otp) {
        setOtp(json.delivery_otp);
        try {
          sessionStorage.setItem(`lifelink_otp_${deliveryId}`, json.delivery_otp);
        } catch {
          // ignore
        }
        refresh();
      }
    } finally {
      setRegenerating(false);
    }
  }

  const prescStatus = Array.isArray(delivery.prescriptions)
    ? delivery.prescriptions[0]?.status
    : delivery.prescriptions?.status;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <div className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold uppercase text-red-800">
                {delivery.status.replaceAll('_', ' ')}
              </span>
              <h2 className="mt-2 text-lg font-extrabold text-zinc-900">
                {delivery.provider.toUpperCase()} ·{' '}
                {delivery.mode === 'emergency' ? 'Emergency Blood Delivery' : 'Standard Blood Delivery'}
              </h2>
            </div>
            <button
              type="button"
              onClick={refresh}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          <div className="grid gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-zinc-500">Pickup (Locked):</span>
              <div className="font-bold text-zinc-900">{delivery.blood_banks?.name}</div>
              <div className="text-zinc-600">{delivery.blood_banks?.address}</div>
            </div>
            <div>
              <span className="text-zinc-500">Drop Location:</span>
              <div className="font-bold text-zinc-900">{delivery.drop_area}</div>
              <div className="text-zinc-600">{delivery.drop_address}</div>
            </div>
            <div>
              <span className="text-zinc-500">Prescription Status:</span>{' '}
              <strong className="uppercase text-zinc-900">{prescStatus ?? 'pending'}</strong>
            </div>
            <div>
              <span className="text-zinc-500">Max Transit Window:</span>{' '}
              <strong className="text-zinc-900">{delivery.max_transit_minutes} min</strong>
            </div>
          </div>

          {delivery.delivery_riders && (
            <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
              <div className="flex items-center gap-2">
                <Bike className="h-4 w-4 text-emerald-700" />
                <span>
                  Assigned Single Rider: <strong>{delivery.delivery_riders.name}</strong> (
                  {delivery.delivery_riders.vehicle_type})
                </span>
              </div>
              <span className="font-bold text-emerald-800">
                ₹{delivery.rider_payout || delivery.fare} total
              </span>
            </div>
          )}

          {delivery.bank_note && (
            <div className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 ring-1 ring-amber-200">
              Bank Note: {delivery.bank_note}
            </div>
          )}
        </div>

        {/* Event Timeline */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
            <Clock className="h-4 w-4 text-red-600" />
            Delivery Timeline
          </h3>
          <div className="space-y-2.5">
            {events.map((ev) => (
              <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <div>
                  <div className="font-medium text-zinc-900">{ev.event}</div>
                  <div className="text-[11px] text-zinc-400">
                    {new Date(ev.created_at).toLocaleTimeString()} · {ev.actor}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Column: Delivery OTP + Demo Testing Links */}
      <aside className="space-y-4">
        <div className="rounded-3xl border border-red-200 bg-red-50/70 p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-red-900">
            <KeyRound className="h-4 w-4 text-red-600" />
            Patient Drop-Off Delivery OTP
          </div>
          <p className="text-xs text-zinc-700">
            Share this 6-digit OTP with the rider <strong>only</strong> after receiving the sealed
            cold box. Stored hashed in Postgres.
          </p>

          {otp ? (
            <div className="rounded-2xl border border-red-200 bg-white p-4 text-center">
              <div className="font-mono text-2xl font-extrabold tracking-widest text-red-700">
                {otp}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-red-200 bg-white p-3 text-center text-xs text-zinc-500">
              OTP not cached in this browser tab. Click below to issue a fresh 6-digit OTP.
            </div>
          )}

          <button
            type="button"
            disabled={regenerating}
            onClick={handleRegenerateOtp}
            className="w-full rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            {regenerating ? 'Generating...' : otp ? 'Regenerate Delivery OTP' : 'Generate Delivery OTP'}
          </button>
        </div>

        <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-zinc-900">
            <Truck className="h-4 w-4 text-red-600" />
            Demo Role Shortcuts
          </div>
          <p className="text-zinc-600">
            Open the simulated rider view or bank staff approval/verification portals:
          </p>
          <div className="flex flex-col gap-2">
            <Link
              href={`/rider/${deliveryId}`}
              className="rounded-xl bg-red-600 px-3.5 py-2 text-center font-bold text-white hover:bg-red-700"
            >
              Open Simulated Rider View →
            </Link>
            <Link
              href="/bank/deliveries"
              className="rounded-xl border border-zinc-200 px-3.5 py-2 text-center font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              Bank Prescription Approval
            </Link>
            <Link
              href="/bank/verify"
              className="rounded-xl border border-zinc-200 px-3.5 py-2 text-center font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              Bank Pickup Code Verify
            </Link>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-2xl border border-zinc-200 bg-white p-3.5 text-[11px] text-zinc-600">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
          <span>Delivery is arranged by the bank; transport conditions are set by the bank.</span>
        </div>
      </aside>
    </div>
  );
}
