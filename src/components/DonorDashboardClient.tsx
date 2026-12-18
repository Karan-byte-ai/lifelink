'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Droplets,
  MapPin,
  PlusCircle,
  Radio,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { useEffect } from 'react';
import type { DonorProfile } from '@/types/database';

interface SosAlertItem {
  id: string;
  request_id: string;
  radius_km: number;
  distance_km: number;
  status: 'notified' | 'accepted' | 'declined' | 'expired';
  eta_minutes: number | null;
  notified_at: string;
  requests: {
    id: string;
    hospital_name: string;
    blood_group: string;
    units: number;
    urgency: string;
    priority_score: number;
    status: string;
  } | null;
}

interface HistoryItem {
  id: string;
  bank_name: string;
  donated_at: string;
  units: number;
  notes: string | null;
}

interface EligibilityResult {
  eligible: boolean;
  daysRemaining: number;
  nextEligibleDate: string | null;
  reasons: string[];
}

interface Props {
  userName: string;
  initialDonor: DonorProfile;
  initialHistory: HistoryItem[];
  initialEligibility: EligibilityResult;
}

export function DonorDashboardClient({
  userName,
  initialDonor,
  initialHistory,
  initialEligibility,
}: Props) {
  const [donor, setDonor] = useState(initialDonor);
  const [history, setHistory] = useState(initialHistory);
  const [eligibility, setEligibility] = useState(initialEligibility);
  const [toggling, setToggling] = useState(false);

  const [showLogForm, setShowLogForm] = useState(false);
  const [bankName, setBankName] = useState('KEM Hospital Blood Bank');
  const [donatedAt, setDonatedAt] = useState(new Date().toISOString().split('T')[0]);
  const [units, setUnits] = useState(1);
  const [notes, setNotes] = useState('');
  const [savingLog, setSavingLog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sosAlerts, setSosAlerts] = useState<SosAlertItem[]>([]);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  async function loadSosAlerts() {
    const res = await fetch('/api/sos/donor-alerts');
    const json = await res.json();
    if (res.ok && Array.isArray(json.alerts)) {
      setSosAlerts(json.alerts);
    }
  }

  useEffect(() => {
    loadSosAlerts();
    const id = setInterval(loadSosAlerts, 10000);
    return () => clearInterval(id);
  }, []);

  async function respondToSos(matchId: string, decision: 'accepted' | 'declined') {
    setRespondingId(matchId);
    setError(null);
    try {
      const res = await fetch('/api/sos/donor-alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ match_id: matchId, decision }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not respond to SOS alert.');
        return;
      }
      await loadSosAlerts();
    } finally {
      setRespondingId(null);
    }
  }

  async function toggleAvailability() {
    setToggling(true);
    setError(null);
    try {
      const res = await fetch('/api/donors/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ available: !donor.available }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not update availability.');
        return;
      }
      setDonor(json.donor);
      setEligibility(json.eligibility);
    } finally {
      setToggling(false);
    }
  }

  async function handleLogDonation(e: React.FormEvent) {
    e.preventDefault();
    setSavingLog(true);
    setError(null);
    try {
      const res = await fetch('/api/donors/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          log_donation: {
            bank_name: bankName,
            donated_at: donatedAt,
            units: Number(units),
            notes: notes.trim() || undefined,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to log donation.');
        return;
      }
      setDonor(json.donor);
      setHistory(json.history);
      setEligibility(json.eligibility);
      setShowLogForm(false);
      setNotes('');
    } finally {
      setSavingLog(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700 ring-1 ring-red-200">
          {error}
        </div>
      )}

      {/* Active Emergency SOS Alerts for this Donor */}
      {sosAlerts.length > 0 && (
        <section className="rounded-3xl border-2 border-red-200 bg-red-50/60 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-red-900">
              <Radio className="h-4 w-4 text-red-600 animate-pulse" />
              Emergency SOS Alerts Near You ({sosAlerts.length})
            </h3>
            <span className="text-[11px] font-semibold text-red-700">
              Accepting shares your phone with the patient
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {sosAlerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-2xl border border-red-200 bg-white p-4 text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-red-600 px-2.5 py-0.5 font-bold text-white">
                    {alert.requests?.blood_group ?? donor.blood_group} ·{' '}
                    {alert.requests?.units ?? 1}u
                  </span>
                  <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-bold uppercase text-zinc-700">
                    {alert.status}
                  </span>
                </div>
                <div className="font-bold text-zinc-900">
                  {alert.requests?.hospital_name ?? 'Mumbai Emergency Hospital'}
                </div>
                <div className="text-zinc-500">
                  ~{alert.distance_km} km away ({alert.radius_km} km tier) · Urgency:{' '}
                  <strong className="uppercase">{alert.requests?.urgency ?? 'critical'}</strong>
                </div>

                {alert.status === 'notified' ? (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={respondingId === alert.id}
                      onClick={() => respondToSos(alert.id, 'accepted')}
                      className="flex-1 rounded-xl bg-emerald-700 px-3 py-2 font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      Accept &amp; Share Contact
                    </button>
                    <button
                      type="button"
                      disabled={respondingId === alert.id}
                      onClick={() => respondToSos(alert.id, 'declined')}
                      className="rounded-xl border border-zinc-200 px-3 py-2 font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                ) : alert.status === 'accepted' ? (
                  <div className="rounded-xl bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800">
                    Accepted · Estimated arrival: {alert.eta_minutes ?? 15} mins
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-medium text-zinc-500">Donor Profile</span>
              <h2 className="mt-1 text-xl font-bold text-zinc-900">{userName}</h2>
              <p className="mt-1 flex items-center gap-1 text-xs text-zinc-600">
                <MapPin className="h-3.5 w-3.5 text-red-500" />
                {donor.approx_area || 'Mumbai'}
              </p>
            </div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-600 text-lg font-extrabold text-white shadow-xs">
              {donor.blood_group}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs">
            <span className="text-zinc-600">
              Age {donor.age} · {donor.weight} kg ·{' '}
              <span className="capitalize">{donor.gender}</span>
            </span>
            <Link
              href="/donor/register"
              className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline"
            >
              <UserCog className="h-3.5 w-3.5" />
              Edit
            </Link>
          </div>
        </div>

        <div
          className={`rounded-3xl border p-5 shadow-sm ${
            eligibility.eligible
              ? 'border-emerald-200 bg-emerald-50/70'
              : 'border-amber-200 bg-amber-50/70'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            {eligibility.eligible ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span className="text-emerald-900">Eligible to Donate</span>
              </>
            ) : (
              <>
                <Clock className="h-5 w-5 text-amber-600" />
                <span className="text-amber-900">In Recovery Period</span>
              </>
            )}
          </div>

          <div className="mt-3 space-y-1 text-xs text-zinc-700">
            <div>
              Last Donation:{' '}
              <strong>{donor.last_donation_date ?? 'No prior donation recorded'}</strong>
            </div>
            <div>
              Next Eligible Date:{' '}
              <strong className="text-zinc-900">
                {eligibility.nextEligibleDate ?? 'Available immediately'}
              </strong>
              {eligibility.daysRemaining > 0 && (
                <span className="ml-1 font-semibold text-amber-800">
                  ({eligibility.daysRemaining} days remaining)
                </span>
              )}
            </div>
            <p className="pt-1 text-[11px] text-zinc-500">
              Rule: {donor.gender === 'female' ? '4 months (120 days)' : '3 months (90 days)'} gap
              between whole-blood donations.
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500">SOS Match Availability</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  donor.available
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-zinc-100 text-zinc-600'
                }`}
              >
                {donor.available ? 'Active' : 'Paused'}
              </span>
            </div>
            <p className="mt-2 text-xs text-zinc-600">
              When active and eligible, you can receive nearby Mumbai emergency alerts within 3
              km / 5 km / 10 km.
            </p>
          </div>

          <button
            type="button"
            disabled={toggling}
            onClick={toggleAvailability}
            className={`mt-4 w-full rounded-xl px-4 py-2 text-xs font-semibold transition ${
              donor.available
                ? 'border border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                : 'bg-red-600 text-white hover:bg-red-700'
            }`}
          >
            {toggling
              ? 'Updating...'
              : donor.available
                ? 'Pause Availability'
                : 'Resume Availability'}
          </button>
        </div>
      </div>

      {/* Donation History Section */}
      <section className="rounded-3xl border border-red-100 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900">
              <CalendarCheck2 className="h-5 w-5 text-red-600" />
              Donation History ({history.length})
            </h3>
            <p className="text-xs text-zinc-500">
              Recording a donation automatically recalculates your next-eligible date.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowLogForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            <PlusCircle className="h-4 w-4" />
            {showLogForm ? 'Close Form' : 'Record Past Donation'}
          </button>
        </div>

        {showLogForm && (
          <form
            onSubmit={handleLogDonation}
            className="grid gap-3 rounded-2xl border border-red-100 bg-red-50/40 p-4 sm:grid-cols-4"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-700">Blood Bank / Camp</label>
              <input
                type="text"
                required
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-red-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Donation Date</label>
              <input
                type="date"
                required
                max={new Date().toISOString().split('T')[0]}
                value={donatedAt}
                onChange={(e) => setDonatedAt(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-red-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Units</label>
              <input
                type="number"
                min={1}
                max={2}
                value={units}
                onChange={(e) => setUnits(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-red-400"
              />
            </div>
            <div className="sm:col-span-3">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note (e.g., Voluntary camp at Dadar)"
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-red-400"
              />
            </div>
            <button
              type="submit"
              disabled={savingLog}
              className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              {savingLog ? 'Saving...' : 'Save Donation'}
            </button>
          </form>
        )}

        {history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500">
            No donations recorded yet. When you donate at a Mumbai blood bank or camp, record it
            here to track your recovery timeline.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
                    <Droplets className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="font-semibold text-zinc-900">{item.bank_name}</div>
                    <div className="text-xs text-zinc-500">
                      {item.notes || 'Voluntary blood donation'}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-zinc-900">{item.donated_at}</div>
                  <div className="text-[11px] text-zinc-500">{item.units} unit(s)</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-600">
        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
        Privacy active: your exact mobile number and map coordinates are hidden from public search
        and shared only if you accept an SOS request.
      </div>
    </div>
  );
}
