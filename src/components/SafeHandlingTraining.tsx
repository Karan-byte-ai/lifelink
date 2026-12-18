'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, ShieldAlert, ThermometerSnowflake } from 'lucide-react';

interface Props {
  onComplete: (checklist: {
    coldBoxSealed: true;
    noShaking: true;
    directRoute: true;
    noStops: true;
    doNotOpenBox: true;
  }) => Promise<void> | void;
  submitting?: boolean;
}

const SLIDES = [
  {
    title: '1. Keep Cold Box Upright & Sealed',
    body: 'Blood units are packed at 2°C–6°C inside a tamper-evident insulated cold box. Never tilt or unseal it.',
  },
  {
    title: '2. Zero Shaking or Impact',
    body: 'Avoid rough speed bumps and sudden jolts. Mechanical shaking damages red blood cells (hemolysis).',
  },
  {
    title: '3. Direct Route Only — No Stops',
    body: 'Proceed directly from the blood bank to the patient drop point. Do not accept stacked deliveries or personal stops.',
  },
  {
    title: '4. Do Not Open & Verify Drop OTP',
    body: 'Only blood bank staff and hospital/patient clinicians open the cold box. Collect the 6-digit Delivery OTP at handover.',
  },
];

const MANDATORY_SECONDS = 12;

export function SafeHandlingTraining({ onComplete, submitting = false }: Props) {
  const [videoFailed, setVideoFailed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(MANDATORY_SECONDS);
  const [slideIdx, setSlideIdx] = useState(0);

  const [coldBoxSealed, setColdBoxSealed] = useState(false);
  const [noShaking, setNoShaking] = useState(false);
  const [directRoute, setDirectRoute] = useState(false);
  const [noStops, setNoStops] = useState(false);
  const [doNotOpenBox, setDoNotOpenBox] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [secondsLeft]);

  useEffect(() => {
    const elapsed = MANDATORY_SECONDS - secondsLeft;
    setSlideIdx(Math.min(SLIDES.length - 1, Math.floor(elapsed / 3)));
  }, [secondsLeft]);

  const trainingWatched = secondsLeft === 0;
  const allChecked =
    coldBoxSealed && noShaking && directRoute && noStops && doNotOpenBox;

  async function handleConfirm() {
    if (!trainingWatched || !allChecked) return;
    await onComplete({
      coldBoxSealed: true,
      noShaking: true,
      directRoute: true,
      noStops: true,
      doNotOpenBox: true,
    });
  }

  return (
    <div className="rounded-3xl border border-red-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-900">
          <ThermometerSnowflake className="h-5 w-5 text-red-600" />
          Mandatory Cold-Chain Safe-Handling Briefing
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
            trainingWatched
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-amber-100 text-amber-800'
          }`}
        >
          {trainingWatched ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" />
              Briefing Complete
            </>
          ) : (
            <>
              <Clock className="h-3.5 w-3.5" />
              Cannot skip · {secondsLeft}s remaining
            </>
          )}
        </span>
      </div>

      {/* Video if public/videos/safe-handling.mp4 exists, otherwise animated 4-slide fallback */}
      {!videoFailed ? (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-black">
          <video
            src="/videos/safe-handling.mp4"
            autoPlay
            muted
            playsInline
            controls={false}
            onError={() => setVideoFailed(true)}
            className="h-52 w-full object-cover"
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-red-100 bg-gradient-to-br from-red-600 to-rose-700 p-5 text-white space-y-3">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-red-100">
            <span>Cold-Chain Training Slide {slideIdx + 1} / 4</span>
            <span>{Math.round(((MANDATORY_SECONDS - secondsLeft) / MANDATORY_SECONDS) * 100)}%</span>
          </div>
          <h3 className="text-lg font-extrabold">{SLIDES[slideIdx].title}</h3>
          <p className="text-xs leading-relaxed text-red-50">{SLIDES[slideIdx].body}</p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full bg-white transition-all duration-700"
              style={{
                width: `${((MANDATORY_SECONDS - secondsLeft) / MANDATORY_SECONDS) * 100}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* 5-Item Mandatory Checklist */}
      <div className="space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
        <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900">
          <ShieldAlert className="h-4 w-4 text-red-600" />
          Confirm all 5 safe-handling rules to unlock pickup code:
        </div>

        {[
          { label: 'Cold box sealed (tamper-evident seal intact)', val: coldBoxSealed, set: setColdBoxSealed },
          { label: 'No shaking — keep cold box upright and cushioned', val: noShaking, set: setNoShaking },
          { label: 'Direct route — proceed straight to drop location', val: directRoute, set: setDirectRoute },
          { label: 'No stops — no personal or stacked errands', val: noStops, set: setNoStops },
          { label: 'Do not open the box under any circumstances', val: doNotOpenBox, set: setDoNotOpenBox },
        ].map((item) => (
          <label
            key={item.label}
            className={`flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2 text-xs cursor-pointer ${
              trainingWatched ? 'border-zinc-200 text-zinc-800' : 'border-zinc-100 text-zinc-400'
            }`}
          >
            <input
              type="checkbox"
              disabled={!trainingWatched}
              checked={item.val}
              onChange={(e) => item.set(e.target.checked)}
              className="h-4 w-4 accent-red-600"
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>

      <button
        type="button"
        disabled={!trainingWatched || !allChecked || submitting}
        onClick={handleConfirm}
        className="w-full rounded-2xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
      >
        {submitting
          ? 'Issuing Pickup Code...'
          : trainingWatched
            ? 'Complete Training & Get 6-Digit Pickup Code'
            : `Please watch briefing (${secondsLeft}s)...`}
      </button>
    </div>
  );
}
