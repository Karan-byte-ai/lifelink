'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PhoneCall, ShieldAlert, Zap } from 'lucide-react';
import { ALL_BLOOD_GROUPS } from '@/lib/blood';
import { MumbaiLocationPicker } from '@/components/MumbaiLocationPicker';
import { MUMBAI_CENTER } from '@/lib/map-markers';
import type { BloodGroup, UrgencyLevel } from '@/types/database';

export function SosFormClient() {
  const router = useRouter();
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [unitsInput, setUnitsInput] = useState('1');
  const units = Math.max(1, Math.min(10, Number(unitsInput) || 1));
  const [hospitalName, setHospitalName] = useState('KEM Hospital, Parel, Mumbai');
  const [lat, setLat] = useState(19.0022);
  const [lng, setLng] = useState(72.8415);
  const [phone, setPhone] = useState('9820011101');
  const [otp, setOtp] = useState('123456');
  const [otpSent, setOtpSent] = useState(false);
  const [urgency, setUrgency] = useState<UrgencyLevel>('critical');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/sos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blood_group: bloodGroup,
          units,
          hospital_name: hospitalName,
          lat,
          lng,
          phone,
          otp,
          urgency,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to launch Emergency SOS.');
        return;
      }
      router.push(`/sos/${json.request_id}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto max-w-2xl rounded-3xl border-2 border-red-200 bg-white p-6 shadow-md space-y-5"
    >
      <div className="flex items-start justify-between gap-3 rounded-2xl bg-red-50 p-4 text-xs text-red-900">
        <div className="flex items-start gap-2">
          <ShieldAlert className="h-5 w-5 shrink-0 text-red-600" />
          <div>
            <strong>Emergency Parallel Orchestrator:</strong> Instantly searches Mumbai blood banks
            with stock AND alerts compatible, eligible donors within <strong>3 km</strong> (widening
            to <strong>5 km</strong> and <strong>10 km</strong> automatically).
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-zinc-700">Blood Group</label>
          <select
            value={bloodGroup}
            onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
            className="mt-1 w-full rounded-xl border border-red-200 bg-red-50/50 px-3 py-2.5 text-sm font-extrabold text-red-700 outline-none focus:border-red-500"
          >
            {ALL_BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-700">Units Needed</label>
          <div className="mt-1 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUnitsInput(String(Math.max(1, (Number(unitsInput) || 1) - 1)))}
              aria-label="Decrease SOS units"
              className="md:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-base font-bold text-zinc-700 active:bg-zinc-200"
            >
              −
            </button>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={unitsInput}
              onChange={(e) => setUnitsInput(e.target.value.replace(/\D/g, '').slice(0, 2))}
              onBlur={() => {
                const n = Number(unitsInput);
                setUnitsInput(String(!n || n < 1 ? 1 : Math.min(10, n)));
              }}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-center md:text-left text-sm font-bold outline-none focus:border-red-400 focus:bg-white"
            />
            <button
              type="button"
              onClick={() => setUnitsInput(String(Math.min(10, (Number(unitsInput) || 1) + 1)))}
              aria-label="Increase SOS units"
              className="md:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-base font-bold text-zinc-700 active:bg-zinc-200"
            >
              +
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-700">Urgency Level</label>
          <select
            value={urgency}
            onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
            className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm font-bold outline-none focus:border-red-400 focus:bg-white"
          >
            <option value="critical">Critical (Immediate)</option>
            <option value="urgent">Urgent</option>
            <option value="planned">Planned</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-zinc-700">
          Hospital / Emergency Location in Mumbai
        </label>
        <input
          type="text"
          required
          value={hospitalName}
          onChange={(e) => setHospitalName(e.target.value)}
          placeholder="e.g., KEM Hospital, Parel"
          className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-red-400 focus:bg-white"
        />
      </div>

      <MumbaiLocationPicker
        lat={lat}
        lng={lng}
        area={hospitalName || MUMBAI_CENTER.label}
        onChange={(next) => {
          setLat(next.lat);
          setLng(next.lng);
          setHospitalName(next.area);
        }}
        label="Hospital / Patient Pin (for 3 km → 5 km → 10 km donor matching)"
      />

      <div className="grid gap-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-zinc-700">
            Requester Mobile Number
          </label>
          <div className="mt-1 flex gap-2">
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9820011101"
              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400"
            />
            <button
              type="button"
              onClick={() => setOtpSent(true)}
              className="shrink-0 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
            >
              {otpSent ? 'Sent' : 'Send OTP'}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-700">
            Phone OTP (Demo Mode: 123456)
          </label>
          <input
            type="text"
            required
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-sm font-bold tracking-widest outline-none focus:border-red-400"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 ring-1 ring-red-200">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-red-700 disabled:opacity-60"
      >
        <Zap className="h-4 w-4" />
        {submitting ? 'Triggering Emergency SOS...' : 'Trigger Emergency SOS Broadcast'}
      </button>

      <p className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
        <PhoneCall className="h-3.5 w-3.5 text-red-600" />
        Mock SMS &amp; voice-call fallback alerts are logged automatically for matched donors.
      </p>
    </form>
  );
}
