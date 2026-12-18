'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, ExternalLink, FileText, XCircle } from 'lucide-react';

export interface BankDeliveryItem {
  id: string;
  provider: string;
  mode: string;
  status: string;
  drop_area: string;
  max_transit_minutes: number;
  created_at: string;
  prescription_signed_url: string | null;
  blood_banks: { name: string } | null;
  reservations: {
    blood_group: string;
    units: number;
    requests: { patient_name: string; purpose: string | null } | null;
  } | null;
  prescriptions: { file_name: string | null; status: string } | null;
  delivery_riders: { name: string; vehicle_type: string; provider: string } | null;
}

export function BankDeliveriesClient({
  initialDeliveries,
}: {
  initialDeliveries: BankDeliveryItem[];
}) {
  const [items, setItems] = useState(initialDeliveries);
  const [transitMinsMap, setTransitMinsMap] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const d of initialDeliveries) {
      map[d.id] = d.max_transit_minutes || 30;
    }
    return map;
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/bank/deliveries');
    const json = await res.json();
    if (res.ok && Array.isArray(json.deliveries)) {
      setItems(json.deliveries);
    }
  }

  async function handleDecision(deliveryId: string, decision: 'approved' | 'rejected') {
    setError(null);
    setBusyId(deliveryId);
    try {
      const res = await fetch('/api/bank/deliveries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          delivery_id: deliveryId,
          decision,
          max_transit_minutes: transitMinsMap[deliveryId] ?? 30,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not update delivery approval.');
        return;
      }
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-2xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700 ring-1 ring-red-200">
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          No delivery requests for your blood bank yet.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const prescStatus = item.prescriptions?.status ?? 'pending';
            return (
              <div
                key={item.id}
                className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.mode === 'emergency' && (
                        <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-white">
                          EMERGENCY
                        </span>
                      )}
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-red-800">
                        {item.status.replaceAll('_', ' ')}
                      </span>
                      <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-zinc-700">
                        {item.provider} · {item.mode}
                      </span>
                      <span className="text-xs font-mono text-zinc-400">
                        #{item.id.slice(0, 8).toUpperCase()}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-zinc-900">
                      {item.reservations?.units ?? 1} unit(s) of{' '}
                      <span className="text-red-700">{item.reservations?.blood_group}</span> ·
                      Patient: {item.reservations?.requests?.patient_name ?? 'Patient'}
                    </h3>
                    <p className="text-xs text-zinc-600">
                      Drop Area: <strong>{item.drop_area}</strong> · Bank:{' '}
                      {item.blood_banks?.name}
                    </p>
                  </div>

                  {item.prescription_signed_url && (
                    <a
                      href={item.prescription_signed_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
                    >
                      <FileText className="h-4 w-4 text-red-600" />
                      View Private Prescription
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {prescStatus === 'pending' ? (
                  <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                        <Clock className="h-3.5 w-3.5 text-amber-700" />
                        Set Max Transit Minutes (Cold-Chain Window)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={120}
                        value={transitMinsMap[item.id] ?? 30}
                        onChange={(e) =>
                          setTransitMinsMap((prev) => ({
                            ...prev,
                            [item.id]: Math.max(10, Math.min(120, Number(e.target.value))),
                          }))
                        }
                        className="mt-1 w-32 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm font-bold outline-none focus:border-red-400"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleDecision(item.id, 'rejected')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" />
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleDecision(item.id, 'approved')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {busyId === item.id ? 'Dispatching...' : 'Approve & Dispatch 1 Rider'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-zinc-50 px-4 py-2.5 text-xs">
                    <span>
                      Prescription: <strong className="uppercase">{prescStatus}</strong> · Max{' '}
                      <strong>{item.max_transit_minutes} min</strong>
                      {item.delivery_riders && (
                        <>
                          {' '}
                          · Assigned Rider: <strong>{item.delivery_riders.name}</strong>
                        </>
                      )}
                    </span>
                    <div className="flex gap-3">
                      <Link
                        href={`/rider/${item.id}`}
                        className="font-semibold text-red-700 hover:underline"
                      >
                        Rider View →
                      </Link>
                      <Link
                        href={`/bank/verify?deliveryId=${item.id}`}
                        className="font-semibold text-zinc-800 hover:underline"
                      >
                        Verify Pickup →
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
