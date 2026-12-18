'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bike,
  ExternalLink,
  FileUp,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { MumbaiLocationPicker } from '@/components/MumbaiLocationPicker';
import { MUMBAI_CENTER } from '@/lib/map-markers';
import type {
  DeliveryProviderId,
  DeliveryProviderQuote,
} from '@/lib/delivery/providers/types';

interface Props {
  reservation: {
    id: string;
    blood_group: string;
    units: number;
    bank_id: string;
    bank_name: string;
    bank_address: string;
    bank_lat: number;
    bank_lng: number;
    patient_name: string;
    default_address: string;
  };
  initialMode: 'standard' | 'emergency';
}

export function DeliveryRequestClient({ reservation, initialMode }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<'standard' | 'emergency'>(initialMode);
  const [dropLat, setDropLat] = useState(MUMBAI_CENTER.lat);
  const [dropLng, setDropLng] = useState(MUMBAI_CENTER.lng);
  const [dropArea, setDropArea] = useState(
    reservation.default_address || MUMBAI_CENTER.label
  );
  const [dropAddress, setDropAddress] = useState(
    reservation.default_address || MUMBAI_CENTER.label
  );
  const [landmark, setLandmark] = useState('');
  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null);

  const [quotes, setQuotes] = useState<DeliveryProviderQuote[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<DeliveryProviderId>('uber');
  const [loadingQuotes, setLoadingQuotes] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadQuotes() {
      setLoadingQuotes(true);
      try {
        const params = new URLSearchParams({
          bank_id: reservation.bank_id,
          drop_lat: String(dropLat),
          drop_lng: String(dropLng),
          drop_area: dropArea,
          drop_address: dropAddress,
          mode,
        });
        const res = await fetch(`/api/deliveries/quotes?${params.toString()}`);
        const json = await res.json();
        if (active && res.ok && Array.isArray(json.quotes)) {
          setQuotes(json.quotes);
        }
      } finally {
        if (active) setLoadingQuotes(false);
      }
    }
    loadQuotes();
    return () => {
      active = false;
    };
  }, [reservation.bank_id, dropLat, dropLng, dropArea, dropAddress, mode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!prescriptionFile) {
      setError('Please upload a doctor prescription or hospital requisition form.');
      return;
    }

    setSubmitting(true);
    try {
      const fullDrop =
        mode === 'standard' && landmark.trim()
          ? `${dropAddress.trim()} (Landmark: ${landmark.trim()})`
          : dropAddress.trim();

      const fd = new FormData();
      fd.set('reservation_id', reservation.id);
      fd.set('provider', selectedProvider);
      fd.set('mode', mode);
      fd.set('drop_address', fullDrop);
      fd.set('drop_area', dropArea);
      fd.set('drop_lat', String(dropLat));
      fd.set('drop_lng', String(dropLng));
      fd.set('prescription', prescriptionFile);

      const res = await fetch('/api/deliveries', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not submit blood delivery request.');
        return;
      }

      if (json.delivery_otp) {
        try {
          sessionStorage.setItem(`lifelink_otp_${json.delivery_id}`, json.delivery_otp);
        } catch {
          // ignore storage restrictions
        }
      }

      router.push(`/delivery/${json.delivery_id}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Bank Arrangement & Mode Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>Delivery is arranged by the bank; transport conditions are set by the bank.</strong>{' '}
            Blood is not sold — only courier &amp; processing charges apply.
          </span>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl bg-white p-1 ring-1 ring-amber-200">
          <button
            type="button"
            onClick={() => setMode('standard')}
            className={`rounded-lg px-3 py-1 font-semibold ${
              mode === 'standard' ? 'bg-red-600 text-white' : 'text-zinc-700'
            }`}
          >
            Standard Delivery
          </button>
          <button
            type="button"
            onClick={() => setMode('emergency')}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-semibold ${
              mode === 'emergency' ? 'bg-amber-600 text-white' : 'text-zinc-700'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            Emergency
          </button>
        </div>
      </div>

      {/* Locked Pickup + Drop Location */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-3xl border border-red-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900">1. Pickup (Locked to Blood Bank)</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
              <Lock className="h-3 w-3" /> Locked
            </span>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs space-y-1">
            <div className="font-bold text-zinc-900">{reservation.bank_name}</div>
            <div className="text-zinc-600">{reservation.bank_address}</div>
            <div className="pt-1 font-semibold text-red-700">
              Reserved Hold: {reservation.units} unit(s) · {reservation.blood_group} · Patient:{' '}
              {reservation.patient_name}
            </div>
          </div>

          <h2 className="pt-2 text-sm font-bold text-zinc-900">2. Drop Location (Mumbai)</h2>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Full Drop Address (revealed to rider only after acceptance)
              </label>
              <input
                type="text"
                required
                value={dropAddress}
                onChange={(e) => setDropAddress(e.target.value)}
                placeholder="Ward / Flat, Hospital or Residence Address, Mumbai"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>

            {mode === 'standard' && (
              <div>
                <label className="block text-xs font-semibold text-zinc-700">
                  Landmark / Ward Floor (Optional)
                </label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g., ICU Wing 3rd Floor, Gate 2"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
                />
              </div>
            )}

            <MumbaiLocationPicker
              lat={dropLat}
              lng={dropLng}
              area={dropArea}
              onChange={(next) => {
                setDropLat(next.lat);
                setDropLng(next.lng);
                setDropArea(next.area);
                if (!dropAddress || dropAddress === MUMBAI_CENTER.label) {
                  setDropAddress(next.area);
                }
              }}
              label="Drop Pin (GPS or Mumbai Locality)"
            />
          </div>
        </div>

        {/* Prescription Upload + Provider Selection */}
        <div className="space-y-4 rounded-3xl border border-red-100 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-zinc-900">
            3. Doctor Prescription / Requisition (Private)
          </h2>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-red-200 bg-red-50/40 p-5 text-center hover:bg-red-50">
            <FileUp className="h-6 w-6 text-red-600" />
            <span className="mt-2 text-xs font-bold text-zinc-900">
              {prescriptionFile
                ? `Selected: ${prescriptionFile.name}`
                : 'Upload Prescription / Hospital Requisition (PDF, JPG, PNG)'}
            </span>
            <span className="mt-1 text-[11px] text-zinc-500">
              Stored in a private bucket; only bank staff can view &amp; approve before dispatch.
            </span>
            <input
              type="file"
              accept="image/*,.pdf"
              required
              onChange={(e) => setPrescriptionFile(e.target.files?.[0] ?? null)}
              className="sr-only"
            />
          </label>

          <div className="flex items-center justify-between pt-2">
            <h2 className="text-sm font-bold text-zinc-900">4. Choose Delivery Partner</h2>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-600">
              Simulated partner integration
            </span>
          </div>

          {loadingQuotes ? (
            <div className="rounded-2xl border border-zinc-200 p-4 text-xs text-zinc-500">
              Fetching Uber, Ola &amp; Rapido quotes and nearby Mumbai riders...
            </div>
          ) : (
            <div className="space-y-3">
              {quotes.map((q) => {
                const isSelected = selectedProvider === q.provider;
                return (
                  <div
                    key={q.provider}
                    onClick={() => setSelectedProvider(q.provider)}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      isSelected
                        ? 'border-red-500 bg-red-50/40 ring-2 ring-red-100'
                        : 'border-zinc-200 bg-white hover:border-red-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-zinc-900">
                            {q.displayName}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                            <Sparkles className="h-3 w-3" />
                            {q.badge}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-600">
                          {q.vehicleLabel} · ETA <strong>{q.etaMinutes} min</strong> ·{' '}
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <Bike className="h-3.5 w-3.5" />
                            {q.nearbyRiders.length} nearby riders
                          </span>
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="text-base font-extrabold text-zinc-900">
                          ₹{q.totalFareInr}
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          Base ₹{q.baseFareInr} + ₹{q.medicalBonusInr} medical bonus
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2 text-[11px]">
                      <span className="text-zinc-500">
                        {q.simulationNotice} · Assigned to 1 rider at a time
                      </span>
                      <a
                        href={q.deepLinkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline"
                      >
                        Open in app
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 ring-1 ring-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
          >
            {submitting
              ? 'Uploading Prescription & Creating Request...'
              : 'Submit Delivery Request (Pending Bank Approval)'}
          </button>

          <p className="flex items-center gap-1.5 text-[11px] text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            Riders never see blood group or unit counts — only &quot;Medical package&quot;.
          </p>
        </div>
      </div>
    </form>
  );
}
