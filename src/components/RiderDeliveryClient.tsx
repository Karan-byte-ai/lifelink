'use client';

import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Bike,
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Navigation,
  Package,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { SafeHandlingTraining } from '@/components/SafeHandlingTraining';
import {
  RIDER_GUIDE_STORAGE_KEY,
  RiderGuideModal,
} from '@/components/RiderGuideModal';

interface RiderDeliveryView {
  id: string;
  package_label: string;
  provider: string;
  mode: string;
  status: string;
  pickup_bank: {
    name: string;
    address: string;
    phone: string | null;
    lat?: number;
    lng?: number;
  } | null;
  drop_area: string;
  drop_address: string | null;
  drop_lat?: number | null;
  drop_lng?: number | null;
  base_fare: number;
  fare: number;
  rider_bonus: number;
  rider_payout: number;
  rider: {
    id: string;
    name: string;
    vehicle_type: string;
    provider: string;
    phone?: string | null;
    vehicle_model?: string | null;
    vehicle_number?: string | null;
    lat?: number;
    lng?: number;
  } | null;
  max_transit_minutes: number;
  checklist_completed: boolean;
  picked_up_at: string | null;
  delivered_at: string | null;
  rider_name?: string | null;
  rider_phone?: string | null;
  rider_vehicle_model?: string | null;
  rider_vehicle_number?: string | null;
}

export function RiderDeliveryClient({
  deliveryId,
  initialData,
}: {
  deliveryId: string;
  initialData: RiderDeliveryView;
}) {
  const [delivery, setDelivery] = useState(initialData);
  const [pickupCode, setPickupCode] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [dropOtp, setDropOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transitSecondsLeft, setTransitSecondsLeft] = useState<number | null>(null);
  const [guideCompleted, setGuideCompleted] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>('Idle');
  const [simStep, setSimStep] = useState(0);
  const [simulating, setSimulating] = useState(false);

  const [riderName, setRiderName] = useState(
    initialData.rider_name || initialData.rider?.name || 'Sameer K.'
  );
  const [riderPhone, setRiderPhone] = useState(
    initialData.rider_phone || initialData.rider?.phone || '+91-9820055100'
  );
  const [riderVehicleModel, setRiderVehicleModel] = useState(
    initialData.rider_vehicle_model ||
      initialData.rider?.vehicle_model ||
      initialData.rider?.vehicle_type ||
      'Honda Activa 6G'
  );
  const [riderVehicleNumber, setRiderVehicleNumber] = useState(
    initialData.rider_vehicle_number ||
      initialData.rider?.vehicle_number ||
      'MH-03-LL-4821'
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem('lifelink_rider_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!initialData.rider_name && parsed.name) setRiderName(parsed.name);
        if (!initialData.rider_phone && parsed.phone) setRiderPhone(parsed.phone);
        if (!initialData.rider_vehicle_model && parsed.vehicleModel) {
          setRiderVehicleModel(parsed.vehicleModel);
        }
        if (!initialData.rider_vehicle_number && parsed.vehicleNumber) {
          setRiderVehicleNumber(parsed.vehicleNumber);
        }
      }
    } catch {
      // ignore
    }
  }, [initialData.rider_name, initialData.rider_phone, initialData.rider_vehicle_model, initialData.rider_vehicle_number]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'lifelink_rider_profile',
        JSON.stringify({
          name: riderName,
          phone: riderPhone,
          vehicleModel: riderVehicleModel,
          vehicleNumber: riderVehicleNumber,
        })
      );
    } catch {
      // ignore
    }
  }, [riderName, riderPhone, riderVehicleModel, riderVehicleNumber]);

  useEffect(() => {
    try {
      const done = localStorage.getItem(RIDER_GUIDE_STORAGE_KEY) === 'true';
      setGuideCompleted(done);
      if (!done) {
        setGuideOpen(true);
      }
    } catch {
      setGuideCompleted(false);
      setGuideOpen(true);
    }
  }, []);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/deliveries/${deliveryId}?view=rider`);
    const json = await res.json();
    if (res.ok && json.delivery) {
      setDelivery(json.delivery);
    }
  }, [deliveryId]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`lifelink_pickup_${deliveryId}`);
      if (saved) {
        setPickupCode(saved);
        setQrPayload(`LIFELINK_PICKUP|DEL:${deliveryId}|CODE:${saved}`);
      }
    } catch {
      // ignore
    }
  }, [deliveryId]);

  useEffect(() => {
    if (!delivery.picked_up_at || delivery.status === 'delivered') {
      setTransitSecondsLeft(null);
      return;
    }
    const deadlineMs =
      new Date(delivery.picked_up_at).getTime() + delivery.max_transit_minutes * 60 * 1000;
    const tick = () => {
      setTransitSecondsLeft(Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [delivery.picked_up_at, delivery.max_transit_minutes, delivery.status]);

  async function postAction(payload: Record<string, unknown>) {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/deliveries/${deliveryId}/rider-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Action failed.');
        return null;
      }
      if (json.pickup_code) {
        setPickupCode(json.pickup_code);
        setQrPayload(json.qr_payload);
        try {
          sessionStorage.setItem(`lifelink_pickup_${deliveryId}`, json.pickup_code);
        } catch {
          // ignore
        }
      }
      await refresh();
      return json;
    } finally {
      setBusy(false);
    }
  }

  const pushLocation = useCallback(
    async (lat: number, lng: number) => {
      try {
        const res = await fetch(`/api/deliveries/${deliveryId}/location`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat, lng }),
        });
        const json = await res.json();
        if (res.ok) {
          setGpsStatus(
            `Live GPS sent (${json.remaining_km?.toFixed?.(1) ?? '?'} km · ETA ~${json.eta_minutes ?? '?'} min)`
          );
        }
      } catch {
        setGpsStatus('GPS sync paused (network)');
      }
    },
    [deliveryId]
  );

  const isActiveTrackingStage = [
    'rider_assigned',
    'rider_accepted',
    'training_completed',
    'picked_up',
    'in_transit',
  ].includes(delivery.status);

  // Real browser GPS watchPosition across all active stages (en route to bank -> at bank -> in transit)
  useEffect(() => {
    if (!isActiveTrackingStage) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Geolocation unavailable — use Simulate Movement');
      return;
    }

    setGpsStatus('Starting live GPS...');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        pushLocation(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setGpsStatus('Indoor GPS weak/denied — use Simulate Movement');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [isActiveTrackingStage, pushLocation]);

  async function handleSimulateMovement() {
    setSimulating(true);
    try {
      const bankLat = delivery.pickup_bank?.lat ?? 19.0022;
      const bankLng = delivery.pickup_bank?.lng ?? 72.8415;
      const dropLat = delivery.drop_lat ?? 19.076;
      const dropLng = delivery.drop_lng ?? 72.8777;

      const isBeforePickup = [
        'rider_assigned',
        'rider_accepted',
        'training_completed',
      ].includes(delivery.status);

      const startLat = isBeforePickup ? bankLat - 0.025 : bankLat;
      const startLng = isBeforePickup ? bankLng - 0.02 : bankLng;
      const targetLat = isBeforePickup ? bankLat : dropLat;
      const targetLng = isBeforePickup ? bankLng : dropLng;

      const nextStep = Math.min(5, simStep + 1);
      const frac = nextStep / 5;
      const lat = startLat + (targetLat - startLat) * frac;
      const lng = startLng + (targetLng - startLng) * frac;
      setSimStep(nextStep >= 5 ? 0 : nextStep);
      await pushLocation(lat, lng);
    } finally {
      setSimulating(false);
    }
  }

  const canAccept = ['reserved', 'pending_bank_approval', 'approved', 'rider_assigned'].includes(
    delivery.status
  );
  const needsTraining = delivery.status === 'rider_accepted' && !delivery.checklist_completed;
  const readyForPickup =
    delivery.status === 'training_completed' ||
    (delivery.checklist_completed && delivery.status === 'rider_accepted');
  const inTransit = ['picked_up', 'in_transit'].includes(delivery.status);

  const tMins =
    transitSecondsLeft !== null ? String(Math.floor(transitSecondsLeft / 60)).padStart(2, '0') : '00';
  const tSecs =
    transitSecondsLeft !== null ? String(transitSecondsLeft % 60).padStart(2, '0') : '00';

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700 ring-1 ring-red-200">
          {error}
        </div>
      )}

      {/* Package & Payout Card (Privacy-Safe: No blood group or units) */}
      <div className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
                <Package className="h-3.5 w-3.5" />
                {delivery.package_label}
              </span>
              <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold uppercase text-zinc-700">
                {delivery.provider} · {delivery.status.replaceAll('_', ' ')}
              </span>
              {delivery.mode === 'emergency' && (
                <span className="rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-extrabold uppercase text-white">
                  EMERGENCY
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-extrabold text-zinc-900">
              {delivery.rider ? `Rider: ${delivery.rider.name}` : 'Special Medical Dispatch'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100"
            >
              <BookOpen className="h-3.5 w-3.5" />
              View Guide
            </button>
            <div className="rounded-2xl bg-emerald-50 px-4 py-2.5 text-right ring-1 ring-emerald-200">
              <div className="text-[11px] font-semibold text-emerald-800">Rider Payout</div>
              <div className="text-xl font-extrabold text-emerald-700">
                ₹{delivery.rider_payout}
              </div>
              <div className="text-[10px] text-emerald-700">
                Regular ₹{delivery.base_fare} + ₹{delivery.rider_bonus} medical bonus
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-xs sm:grid-cols-2">
          <div>
            <span className="font-semibold text-zinc-500">Pickup Blood Bank:</span>
            <div className="mt-0.5 font-bold text-zinc-900">{delivery.pickup_bank?.name}</div>
            <div className="text-zinc-600">{delivery.pickup_bank?.address}</div>
          </div>
          <div>
            <span className="font-semibold text-zinc-500">Drop Location:</span>
            <div className="mt-0.5 font-bold text-zinc-900">{delivery.drop_area}</div>
            {delivery.drop_address ? (
              <div className="mt-0.5 flex items-start gap-1 text-zinc-700">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{delivery.drop_address}</span>
              </div>
            ) : (
              <div className="mt-1 inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
                <Lock className="h-3 w-3" /> Full drop address hidden until you Accept
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Blood group and unit count are strictly hidden from riders for patient privacy.
          </span>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1 font-semibold text-zinc-700 hover:underline"
          >
            <RefreshCw className="h-3 w-3" /> Refresh Status
          </button>
        </div>

        {delivery.status === 'pending_bank_approval' && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900">
            Waiting for blood bank staff to approve on <strong>/bank/deliveries</strong> — or
            click <strong>Accept Job</strong> below for live stage demo dispatch.
          </div>
        )}

        {canAccept && (
          <div className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
            <div className="text-xs font-bold text-zinc-900">
              Your Rider Details (shown live to hospital &amp; patient)
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600">
                  Rider Name
                </label>
                <input
                  type="text"
                  value={riderName}
                  onChange={(e) => setRiderName(e.target.value)}
                  placeholder="e.g., Sameer K."
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-red-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  value={riderPhone}
                  onChange={(e) => setRiderPhone(e.target.value)}
                  placeholder="+91-9820055100"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-red-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600">
                  Vehicle Model
                </label>
                <input
                  type="text"
                  value={riderVehicleModel}
                  onChange={(e) => setRiderVehicleModel(e.target.value)}
                  placeholder="e.g., Honda Activa 6G"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-red-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600">
                  Plate Number
                </label>
                <input
                  type="text"
                  value={riderVehicleNumber}
                  onChange={(e) => setRiderVehicleNumber(e.target.value.toUpperCase())}
                  placeholder="e.g., MH-03-LL-4821"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs font-bold outline-none focus:border-red-400"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={busy || !riderName.trim() || !riderPhone.trim()}
              onClick={() =>
                postAction({
                  action: 'accept',
                  rider_name: riderName.trim(),
                  rider_phone: riderPhone.trim(),
                  rider_vehicle_model: riderVehicleModel.trim(),
                  rider_vehicle_number: riderVehicleNumber.trim(),
                })
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
            >
              <Bike className="h-4 w-4" />
              {busy ? 'Accepting...' : 'Accept Job'}
            </button>
          </div>
        )}

        {isActiveTrackingStage && !inTransit && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-blue-900">
              <Navigation className="h-4 w-4 text-blue-600" />
              {gpsStatus}
            </span>
            <button
              type="button"
              disabled={simulating}
              onClick={handleSimulateMovement}
              className="rounded-xl bg-blue-600 px-3.5 py-1.5 font-bold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {simulating ? 'Updating...' : 'Simulate Movement to Bank'}
            </button>
          </div>
        )}

        {readyForPickup && (
          <button
            type="button"
            disabled={busy}
            onClick={() => postAction({ action: 'confirm_pickup' })}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60"
          >
            <Package className="h-4 w-4" />
            {busy ? 'Confirming Pickup...' : 'Confirm Pickup (Cold Box Sealed)'}
          </button>
        )}

        {delivery.status === 'picked_up' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => postAction({ action: 'start_transit' })}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
          >
            <Navigation className="h-4 w-4" />
            {busy ? 'Starting Transit...' : 'Start Transit (Enable Live GPS)'}
          </button>
        )}
      </div>

      {/* Step 2: Mandatory Unskippable Safe-Handling Video + 5-Point Checklist */}
      {needsTraining && (
        <SafeHandlingTraining
          submitting={busy}
          onComplete={(checklist) => postAction({ action: 'complete_training', checklist })}
        />
      )}

      {/* Step 3: 6-Digit Pickup Code + QR Code */}
      {(readyForPickup || inTransit) && (
        <div className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-zinc-900">
              Blood Bank Pickup Code &amp; QR
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() => postAction({ action: 'regenerate_pickup_code' })}
              className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Regenerate Pickup Code
            </button>
          </div>

          {pickupCode && qrPayload ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-5 text-center sm:flex-row sm:text-left">
              <div className="rounded-2xl border border-zinc-200 bg-white p-3">
                <QRCodeSVG value={qrPayload} size={136} />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-zinc-500">
                  Show this 6-digit code to blood bank staff (/bank/verify):
                </div>
                <div className="font-mono text-3xl font-extrabold tracking-widest text-red-700">
                  {pickupCode}
                </div>
                <div className="text-[11px] font-mono text-zinc-500">
                  Delivery ID: {deliveryId}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-zinc-200 p-4 text-xs text-zinc-600">
              Click <strong>Regenerate Pickup Code</strong> above to display your 6-digit pickup
              code &amp; QR pass.
            </div>
          )}
        </div>
      )}

      {/* Step 4: Transit Countdown & Drop-Off Delivery OTP */}
      {inTransit && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
              <Clock className="h-5 w-5 text-emerald-700" />
              Cold-Chain Transit Countdown (Max {delivery.max_transit_minutes} min)
            </div>
            <span className="rounded-full bg-white px-3.5 py-1 font-mono text-lg font-extrabold text-red-700 ring-1 ring-red-200">
              {tMins}:{tSecs}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-white px-4 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
              <Navigation className="h-4 w-4 text-blue-600" />
              {gpsStatus}
            </span>
            <button
              type="button"
              disabled={simulating}
              onClick={handleSimulateMovement}
              className="rounded-xl bg-blue-600 px-3.5 py-1.5 font-bold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {simulating ? 'Updating...' : 'Simulate Movement'}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              postAction({ action: 'complete_dropoff', otp: dropOtp });
            }}
            className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-white p-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label className="block text-xs font-semibold text-zinc-700">
                Enter Patient&apos;s 4-Digit Handover OTP to Complete Drop-Off
              </label>
              <input
                type="text"
                required
                maxLength={6}
                pattern="\d{4,6}"
                value={dropOtp}
                onChange={(e) => setDropOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="e.g., 4829"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 font-mono text-base font-bold tracking-widest outline-none focus:border-red-400 focus:bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy || dropOtp.length < 4}
              className="rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {busy ? 'Verifying OTP...' : 'Verify OTP & Complete Delivery'}
            </button>
          </form>
        </div>
      )}

      {delivery.status === 'delivered' && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-2">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h3 className="text-lg font-extrabold text-emerald-900">Delivery Completed!</h3>
          <p className="text-xs text-emerald-800">
            Patient Delivery OTP verified. Cold-chain handover logged and rider payout released.
          </p>
        </div>
      )}

      <RiderGuideModal
        open={guideOpen}
        canDismiss={guideCompleted}
        onComplete={() => {
          setGuideCompleted(true);
          setGuideOpen(false);
        }}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}
