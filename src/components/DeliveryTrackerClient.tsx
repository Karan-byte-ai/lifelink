'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Phone,
  QrCode,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';

const LiveDeliveryMap = dynamic(() => import('@/components/LiveDeliveryMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 w-full items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-xs text-zinc-500">
      Loading live tracking map...
    </div>
  ),
});

interface DeliveryData {
  id: string;
  provider: string;
  mode: string;
  status: string;
  drop_address: string;
  drop_area: string;
  drop_lat?: number;
  drop_lng?: number;
  base_fare?: number;
  fare: number;
  rider_bonus: number;
  rider_payout?: number;
  max_transit_minutes: number;
  bank_note: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  created_at?: string | null;
  rider_name?: string | null;
  rider_phone?: string | null;
  rider_vehicle_model?: string | null;
  rider_vehicle_number?: string | null;
  rider_lat?: number | null;
  rider_lng?: number | null;
  rider_updated_at?: string | null;
  blood_banks: {
    name: string;
    address: string;
    phone: string | null;
    lat?: number;
    lng?: number;
  } | null;
  delivery_riders: {
    name: string;
    vehicle_type: string;
    provider: string;
    phone?: string | null;
    vehicle_model?: string | null;
    vehicle_number?: string | null;
    rating?: number | null;
    completed_deliveries?: number | null;
    lat?: number;
    lng?: number;
  } | null;
  prescriptions: { status: string }[] | { status: string } | null;
}

interface EventItem {
  id: string;
  event: string;
  actor: string;
  created_at: string;
}

const STEPS = [
  { key: 'reserved', label: 'Reserved' },
  { key: 'rider_assigned', label: 'Rider Assigned' },
  { key: 'picked_up', label: 'Picked Up' },
  { key: 'in_transit', label: 'In Transit' },
  { key: 'delivered', label: 'Delivered' },
];

function getStepIndex(status: string): number {
  switch (status) {
    case 'reserved':
    case 'pending_bank_approval':
    case 'approved':
      return 0;
    case 'rider_assigned':
    case 'rider_accepted':
    case 'training_completed':
      return 1;
    case 'picked_up':
      return 2;
    case 'in_transit':
      return 3;
    case 'delivered':
      return 4;
    default:
      return 0;
  }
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
  const router = useRouter();
  const [delivery, setDelivery] = useState(initialDelivery);
  const [events, setEvents] = useState(initialEvents);
  const [otp, setOtp] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [riderUrl, setRiderUrl] = useState(`/rider/${deliveryId}`);
  const [realtimeLive, setRealtimeLive] = useState(false);

  // Delivery Success & Rider Rating state
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>(['Safe Handling', 'On Time']);
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [redirectSeconds, setRedirectSeconds] = useState<number | null>(null);
  const [stayHere, setStayHere] = useState(false);

  useEffect(() => {
    setRiderUrl(`${window.location.origin}/rider/${deliveryId}`);
  }, [deliveryId]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`lifelink_otp_${deliveryId}`);
      if (saved) setOtp(saved);
    } catch {
      // ignore
    }
  }, [deliveryId]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/deliveries/${deliveryId}`);
      const json = await res.json();
      if (res.ok && json.delivery) {
        setDelivery(json.delivery);
        setEvents(json.events ?? []);
      }
    } catch {
      // transient network retry on next tick
    }
  }, [deliveryId]);

  // Real-time Supabase subscription + 3-second polling fallback
  useEffect(() => {
    const pollId = setInterval(refresh, 3000);

    if (!isSupabaseConfigured()) {
      return () => clearInterval(pollId);
    }

    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      return () => clearInterval(pollId);
    }

    const channel = supabase
      .channel(`delivery-live-${deliveryId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'deliveries', filter: `id=eq.${deliveryId}` },
        () => {
          refresh();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'delivery_events',
          filter: `delivery_id=eq.${deliveryId}`,
        },
        () => {
          refresh();
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'delivery_riders' },
        () => {
          refresh();
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === 'SUBSCRIBED');
      });

    return () => {
      clearInterval(pollId);
      supabase.removeChannel(channel);
    };
  }, [deliveryId, refresh]);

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

  async function handleCopyRiderLink() {
    try {
      await navigator.clipboard.writeText(riderUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  const prescStatus = Array.isArray(delivery.prescriptions)
    ? delivery.prescriptions[0]?.status
    : delivery.prescriptions?.status;

  const activeStep = getStepIndex(delivery.status);
  const pickupLat = delivery.blood_banks?.lat ?? 19.0022;
  const pickupLng = delivery.blood_banks?.lng ?? 72.8415;
  const dropLat = delivery.drop_lat ?? 19.076;
  const dropLng = delivery.drop_lng ?? 72.8777;
  const riderLat = delivery.rider_lat ?? delivery.delivery_riders?.lat ?? null;
  const riderLng = delivery.rider_lng ?? delivery.delivery_riders?.lng ?? null;

  const hasRiderAssigned = [
    'rider_assigned',
    'rider_accepted',
    'training_completed',
    'picked_up',
    'in_transit',
    'delivered',
  ].includes(delivery.status);

  const riderDisplayName =
    delivery.rider_name || delivery.delivery_riders?.name || 'Cold-Chain Partner Rider';
  const riderPhone =
    delivery.rider_phone || delivery.delivery_riders?.phone || '+91-9820055100';
  const riderVehicleModel =
    delivery.rider_vehicle_model ||
    delivery.delivery_riders?.vehicle_model ||
    delivery.delivery_riders?.vehicle_type ||
    'Honda Activa 6G';
  const riderVehicleNumber =
    delivery.rider_vehicle_number ||
    delivery.delivery_riders?.vehicle_number ||
    'MH-03-LL-4821';
  const riderRating = delivery.delivery_riders?.rating ?? 4.9;
  const riderCompletedCount = delivery.delivery_riders?.completed_deliveries ?? 142;

  const riderLiveStatusLabel =
    delivery.status === 'delivered'
      ? 'Delivered'
      : delivery.status === 'in_transit'
        ? 'On the Way to Patient'
        : delivery.status === 'picked_up'
          ? 'At Blood Bank for Pickup'
          : 'Heading to Blood Bank';

  // Auto-redirect countdown when delivery completes (unless user clicks "Stay here")
  useEffect(() => {
    if (delivery.status !== 'delivered' || stayHere) {
      setRedirectSeconds(null);
      return;
    }
    setRedirectSeconds(8);
  }, [delivery.status, stayHere]);

  useEffect(() => {
    if (redirectSeconds === null || stayHere) return;
    if (redirectSeconds <= 0) {
      router.push('/');
      return;
    }
    const timer = setTimeout(() => {
      setRedirectSeconds((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [redirectSeconds, stayHere, router]);

  const totalDurationLabel = (() => {
    const startIso = delivery.picked_up_at || delivery.created_at;
    const endIso = delivery.delivered_at;
    if (!startIso || !endIso) return 'Completed';
    const mins = Math.max(
      1,
      Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000)
    );
    return `${mins} min`;
  })();

  function toggleFeedbackTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {/* Celebratory Delivery Success & 5-Star Rider Rating Card */}
        {delivery.status === 'delivered' && (
          <div className="rounded-3xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-emerald-50/60 p-6 shadow-md space-y-5">
            <div className="flex flex-col items-center text-center space-y-2">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md animate-bounce">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-extrabold uppercase text-emerald-800">
                Blood Delivered Safely
              </span>
              <h2 className="text-xl font-extrabold text-zinc-900">
                Delivery Completed &amp; OTP Verified!
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-emerald-200 bg-white p-4 text-xs sm:grid-cols-4">
              <div>
                <div className="text-zinc-500">Delivery ID</div>
                <div className="font-mono font-bold text-zinc-900">
                  #{deliveryId.slice(0, 8).toUpperCase()}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Rider</div>
                <div className="font-bold text-zinc-900">{riderDisplayName}</div>
              </div>
              <div>
                <div className="text-zinc-500">Total Time</div>
                <div className="font-bold text-zinc-900">{totalDurationLabel}</div>
              </div>
              <div>
                <div className="text-zinc-500">Cold-Chain Status</div>
                <div className="font-bold text-emerald-700">Sealed &amp; Verified</div>
              </div>
            </div>

            {/* 5-Star Rider Rating Widget */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-3">
              {!ratingSubmitted ? (
                <>
                  <div className="text-center">
                    <div className="text-sm font-bold text-zinc-900">
                      Rate Your Cold-Chain Rider ({riderDisplayName})
                    </div>
                    <div className="mt-2 flex items-center justify-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= (hoverRating ?? rating);
                        return (
                          <button
                            key={star}
                            type="button"
                            onMouseEnter={() => setHoverRating(star)}
                            onMouseLeave={() => setHoverRating(null)}
                            onClick={() => setRating(star)}
                            aria-label={`Rate ${star} stars`}
                            className="p-1 transition hover:scale-110"
                          >
                            <Star
                              className={`h-7 w-7 ${
                                active
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-zinc-300'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2">
                    {['Fast Delivery', 'Safe Handling', 'Polite Rider', 'On Time'].map(
                      (tag) => {
                        const picked = selectedTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleFeedbackTag(tag)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                              picked
                                ? 'bg-emerald-600 text-white'
                                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      }
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setRatingSubmitted(true)}
                    className="w-full rounded-xl bg-zinc-900 py-2.5 text-xs font-bold text-white hover:bg-zinc-800"
                  >
                    Submit {rating}★ Rating
                  </button>
                </>
              ) : (
                <div className="py-2 text-center text-xs font-bold text-emerald-700">
                  Thank you! Your {rating}★ rating ({selectedTags.join(', ') || 'Verified'}) was
                  recorded for {riderDisplayName}.
                </div>
              )}
            </div>

            {/* Back to Home + Auto-Redirect Countdown + Stay Here */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700"
              >
                Back to Home
              </Link>

              <div className="flex items-center gap-3 text-xs text-zinc-600">
                {!stayHere && redirectSeconds !== null ? (
                  <>
                    <span>
                      Redirecting to Home in <strong>{redirectSeconds}s</strong>…
                    </span>
                    <button
                      type="button"
                      onClick={() => setStayHere(true)}
                      className="font-semibold text-red-700 underline hover:text-red-800"
                    >
                      Stay here
                    </button>
                  </>
                ) : (
                  <span className="font-medium text-emerald-700">
                    Viewing completed map &amp; timeline
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold uppercase text-red-800">
                  {delivery.status.replaceAll('_', ' ')}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <Radio className="h-3 w-3 animate-pulse" />
                  {realtimeLive ? 'Realtime Sync Live' : 'Auto-sync (3s)'}
                </span>
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-zinc-900">
                {delivery.provider.toUpperCase()} ·{' '}
                {delivery.mode === 'emergency'
                  ? 'Emergency Blood Delivery'
                  : 'Standard Blood Delivery'}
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

          {/* Real-Time State Machine Stepper */}
          <div className="grid grid-cols-5 gap-1.5 text-center text-[10px] sm:text-xs">
            {STEPS.map((step, idx) => {
              const done = idx <= activeStep;
              return (
                <div
                  key={step.key}
                  className={`rounded-xl border px-1.5 py-2 font-bold transition ${
                    done
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-400'
                  }`}
                >
                  <div>{idx + 1}.</div>
                  <div className="truncate">{step.label}</div>
                </div>
              );
            })}
          </div>

          {/* Rapido/Uber-style Assigned Rider Card */}
          {hasRiderAssigned && (
            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50/80 via-white to-white p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-600 text-base font-extrabold text-white shadow-xs">
                    {riderDisplayName
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                    <span
                      title="Verified Cold-Chain Rider"
                      className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-white"
                    >
                      <ShieldCheck className="h-3 w-3" />
                    </span>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-zinc-900">
                        {riderDisplayName}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <ShieldCheck className="h-3 w-3" />
                        Verified Cold-Chain Rider
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                      <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                        {riderRating}
                      </span>
                      <span>·</span>
                      <span>{riderCompletedCount} deliveries</span>
                      <span>·</span>
                      <span className="font-semibold text-zinc-800">
                        {riderVehicleModel} • {riderVehicleNumber}
                      </span>
                    </div>
                  </div>
                </div>

                <a
                  href={`tel:${riderPhone}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Call Rider
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-100 pt-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 font-bold text-blue-800 ring-1 ring-blue-200">
                  <Bike className="h-3.5 w-3.5" />
                  {riderLiveStatusLabel}
                </span>
                <span className="font-bold text-emerald-800">
                  ₹{delivery.rider_payout || delivery.fare} total ({delivery.provider.toUpperCase()})
                </span>
              </div>
            </div>
          )}

          {/* Live Tracking Map */}
          <LiveDeliveryMap
            status={delivery.status}
            provider={delivery.provider}
            vehicleModel={riderVehicleModel}
            pickupLat={pickupLat}
            pickupLng={pickupLng}
            pickupName={delivery.blood_banks?.name ?? 'Blood Bank'}
            dropLat={dropLat}
            dropLng={dropLng}
            dropLabel={delivery.drop_area}
            riderLat={riderLat}
            riderLng={riderLng}
            riderName={riderDisplayName}
            riderAssignedAt={
              events.find((e) => e.event.toLowerCase().includes('accepted') || e.event.toLowerCase().includes('dispatched'))
                ?.created_at ?? delivery.created_at
            }
            inTransitAt={
              events.find((e) => e.event.toLowerCase().includes('started transit'))
                ?.created_at ?? delivery.picked_up_at
            }
            riderUpdatedAt={delivery.rider_updated_at}
          />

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
            Live Delivery Timeline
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

      {/* Right Column: Instant Dispatch QR, 4-Digit Handover OTP & Role Links */}
      <aside className="space-y-4">
        {/* Instant Dispatch Link + QR Code */}
        <div className="rounded-3xl border border-red-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-zinc-900">
            <QrCode className="h-4 w-4 text-red-600" />
            Instant Rider Dispatch Link
          </div>
          <p className="text-xs text-zinc-600">
            Scan on a phone (or copy the link) to act as the live rider and push GPS updates in
            real time.
          </p>

          <div className="flex justify-center rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
            <QRCodeSVG value={riderUrl} size={136} />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={riderUrl}
              className="flex-1 truncate rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[11px] text-zinc-700"
            />
            <button
              type="button"
              onClick={handleCopyRiderLink}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        {/* 4-Digit Handover OTP */}
        <div className="rounded-3xl border border-red-200 bg-red-50/70 p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-red-900">
            <KeyRound className="h-4 w-4 text-red-600" />
            4-Digit Handover OTP
          </div>
          <p className="text-xs text-zinc-700">
            Share this 4-digit OTP with the rider <strong>only</strong> after receiving the sealed
            cold box. Stored hashed in Supabase.
          </p>

          {otp ? (
            <div className="rounded-2xl border border-red-200 bg-white p-4 text-center">
              <div className="font-mono text-3xl font-extrabold tracking-widest text-red-700">
                {otp}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-red-200 bg-white p-3 text-center text-xs text-zinc-500">
              OTP not cached in this browser tab. Click below to issue a fresh 4-digit OTP.
            </div>
          )}

          <button
            type="button"
            disabled={regenerating}
            onClick={handleRegenerateOtp}
            className="w-full rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            {regenerating
              ? 'Generating...'
              : otp
                ? 'Regenerate 4-Digit OTP'
                : 'Generate 4-Digit Handover OTP'}
          </button>
        </div>

        <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-zinc-900">
            <Truck className="h-4 w-4 text-red-600" />
            Demo Role Shortcuts
          </div>
          <div className="flex flex-col gap-2">
            <Link
              href={`/rider/${deliveryId}`}
              className="rounded-xl bg-red-600 px-3.5 py-2 text-center font-bold text-white hover:bg-red-700"
            >
              Open Live Rider View →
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
