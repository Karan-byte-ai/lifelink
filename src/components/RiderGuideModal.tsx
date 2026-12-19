'use client';

import { useEffect, useState } from 'react';
import { BookOpenCheck, ChevronLeft, ChevronRight, Pause, Play, ShieldCheck, X } from 'lucide-react';

export const RIDER_GUIDE_STORAGE_KEY = 'rider_guide_completed';

const SLIDES = [
  {
    src: '/rider-guide/A_Lifeline_on_Two_Wheels-1.webp',
    alt: 'A Lifeline on Two Wheels - Slide 1: Mission & Cold-Chain Overview',
    caption: '1. A Lifeline on Two Wheels — Critical Medical Transport',
  },
  {
    src: '/rider-guide/A_Lifeline_on_Two_Wheels-2.webp',
    alt: 'A Lifeline on Two Wheels - Slide 2: Pickup & Sealing Protocol',
    caption: '2. Blood Bank Pickup & Tamper-Evident Cold Box Handling',
  },
  {
    src: '/rider-guide/A_Lifeline_on_Two_Wheels-3.webp',
    alt: 'A Lifeline on Two Wheels - Slide 3: Safe Transit Rules',
    caption: '3. Direct Route, Zero Shaking & No Unscheduled Stops',
  },
  {
    src: '/rider-guide/A_Lifeline_on_Two_Wheels-4.webp',
    alt: 'A Lifeline on Two Wheels - Slide 4: Temperature & Privacy Rules',
    caption: '4. Never Open the Cold Box & Protect Patient Privacy',
  },
  {
    src: '/rider-guide/A_Lifeline_on_Two_Wheels-5.webp',
    alt: 'A Lifeline on Two Wheels - Slide 5: Drop-Off & OTP Handover',
    caption: '5. Drop-Off Handover & 6-Digit Delivery OTP Verification',
  },
];

interface RiderGuideModalProps {
  open: boolean;
  canDismiss: boolean;
  onComplete: () => void;
  onClose?: () => void;
}

export function RiderGuideModal({
  open,
  canDismiss,
  onComplete,
  onClose,
}: RiderGuideModalProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [reachedLastSlide, setReachedLastSlide] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (currentIndex === SLIDES.length - 1) {
      setReachedLastSlide(true);
    }
  }, [open, currentIndex]);

  // Auto-advance every 10s (from slide.html) unless paused or on the final slide
  useEffect(() => {
    if (!open || isPaused || currentIndex >= SLIDES.length - 1) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => Math.min(SLIDES.length - 1, prev + 1));
    }, 10_000);
    return () => clearInterval(timer);
  }, [open, isPaused, currentIndex]);

  if (!open) return null;

  const progressPct = Math.round(((currentIndex + 1) / SLIDES.length) * 100);
  const onFinalSlide = reachedLastSlide || currentIndex === SLIDES.length - 1;
  const canSubmit = onFinalSlide && confirmed;
  const showCloseButton = canDismiss || onFinalSlide;

  function goToSlide(index: number) {
    setIsPaused(true);
    setCurrentIndex(Math.max(0, Math.min(SLIDES.length - 1, index)));
  }

  function handleDismiss() {
    try {
      localStorage.setItem(RIDER_GUIDE_STORAGE_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    onComplete();
    onClose?.();
  }

  function handleStartRiding() {
    if (!canSubmit) return;
    handleDismiss();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rider-guide-title"
    >
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-red-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 bg-[#c62828] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="h-5 w-5 shrink-0" />
            <div>
              <h2 id="rider-guide-title" className="text-sm font-extrabold sm:text-base">
                Compulsory Rider Onboarding Guide
              </h2>
              <p className="text-[11px] text-red-100">
                Review all 5 slides before accepting or delivering medical blood packages
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full bg-black/25 px-2.5 py-1 text-xs font-bold">
              {currentIndex + 1} / {SLIDES.length}
            </span>
            {showCloseButton && (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Close Rider Guide"
                className="rounded-full bg-black/20 p-1 text-white transition hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full shrink-0 bg-zinc-200">
          <div
            className="h-full bg-red-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Scrollable Slide Viewer + Controls */}
        <div className="flex-1 overflow-y-auto">
          <div className="relative bg-zinc-950">
            <img
              src={SLIDES[currentIndex].src}
              alt={SLIDES[currentIndex].alt}
              className="h-[200px] w-full object-contain sm:h-[290px] md:h-[340px]"
            />

          <button
            type="button"
            onClick={() => goToSlide(currentIndex - 1)}
            disabled={currentIndex === 0}
            aria-label="Previous slide"
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white transition hover:bg-black/80 disabled:opacity-30"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => goToSlide(currentIndex + 1)}
            disabled={currentIndex === SLIDES.length - 1}
            aria-label="Next slide"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white transition hover:bg-black/80 disabled:opacity-30"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            aria-pressed={isPaused}
            className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-white/40 bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-black/85"
          >
            {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {isPaused ? 'Play' : 'Pause'}
          </button>

          <div className="bg-gradient-to-t from-black/85 via-black/55 to-transparent px-4 py-2.5 text-center text-xs font-semibold text-white">
            {SLIDES[currentIndex].caption}
          </div>
        </div>

        {/* Controls, Dots & Compulsory Confirmation */}
        <div className="space-y-2.5 bg-white p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => goToSlide(currentIndex - 1)}
              disabled={currentIndex === 0}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            <div className="flex items-center gap-2">
              {SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-2.5 rounded-full transition-all ${
                    idx === currentIndex
                      ? 'w-6 bg-red-600'
                      : 'w-2.5 bg-zinc-300 hover:bg-zinc-400'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => goToSlide(currentIndex + 1)}
              disabled={currentIndex === SLIDES.length - 1}
              className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <label
            className={`flex items-start gap-2.5 rounded-2xl border p-3 text-xs ${
              reachedLastSlide || currentIndex === SLIDES.length - 1
                ? 'cursor-pointer border-red-200 bg-red-50/60 text-zinc-900'
                : 'cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-400'
            }`}
          >
            <input
              type="checkbox"
              disabled={!(reachedLastSlide || currentIndex === SLIDES.length - 1)}
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-red-600"
            />
            <span>
              I have read all 5 slides of <strong>A Lifeline on Two Wheels</strong> and agree to
              follow cold-chain, direct-route, and patient-privacy rules.
            </span>
          </label>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleStartRiding}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            <ShieldCheck className="h-4 w-4" />
            {canSubmit
              ? 'I Understand / Start Riding'
              : `Reach Slide 5 & Check Confirmation (${currentIndex + 1}/5)`}
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
