'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Minus,
  PackageCheck,
  Plus,
  RefreshCw,
  TicketCheck,
  XCircle,
} from 'lucide-react';
import { ALL_BLOOD_GROUPS, getFreshnessStatus } from '@/lib/blood';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { BankPredictionPanel } from '@/components/BankPredictionPanel';
import type { DailyForecastPoint, ShortageAlert } from '@/lib/prediction';
import type { BloodBank, BloodGroup, StockLogEntry } from '@/types/database';

type StockReason = 'donation' | 'issued' | 'expired' | 'correction';

interface StockRow {
  id: string;
  bank_id: string;
  blood_group: BloodGroup;
  units: number;
  updated_at: string;
}

interface ReservationRow {
  id: string;
  request_id: string;
  bank_id: string;
  blood_group: BloodGroup;
  units: number;
  expires_at: string;
  status: 'active' | 'collected' | 'expired' | 'cancelled';
  qr_token: string;
  created_at: string;
  requests: {
    patient_name: string;
    purpose: string | null;
    urgency: string;
  } | null;
}

interface Props {
  role: 'bank' | 'admin';
  initialBank: BloodBank;
  banksList: { id: string; name: string; type: string }[];
  initialStock: StockRow[];
  initialReservations: ReservationRow[];
  initialLogs: StockLogEntry[];
  initialPrediction: { chartData: DailyForecastPoint[]; alerts: ShortageAlert[] };
}

export function BankDashboardClient({
  role,
  initialBank,
  banksList,
  initialStock,
  initialReservations,
  initialLogs,
  initialPrediction,
}: Props) {
  const [bank, setBank] = useState(initialBank);
  const [stock, setStock] = useState<StockRow[]>(initialStock);
  const [reservations, setReservations] = useState<ReservationRow[]>(initialReservations);
  const [logs, setLogs] = useState<StockLogEntry[]>(initialLogs);
  const [prediction, setPrediction] = useState(initialPrediction);

  const [reasonMap, setReasonMap] = useState<Record<string, StockReason>>({});
  const [deltaMap, setDeltaMap] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadBankData = useCallback(async (targetBankId: string) => {
    const res = await fetch(`/api/bank/dashboard?bankId=${targetBankId}`);
    const json = await res.json();
    if (res.ok && json.bank) {
      setBank(json.bank);
      setStock(json.stock ?? []);
      setReservations(json.reservations ?? []);
      setLogs(json.logs ?? []);
      if (json.prediction) setPrediction(json.prediction);
    }
  }, []);

  // Supabase Realtime sync for bank staff
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`bank-dashboard-${bank.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stock', filter: `bank_id=eq.${bank.id}` },
        () => loadBankData(bank.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reservations', filter: `bank_id=eq.${bank.id}` },
        () => loadBankData(bank.id)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [bank.id, loadBankData]);

  async function adjustStock(group: BloodGroup, delta: number, explicitReason?: StockReason) {
    if (delta === 0) return;
    setError(null);
    setSuccessMsg(null);
    setBusyKey(group);
    const reason = explicitReason ?? reasonMap[group] ?? (delta > 0 ? 'donation' : 'issued');

    try {
      const res = await fetch('/api/bank/stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bank_id: bank.id,
          blood_group: group,
          delta,
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to update stock.');
        return;
      }
      setSuccessMsg(
        `Updated ${group} by ${delta > 0 ? `+${delta}` : delta} (${reason}). Patients see this in real time.`
      );
      await loadBankData(bank.id);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleReservationAction(
    reservationId: string,
    status: 'collected' | 'cancelled'
  ) {
    setError(null);
    setSuccessMsg(null);
    setBusyKey(reservationId);
    try {
      const res = await fetch('/api/bank/reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reservation_id: reservationId, status }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to update reservation.');
        return;
      }
      setSuccessMsg(
        status === 'collected'
          ? 'Reservation marked as collected.'
          : 'Reservation cancelled and units returned to stock.'
      );
      await loadBankData(bank.id);
    } finally {
      setBusyKey(null);
    }
  }

  const orderedStock = ALL_BLOOD_GROUPS.map((grp) => {
    return (
      stock.find((s) => s.blood_group === grp) ?? {
        id: grp,
        bank_id: bank.id,
        blood_group: grp,
        units: 0,
        updated_at: bank.created_at,
      }
    );
  });

  const latestUpdate = orderedStock.reduce(
    (max, item) => (item.updated_at > max ? item.updated_at : max),
    bank.created_at
  );
  const overallFreshness = getFreshnessStatus(latestUpdate);

  return (
    <div className="space-y-6">
      {/* Bank Header + Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-red-100 bg-white p-5 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                bank.type === 'gov'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-sky-100 text-sky-800'
              }`}
            >
              {bank.type === 'gov' ? 'Government' : 'Private'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <Clock className="h-3 w-3" />
              {overallFreshness.label}
            </span>
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-800 ring-1 ring-amber-200">
              Demo data
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-zinc-900">{bank.name}</h2>
          <p className="text-xs text-zinc-500">{bank.address}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role === 'admin' && banksList.length > 0 && (
            <select
              value={bank.id}
              onChange={(e) => loadBankData(e.target.value)}
              aria-label="Select Mumbai blood bank"
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold outline-none focus:border-red-400"
            >
              {banksList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.type})
                </option>
              ))}
            </select>
          )}
          <Link
            href="/bank/deliveries"
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-800 hover:bg-red-100"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Delivery Approvals
          </Link>
          <Link
            href="/bank/verify"
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-zinc-800"
          >
            <PackageCheck className="h-3.5 w-3.5" />
            Verify Pickup Code
          </Link>
          <button
            type="button"
            onClick={() => loadBankData(bank.id)}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 ring-1 ring-red-200">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
          {successMsg}
        </div>
      )}

      <BankPredictionPanel chartData={prediction.chartData} alerts={prediction.alerts} />

      {/* 1. Live Stock Management Table (All 8 Blood Groups) */}
      <section className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900">
              <Activity className="h-5 w-5 text-red-600" />
              Blood Inventory (All 8 Groups)
            </h3>
            <p className="text-xs text-zinc-500">
              Every +/- or numeric adjustment writes to the audit log and syncs to patients in real
              time.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-red-800">0u Zero Stock</span>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">1–2u Low Stock</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] uppercase text-zinc-500">
                <th className="py-2.5 pr-3">Group</th>
                <th className="py-2.5 px-3">Units</th>
                <th className="py-2.5 px-3">Freshness</th>
                <th className="py-2.5 px-3">Quick -1 / +1</th>
                <th className="py-2.5 px-3">Custom Delta &amp; Reason</th>
                <th className="py-2.5 pl-3 text-right">Apply</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {orderedStock.map((row) => {
                const isZero = row.units === 0;
                const isLow = row.units > 0 && row.units <= 2;
                const rowBg = isZero
                  ? 'bg-red-50/70'
                  : isLow
                    ? 'bg-amber-50/60'
                    : 'bg-white';
                const freshness = getFreshnessStatus(row.updated_at);
                const rawDelta = deltaMap[row.blood_group] ?? '1';
                const customDelta = Number(rawDelta) || 0;
                const reason = reasonMap[row.blood_group] ?? 'donation';
                const isBusy = busyKey === row.blood_group;

                return (
                  <tr key={row.blood_group} className={rowBg}>
                    <td className="py-3 pr-3">
                      <span className="inline-flex h-8 w-11 items-center justify-center rounded-xl bg-red-600 text-xs font-extrabold text-white">
                        {row.blood_group}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-base font-extrabold ${
                          isZero
                            ? 'text-red-700'
                            : isLow
                              ? 'text-amber-800'
                              : 'text-zinc-900'
                        }`}
                      >
                        {row.units}u
                      </span>
                      {isZero && (
                        <span className="ml-1.5 rounded bg-red-200 px-1.5 py-0.5 text-[10px] font-bold text-red-900">
                          ZERO
                        </span>
                      )}
                      {isLow && (
                        <span className="ml-1.5 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                          LOW
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${
                          freshness.tier === 'fresh'
                            ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                            : freshness.tier === 'aging'
                              ? 'bg-amber-50 text-amber-700 ring-amber-200'
                              : 'bg-red-50 text-red-700 ring-red-200'
                        }`}
                      >
                        {freshness.label}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy || row.units === 0}
                          onClick={() => adjustStock(row.blood_group, -1, 'issued')}
                          aria-label={`Decrease ${row.blood_group} by 1`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => adjustStock(row.blood_group, 1, 'donation')}
                          aria-label={`Increase ${row.blood_group} by 1`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={rawDelta}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/[^0-9-]/g, '').slice(0, 4);
                            setDeltaMap((prev) => ({
                              ...prev,
                              [row.blood_group]: cleaned,
                            }));
                          }}
                          onBlur={() => {
                            const n = Number(rawDelta);
                            if (rawDelta === '' || rawDelta === '-' || Number.isNaN(n)) {
                              setDeltaMap((prev) => ({ ...prev, [row.blood_group]: '1' }));
                            } else {
                              setDeltaMap((prev) => ({
                                ...prev,
                                [row.blood_group]: String(Math.max(-50, Math.min(50, n))),
                              }));
                            }
                          }}
                          aria-label={`Delta for ${row.blood_group}`}
                          className="w-16 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-bold outline-none focus:border-red-400"
                        />
                        <select
                          value={reason}
                          onChange={(e) =>
                            setReasonMap((prev) => ({
                              ...prev,
                              [row.blood_group]: e.target.value as StockReason,
                            }))
                          }
                          aria-label={`Reason for ${row.blood_group}`}
                          className="rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-red-400"
                        >
                          <option value="donation">donation</option>
                          <option value="issued">issued</option>
                          <option value="expired">expired</option>
                          <option value="correction">correction</option>
                        </select>
                      </div>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        disabled={isBusy || customDelta === 0}
                        onClick={() => adjustStock(row.blood_group, customDelta, reason)}
                        className="rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-40"
                      >
                        {isBusy ? 'Saving...' : 'Update'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Incoming Reservations + 3. Audit Log */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900">
            <TicketCheck className="h-5 w-5 text-red-600" />
            Incoming Reservations ({reservations.length})
          </h3>

          {reservations.length === 0 ? (
            <p className="text-xs text-zinc-500">No reservations for this blood bank yet.</p>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {reservations.map((res) => (
                <div
                  key={res.id}
                  className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-zinc-900">
                      {res.units}u {res.blood_group} · {res.requests?.patient_name ?? 'Patient'}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        res.status === 'active'
                          ? 'bg-red-100 text-red-800'
                          : res.status === 'collected'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-zinc-200 text-zinc-700'
                      }`}
                    >
                      {res.status}
                    </span>
                  </div>
                  <div className="text-zinc-500">
                    {res.requests?.purpose ?? 'Blood request'} · Expires{' '}
                    {new Date(res.expires_at).toLocaleTimeString()}
                  </div>

                  {res.status === 'active' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyKey === res.id}
                        onClick={() => handleReservationAction(res.id, 'collected')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm Collected
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === res.id}
                        onClick={() => handleReservationAction(res.id, 'cancelled')}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel (Return Stock)
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-zinc-900">
            Stock Audit Log (Last {logs.length} Changes)
          </h3>

          <div className="max-h-[420px] overflow-y-auto divide-y divide-zinc-100 text-xs">
            {logs.map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-bold text-zinc-900">{log.blood_group}</span>{' '}
                  <span className="text-zinc-600">· {log.reason}</span>
                  <div className="text-[11px] text-zinc-400">
                    {new Date(log.created_at).toLocaleString()}
                  </div>
                </div>
                <span
                  className={`rounded-lg px-2 py-0.5 font-mono font-bold ${
                    log.delta > 0
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {log.delta > 0 ? `+${log.delta}` : log.delta}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
