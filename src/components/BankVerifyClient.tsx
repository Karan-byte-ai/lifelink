'use client';

import { useState } from 'react';
import { CheckCircle2, PackageCheck, QrCode, ShieldAlert } from 'lucide-react';

interface VerifiedPayload {
  status: string;
  delivery_id: string;
  provider: string;
  mode: string;
  max_transit_minutes: number;
  reservation: {
    blood_group: string;
    units: number;
    requests: { patient_name: string; purpose: string | null } | null;
  } | null;
  rider: { name: string; vehicle_type: string } | null;
}

export function BankVerifyClient({ initialDeliveryId = '' }: { initialDeliveryId?: string }) {
  const [deliveryId, setDeliveryId] = useState(initialDeliveryId);
  const [pickupCode, setPickupCode] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verified, setVerified] = useState<VerifiedPayload | null>(null);
  const [handedOver, setHandedOver] = useState(false);

  function parseQrInput(raw: string) {
    setQrInput(raw);
    const delMatch = raw.match(/DEL:([0-9a-f-]{36})/i);
    const codeMatch = raw.match(/CODE:(\d{6})/);
    if (delMatch) setDeliveryId(delMatch[1]);
    if (codeMatch) setPickupCode(codeMatch[1]);
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setHandedOver(false);
    setVerified(null);
    setLoading(true);
    try {
      const res = await fetch('/api/bank/verify-pickup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          delivery_id: deliveryId.trim(),
          pickup_code: pickupCode.trim(),
          action: 'lookup',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Verification failed.');
        return;
      }
      setVerified(json);
    } finally {
      setLoading(false);
    }
  }

  async function handleHandover() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/bank/verify-pickup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          delivery_id: deliveryId.trim(),
          pickup_code: pickupCode.trim(),
          action: 'handover',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Handover failed.');
        return;
      }
      setHandedOver(true);
      setVerified((prev) => (prev ? { ...prev, status: 'in_transit' } : prev));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <form
        onSubmit={handleLookup}
        className="rounded-3xl border border-red-100 bg-white p-6 shadow-sm space-y-4"
      >
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
            <QrCode className="h-4 w-4 text-red-600" />
            Paste Scanned Rider QR Payload (Optional — auto-fills ID &amp; Code)
          </label>
          <input
            type="text"
            value={qrInput}
            onChange={(e) => parseQrInput(e.target.value)}
            placeholder="LIFELINK_PICKUP|DEL:...|CODE:123456"
            className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 font-mono text-xs outline-none focus:border-red-400 focus:bg-white"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-zinc-700">Delivery ID</label>
            <input
              type="text"
              required
              value={deliveryId}
              onChange={(e) => setDeliveryId(e.target.value)}
              placeholder="UUID from rider screen"
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 font-mono text-xs outline-none focus:border-red-400 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700">
              6-Digit Rider Pickup Code
            </label>
            <input
              type="text"
              required
              maxLength={6}
              pattern="\d{6}"
              value={pickupCode}
              onChange={(e) => setPickupCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6 digits"
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 font-mono text-base font-bold tracking-widest outline-none focus:border-red-400 focus:bg-white"
            />
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 ring-1 ring-red-200">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-zinc-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-60"
        >
          {loading ? 'Verifying Code...' : 'Verify Pickup Code'}
        </button>
      </form>

      {verified && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
              <PackageCheck className="h-5 w-5 text-emerald-700" />
              Pickup Code Verified
            </div>
            <span className="rounded-full bg-white px-3 py-0.5 text-xs font-bold uppercase text-emerald-800 ring-1 ring-emerald-200">
              {verified.status.replaceAll('_', ' ')}
            </span>
          </div>

          <div className="grid gap-3 rounded-2xl border border-emerald-200 bg-white p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-zinc-500">Exact Units to Hand Over:</span>
              <div className="mt-0.5 text-xl font-extrabold text-red-700">
                {verified.reservation?.units ?? 1} unit(s) ·{' '}
                {verified.reservation?.blood_group}
              </div>
            </div>
            <div>
              <span className="text-zinc-500">Patient &amp; Purpose:</span>
              <div className="mt-0.5 font-bold text-zinc-900">
                {verified.reservation?.requests?.patient_name ?? 'Patient'}
              </div>
              <div className="text-zinc-600">
                {verified.reservation?.requests?.purpose ?? 'Blood transfusion'}
              </div>
            </div>
            <div>
              <span className="text-zinc-500">Assigned Rider:</span>{' '}
              <strong>
                {verified.rider?.name ?? 'Partner Rider'} ({verified.provider.toUpperCase()})
              </strong>
            </div>
            <div>
              <span className="text-zinc-500">Cold-Chain Max Transit:</span>{' '}
              <strong>{verified.max_transit_minutes} minutes</strong>
            </div>
          </div>

          {!handedOver && verified.status === 'training_completed' ? (
            <button
              type="button"
              disabled={loading}
              onClick={handleHandover}
              className="w-full rounded-2xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
            >
              {loading ? 'Recording Handover...' : 'Handed Over Sealed Cold Box'}
            </button>
          ) : (
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-white p-3 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Cold box handed over — transit countdown started!
            </div>
          )}
        </div>
      )}
    </div>
  );
}
