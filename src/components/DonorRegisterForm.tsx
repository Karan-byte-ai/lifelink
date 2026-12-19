'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, HeartHandshake, ShieldCheck } from 'lucide-react';
import { ALL_BLOOD_GROUPS, checkDonorEligibility } from '@/lib/blood';
import { MumbaiLocationPicker } from '@/components/MumbaiLocationPicker';
import type { BloodGroup, Gender } from '@/types/database';
import type { AppUserProfile } from '@/lib/auth';

interface Props {
  user: AppUserProfile | null;
  existingDonor?: {
    blood_group: BloodGroup;
    age: number;
    gender: Gender;
    weight: number;
    lat: number;
    lng: number;
    approx_area: string | null;
    last_donation_date: string | null;
    consent: boolean;
  } | null;
}

export function DonorRegisterForm({ user, existingDonor }: Props) {
  const router = useRouter();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ageInput, setAgeInput] = useState(String(existingDonor?.age ?? 25));
  const [gender, setGender] = useState<Gender>(existingDonor?.gender ?? 'male');
  const [weightInput, setWeightInput] = useState(String(existingDonor?.weight ?? 62));
  const age = Number(ageInput) || 0;
  const weight = Number(weightInput) || 0;
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(existingDonor?.blood_group ?? 'O+');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [lat, setLat] = useState(existingDonor?.lat ?? 19.0178);
  const [lng, setLng] = useState(existingDonor?.lng ?? 72.8478);
  const [area, setArea] = useState(existingDonor?.approx_area ?? 'Dadar East, Mumbai');
  const [lastDonationDate, setLastDonationDate] = useState(
    existingDonor?.last_donation_date ?? ''
  );
  const [consent, setConsent] = useState(existingDonor?.consent ?? false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const eligibility = useMemo(
    () =>
      checkDonorEligibility({
        age: Number(age) || 0,
        weight: Number(weight) || 0,
        gender,
        lastDonationDate: lastDonationDate || null,
      }),
    [age, weight, gender, lastDonationDate]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload: Record<string, unknown> = {
        name,
        age: Number(age),
        gender,
        weight: Number(weight),
        blood_group: bloodGroup,
        phone,
        lat,
        lng,
        approx_area: area,
        last_donation_date: lastDonationDate || null,
        consent,
      };
      if (!user) {
        payload.email = email;
        payload.password = password;
      }

      const res = await fetch('/api/donors/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Registration failed.');
        return;
      }
      router.refresh();
      router.push('/donor/dashboard');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-5 rounded-3xl border border-red-100 bg-white p-6 shadow-sm lg:col-span-2">
        {!user && (
          <div className="rounded-2xl border border-red-100 bg-red-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-zinc-900">1. Account Credentials</h2>
              <Link href="/login" className="text-xs font-semibold text-red-700 hover:underline">
                Already have an account? Sign in →
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="donor@example.com"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400"
                />
              </div>
            </div>
          </div>
        )}

        <div className="space-y-4">
          <h2 className="text-sm font-bold text-zinc-900">Donor Medical &amp; Contact Details</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Priya Deshmukh"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">
                Mobile Phone (kept private)
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9820022202"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Age (18–65)</label>
              <div className="mt-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAgeInput(String(Math.max(18, (Number(ageInput) || 25) - 1)))}
                  aria-label="Decrease donor age"
                  className="md:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-sm font-bold text-zinc-700 active:bg-zinc-200"
                >
                  −
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  required
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value.replace(/\D/g, '').slice(0, 2))}
                  onBlur={() => {
                    const n = Number(ageInput);
                    if (ageInput !== '' && !Number.isNaN(n)) {
                      setAgeInput(String(Math.max(18, Math.min(65, n))));
                    }
                  }}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center md:text-left text-sm outline-none focus:border-red-400 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setAgeInput(String(Math.min(65, (Number(ageInput) || 25) + 1)))}
                  aria-label="Increase donor age"
                  className="md:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-sm font-bold text-zinc-700 active:bg-zinc-200"
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              >
                <option value="male">Male (3-mo gap)</option>
                <option value="female">Female (4-mo gap)</option>
                <option value="other">Other (3-mo gap)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Weight (kg, ≥45)</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                required
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value.replace(/\D/g, '').slice(0, 3))}
                onBlur={() => {
                  const n = Number(weightInput);
                  if (weightInput !== '' && !Number.isNaN(n)) {
                    setWeightInput(String(Math.max(45, Math.min(250, n))));
                  }
                }}
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Blood Group</label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-bold text-red-700 outline-none focus:border-red-400 focus:bg-white"
              >
                {ALL_BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">
              Last Donation Date (leave blank if first-time donor)
            </label>
            <input
              type="date"
              max={new Date().toISOString().split('T')[0]}
              value={lastDonationDate}
              onChange={(e) => setLastDonationDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm outline-none focus:border-red-400 focus:bg-white sm:w-64"
            />
          </div>
        </div>

        <MumbaiLocationPicker
          lat={lat}
          lng={lng}
          area={area}
          onChange={(next) => {
            setLat(next.lat);
            setLng(next.lng);
            setArea(next.area);
          }}
          label="Mumbai Location Pin (for 3km / 5km / 10km SOS radius)"
        />

        <label className="flex items-start gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-700 cursor-pointer">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-red-600"
          />
          <span>
            I confirm that the medical details above are accurate, I consent to receive emergency
            blood donation requests within Mumbai, and I understand my phone number is shared
            with a patient <strong>only after I accept</strong> a request.
          </span>
        </label>

        {error && (
          <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 ring-1 ring-red-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
        >
          <HeartHandshake className="h-4 w-4" />
          {submitting
            ? 'Saving Donor Profile...'
            : existingDonor
              ? 'Update Donor Profile'
              : 'Complete Donor Registration'}
        </button>
      </div>

      {/* Live Eligibility & Privacy Sidebar */}
      <aside className="space-y-4">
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
                <span className="text-emerald-900">Eligible to Donate Now</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-5 w-5 text-amber-600" />
                <span className="text-amber-900">In Recovery / Not Eligible Yet</span>
              </>
            )}
          </div>

          <p className="mt-2 text-xs text-zinc-700">
            Guideline applied:{' '}
            <strong>{gender === 'female' ? '4 months (120 days)' : '3 months (90 days)'}</strong>{' '}
            minimum gap between whole-blood donations, age 18–65, weight ≥ 45 kg.
          </p>

          {eligibility.nextEligibleDate && (
            <div className="mt-3 rounded-xl bg-white/90 px-3 py-2 text-xs">
              <span className="text-zinc-500">Next Eligible Date:</span>{' '}
              <strong className="text-zinc-900">{eligibility.nextEligibleDate}</strong>
              {eligibility.daysRemaining > 0 && (
                <span className="ml-1 text-amber-700">
                  ({eligibility.daysRemaining} days left)
                </span>
              )}
            </div>
          )}

          {eligibility.reasons.length > 0 && (
            <ul className="mt-3 list-disc pl-4 text-xs text-amber-900 space-y-1">
              {eligibility.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-3xl border border-zinc-200 bg-white p-5 text-xs text-zinc-600 space-y-2 shadow-sm">
          <div className="flex items-center gap-1.5 font-bold text-zinc-900">
            <ShieldCheck className="h-4 w-4 text-red-600" />
            Privacy Guarantee
          </div>
          <p>
            Public searches and emergency broadcasts only display your first name, blood group,
            and approximate distance (e.g., <em>~1.4 km</em>). Your exact mobile number and map
            pin are kept hidden until you click <strong>Accept</strong>.
          </p>
        </div>
      </aside>
    </form>
  );
}
