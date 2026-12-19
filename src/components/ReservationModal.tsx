'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Clock, MapPin, Navigation, Phone, ShieldAlert, X } from 'lucide-react';
import type { BankWithStock, BloodGroup, Gender, UrgencyLevel } from '@/types/database';

export interface PatientIntakeContext {
  patient_name: string;
  for_whom: 'self' | 'other';
  age: number;
  gender: Gender;
  purpose: string;
  address: string;
  lat: number;
  lng: number;
  urgency: UrgencyLevel;
}

interface Props {
  bank: BankWithStock;
  reserveGroup: BloodGroup;
  requestedUnits: number;
  intake: PatientIntakeContext;
  onClose: () => void;
  onReserved: () => void;
}

interface ConfirmedReservation {
  id: string;
  blood_group: BloodGroup;
  units: number;
  expires_at: string;
  qr_token: string;
  status: string;
}

export function ReservationModal({
  bank,
  reserveGroup,
  requestedUnits,
  intake,
  onClose,
  onReserved,
}: Props) {
  const available = bank.stock[reserveGroup]?.units ?? 0;
  const maxAllowed = Math.max(1, Math.min(10, available));
  const [unitsInput, setUnitsInput] = useState(
    String(Math.min(Math.max(1, requestedUnits), maxAllowed))
  );
  const units = Math.max(1, Math.min(maxAllowed, Number(unitsInput) || 1));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmedReservation | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(30 * 60);

  useEffect(() => {
    if (!confirmed) return;
    const tick = () => {
      const ms = new Date(confirmed.expires_at).getTime() - Date.now();
      setSecondsLeft(Math.max(0, Math.floor(ms / 1000)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [confirmed]);

  async function handleConfirm() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bank_id: bank.id,
          reserve_blood_group: reserveGroup,
          units,
          patient_name: intake.patient_name,
          for_whom: intake.for_whom,
          age: intake.age,
          gender: intake.gender,
          purpose: intake.purpose,
          address: intake.address,
          lat: intake.lat,
          lng: intake.lng,
          urgency: intake.urgency,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not complete reservation.');
        return;
      }
      setConfirmed(json.reservation);
      onReserved();
    } finally {
      setSubmitting(false);
    }
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-lg rounded-3xl border border-red-100 bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reservation dialog"
          className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100"
        >
          <X className="h-5 w-5" />
        </button>

        {!confirmed ? (
          <div className="space-y-4">
            <div>
              <span className="inline-block rounded-full bg-red-100 px-3 py-0.5 text-xs font-bold text-red-800">
                30-Minute Atomic Hold
              </span>
              <h2 className="mt-2 text-xl font-extrabold text-zinc-900">
                Reserve {reserveGroup} Blood Units
              </h2>
              <p className="text-xs text-zinc-600">
                {bank.name} · {bank.hospital}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
              <span>
                <strong>Blood is not sold in India.</strong> Reserving places a temporary 30-minute
                hold so units are not issued to someone else while you travel. Only standard blood
                bank processing fees apply at collection.
              </span>
            </div>

            <div className="grid gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs sm:grid-cols-2">
              <div>
                <span className="text-zinc-500">Patient:</span>{' '}
                <strong className="text-zinc-900">{intake.patient_name}</strong>
              </div>
              <div>
                <span className="text-zinc-500">Purpose:</span>{' '}
                <strong className="text-zinc-900">{intake.purpose}</strong>
              </div>
              <div>
                <span className="text-zinc-500">Blood Group:</span>{' '}
                <strong className="text-red-700">{reserveGroup}</strong>
              </div>
              <div>
                <span className="text-zinc-500">Available (Demo data):</span>{' '}
                <strong className="text-emerald-700">{available} units</strong>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Units to Reserve (1 to {Math.min(10, available)})
              </label>
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setUnitsInput(String(Math.max(1, (Number(unitsInput) || 1) - 1)))}
                  aria-label="Decrease reserve units"
                  className="md:hidden flex h-9 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-base font-bold text-zinc-700 active:bg-zinc-200"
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
                    setUnitsInput(String(!n || n < 1 ? 1 : Math.min(maxAllowed, n)));
                  }}
                  className="w-24 md:w-32 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center md:text-left text-sm font-bold outline-none focus:border-red-400 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setUnitsInput(String(Math.min(maxAllowed, (Number(unitsInput) || 1) + 1)))}
                  aria-label="Increase reserve units"
                  className="md:hidden flex h-9 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-base font-bold text-zinc-700 active:bg-zinc-200"
                >
                  +
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700 ring-1 ring-red-200">
                {error}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || available < 1}
                onClick={handleConfirm}
                className="rounded-xl bg-red-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
              >
                {submitting ? 'Locking & Reserving...' : `Confirm ${units} Unit(s) Hold`}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-zinc-900">Reservation Confirmed!</h2>
              <p className="mt-1 text-xs text-zinc-600">
                Present this QR code at <strong>{bank.name}</strong> before the hold expires.
              </p>
            </div>

            <div className="mx-auto inline-flex flex-col items-center rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
              <QRCodeSVG
                value={`LIFELINK|RES:${confirmed.id}|TOKEN:${confirmed.qr_token}|GROUP:${confirmed.blood_group}|UNITS:${confirmed.units}`}
                size={156}
              />
              <span className="mt-2 font-mono text-[10px] text-zinc-500">
                REF: {confirmed.id.slice(0, 8).toUpperCase()} · {confirmed.qr_token.slice(0, 8)}
              </span>
            </div>

            <div className="flex items-center justify-center gap-2 rounded-2xl bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700 ring-1 ring-red-200">
              <Clock className="h-4 w-4" />
              Hold Expires In: <span className="font-mono text-base">{mins}:{secs}</span>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-left text-xs space-y-1.5">
              <div className="font-bold text-zinc-900">
                {confirmed.units} unit(s) of {confirmed.blood_group} · {bank.name}
              </div>
              <div className="flex items-start gap-1.5 text-zinc-600">
                <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-red-500" />
                <span>{bank.address}</span>
              </div>
              {bank.phone && (
                <div className="flex items-center gap-1.5 text-zinc-600">
                  <Phone className="h-3.5 w-3.5 text-zinc-400" />
                  <span>{bank.phone}</span>
                </div>
              )}
              <p className="pt-1 text-[11px] text-amber-800">
                Blood is not sold; only standard processing fees apply. Uncollected holds
                auto-release back to stock after 30 minutes.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <Link
                href={`/delivery/new/${confirmed.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700"
              >
                Deliver to me / my family
              </Link>
              <Link
                href={`/delivery/new/${confirmed.id}?mode=emergency`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700"
              >
                Emergency Delivery
              </Link>
              <a
                href={`https://www.google.com/maps/dir/?api=1&origin=${intake.lat},${intake.lng}&destination=${bank.lat},${bank.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
              >
                <Navigation className="h-3.5 w-3.5 text-red-600" />
                Directions
              </a>
              <Link
                href="/reservations"
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                View My Holds
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
