'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Clock,
  Info,
  MapPin,
  Navigation,
  Phone,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  ALL_BLOOD_GROUPS,
  getAlternativeGroups,
  getFreshnessStatus,
} from '@/lib/blood';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { MumbaiLocationPicker } from '@/components/MumbaiLocationPicker';
import { MumbaiBanksMap } from '@/components/MumbaiBanksMap';
import { ReservationModal, type PatientIntakeContext } from '@/components/ReservationModal';
import { MUMBAI_CENTER } from '@/lib/map-markers';
import type { BankWithStock, BloodGroup, Gender, UrgencyLevel } from '@/types/database';

interface Props {
  defaultPatientName?: string;
}

const PURPOSES = [
  'Scheduled Surgery',
  'Emergency Trauma / Accident',
  'Thalassemia Transfusion',
  'Severe Anemia',
  'Maternity / Delivery',
  'Dengue / Critical Care',
];

export function FindBloodClient({ defaultPatientName = '' }: Props) {
  const [patientName, setPatientName] = useState(defaultPatientName);
  const [forWhom, setForWhom] = useState<'self' | 'other'>('self');
  const [ageInput, setAgeInput] = useState('32');
  const [gender, setGender] = useState<Gender>('male');
  const [purpose, setPurpose] = useState(PURPOSES[0]);
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [unitsInput, setUnitsInput] = useState('1');
  const age = Math.max(0, Math.min(120, Number(ageInput) || 0));
  const units = Math.max(1, Math.min(10, Number(unitsInput) || 1));
  const [urgency, setUrgency] = useState<UrgencyLevel>('urgent');
  const [address, setAddress] = useState(MUMBAI_CENTER.label);
  const [lat, setLat] = useState(MUMBAI_CENTER.lat);
  const [lng, setLng] = useState(MUMBAI_CENTER.lng);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  // Auto-detect browser GPS on mount; fall back to Mumbai centre if denied or outside Mumbai
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const gLat = pos.coords.latitude;
        const gLng = pos.coords.longitude;
        if (gLat >= 18.85 && gLat <= 19.35 && gLng >= 72.72 && gLng <= 73.05) {
          setLat(Number(gLat.toFixed(5)));
          setLng(Number(gLng.toFixed(5)));
          setAddress('Your GPS Location (Mumbai)');
          setGeoNotice(null);
        } else {
          setGeoNotice(
            'Detected GPS is outside Mumbai; centered on Mumbai (19.0760, 72.8777). Drag the blue pin or pick a Mumbai locality.'
          );
        }
      },
      () => {
        setGeoNotice(
          'Location permission not granted; centered on Mumbai (19.0760, 72.8777). Click "Use my location" or drag the blue pin.'
        );
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }, []);

  const [banks, setBanks] = useState<BankWithStock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBankId, setSelectedBankId] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | 'gov' | 'private'>('all');
  const [onlyInStock, setOnlyInStock] = useState(false);

  const [reserveModal, setReserveModal] = useState<{
    bank: BankWithStock;
    group: BloodGroup;
  } | null>(null);

  const fetchNearbyBanks = useCallback(
    async (searchLat: number, searchLng: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/banks?lat=${searchLat}&lng=${searchLng}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Failed to load nearby Mumbai blood banks.');
          return;
        }
        setBanks(json.banks ?? []);
        if ((json.banks ?? []).length > 0) {
          setSelectedBankId((prev) => prev ?? json.banks[0].id);
        }
      } catch {
        setError('Network error while fetching nearby Mumbai blood banks.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchNearbyBanks(lat, lng);
  }, [fetchNearbyBanks, lat, lng]);

  // Real-time stock sync from Supabase Realtime
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel('find-blood-stock-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stock' },
        () => {
          fetchNearbyBanks(lat, lng);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchNearbyBanks, lat, lng]);

  const alternativeGroups = useMemo(() => getAlternativeGroups(bloodGroup), [bloodGroup]);

  const visibleBanks = useMemo(() => {
    return banks.filter((b) => {
      if (typeFilter !== 'all' && b.type !== typeFilter) return false;
      if (onlyInStock) {
        const exact = b.stock[bloodGroup]?.units ?? 0;
        const alt = alternativeGroups.some((g) => (b.stock[g]?.units ?? 0) > 0);
        if (exact === 0 && !alt) return false;
      }
      return true;
    });
  }, [banks, typeFilter, onlyInStock, bloodGroup, alternativeGroups]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    fetchNearbyBanks(lat, lng);
  }

  function openReserve(bank: BankWithStock, group: BloodGroup) {
    const cleanName = patientName.trim() || 'Mumbai Patient';
    setPatientName(cleanName);
    setReserveModal({ bank, group });
  }

  const intakeContext: PatientIntakeContext = {
    patient_name: patientName.trim() || 'Mumbai Patient',
    for_whom: forWhom,
    age: Number(age) || 30,
    gender,
    purpose,
    address,
    lat,
    lng,
    urgency,
  };

  return (
    <div className="space-y-6">
      {/* Patient Blood Request Form */}
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-900">Patient &amp; Blood Requirement</h2>
            <p className="text-xs text-zinc-500">
              Blood is never sold in India — reserving places a 30-minute hold; only standard
              processing fees apply.
            </p>
          </div>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
            Demo data (simulated stock) · Real Mumbai banks
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700">Patient Name</label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="e.g., Aarav Kulkarni"
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">For Whom</label>
            <select
              value={forWhom}
              onChange={(e) => setForWhom(e.target.value as 'self' | 'other')}
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
            >
              <option value="self">Self</option>
              <option value="other">Family / Other Patient</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Age</label>
              <div className="mt-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAgeInput(String(Math.max(0, (Number(ageInput) || 0) - 1)))}
                  aria-label="Decrease age"
                  className="md:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-sm font-bold text-zinc-700 active:bg-zinc-200"
                >
                  −
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value.replace(/\D/g, '').slice(0, 3))}
                  onBlur={() => {
                    const n = Number(ageInput);
                    setAgeInput(String(Number.isNaN(n) || ageInput === '' ? 30 : Math.max(0, Math.min(120, n))));
                  }}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center md:text-left text-sm outline-none focus:border-red-400 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setAgeInput(String(Math.min(120, (Number(ageInput) || 0) + 1)))}
                  aria-label="Increase age"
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
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">Medical Purpose</label>
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
            >
              {PURPOSES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700">Blood Group Needed</label>
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              className="mt-1 w-full rounded-xl border border-red-200 bg-red-50/60 px-3 py-2 text-sm font-extrabold text-red-700 outline-none focus:border-red-500"
            >
              {ALL_BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">Units Required</label>
            <div className="mt-1 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setUnitsInput(String(Math.max(1, (Number(unitsInput) || 1) - 1)))}
                aria-label="Decrease units"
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
                  setUnitsInput(String(!n || n < 1 ? 1 : Math.min(10, n)));
                }}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center md:text-left text-sm font-semibold outline-none focus:border-red-400 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setUnitsInput(String(Math.min(10, (Number(unitsInput) || 1) + 1)))}
                aria-label="Increase units"
                className="md:hidden flex h-9 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-base font-bold text-zinc-700 active:bg-zinc-200"
              >
                +
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">Urgency</label>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
            >
              <option value="critical">Critical (Immediate)</option>
              <option value="urgent">Urgent (Within Hours)</option>
              <option value="planned">Planned (Scheduled)</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Searching...' : 'Search Nearby Banks'}
            </button>
          </div>
        </div>

        <MumbaiLocationPicker
          lat={lat}
          lng={lng}
          area={address}
          onChange={(next) => {
            setLat(next.lat);
            setLng(next.lng);
            setAddress(next.area);
            setGeoNotice(null);
          }}
          label="Patient Hospital / Address Pin (Mumbai)"
        />
        {geoNotice && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
            {geoNotice}
          </p>
        )}
      </form>

      {/* Compatible Alternatives Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50/70 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-red-900">
          <Sparkles className="h-4 w-4 text-red-600 shrink-0" />
          <span>
            Requested <strong>{bloodGroup}</strong> · Compatible alternative donor groups:{' '}
            <strong>
              {alternativeGroups.length > 0 ? alternativeGroups.join(', ') : 'O- only (universal donor)'}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`rounded-full px-3 py-1 font-semibold ${
              typeFilter === 'all' ? 'bg-red-600 text-white' : 'bg-white text-zinc-700'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('gov')}
            className={`rounded-full px-3 py-1 font-semibold ${
              typeFilter === 'gov' ? 'bg-emerald-700 text-white' : 'bg-white text-zinc-700'
            }`}
          >
            Gov
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('private')}
            className={`rounded-full px-3 py-1 font-semibold ${
              typeFilter === 'private' ? 'bg-sky-700 text-white' : 'bg-white text-zinc-700'
            }`}
          >
            Private
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyInStock}
              onChange={(e) => setOnlyInStock(e.target.checked)}
              className="accent-red-600"
            />
            In stock only
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700 ring-1 ring-red-200">
          {error}
        </div>
      )}

      {/* Map + Sorted Banks List */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 lg:sticky lg:top-20 lg:self-start">
          <MumbaiBanksMap
            patientLat={lat}
            patientLng={lng}
            requestedGroup={bloodGroup}
            banks={visibleBanks}
            selectedBankId={selectedBankId}
            onSelectBank={(id) => setSelectedBankId(id)}
            onPatientPinChange={(newLat, newLng) => {
              setLat(newLat);
              setLng(newLng);
              setAddress(`Pinned Mumbai (${newLat.toFixed(4)}, ${newLng.toFixed(4)})`);
              setGeoNotice(null);
            }}
          />
        </div>

        <div className="space-y-4 lg:col-span-7">
          {loading && visibleBanks.length === 0 ? (
            <div className="rounded-3xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
              Finding nearest Mumbai blood banks...
            </div>
          ) : visibleBanks.length === 0 ? (
            <div className="rounded-3xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
              No Mumbai blood banks matched your filters. Uncheck &quot;In stock only&quot; or
              switch filter to All.
            </div>
          ) : (
            visibleBanks.map((bank) => {
              const reqUnits = bank.stock[bloodGroup]?.units ?? 0;
              const freshness = getFreshnessStatus(bank.last_updated);
              const freshnessStyle =
                freshness.tier === 'fresh'
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                  : freshness.tier === 'aging'
                    ? 'bg-amber-50 text-amber-700 ring-amber-200'
                    : 'bg-red-50 text-red-700 ring-red-200';

              const availableAlts = alternativeGroups
                .map((g) => ({ group: g, units: bank.stock[g]?.units ?? 0 }))
                .filter((x) => x.units > 0);

              const isSelected = bank.id === selectedBankId;

              return (
                <article
                  key={bank.id}
                  onClick={() => setSelectedBankId(bank.id)}
                  className={`rounded-3xl border bg-white p-5 shadow-sm transition ${
                    isSelected ? 'border-red-400 ring-2 ring-red-100' : 'border-zinc-200'
                  }`}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                            bank.type === 'gov'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {bank.type === 'gov' ? 'Government' : 'Private'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${freshnessStyle}`}
                        >
                          <Clock className="h-3 w-3" />
                          {freshness.label}
                        </span>
                        {bank.distance_km !== undefined && (
                          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-800">
                            {bank.distance_km} km away
                          </span>
                        )}
                        <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-500">
                          Demo data
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-zinc-900">{bank.name}</h3>
                      <p className="flex items-center gap-1.5 text-xs text-zinc-600">
                        <Building2 className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        {bank.hospital}
                      </p>
                      <p className="flex items-start gap-1.5 text-xs text-zinc-500">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 text-red-500 shrink-0" />
                        {bank.address}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                        {bank.phone && (
                          <a
                            href={`tel:${bank.phone}`}
                            className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-red-700"
                          >
                            <Phone className="h-3.5 w-3.5 text-zinc-400" />
                            {bank.phone}
                          </a>
                        )}
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&origin=${lat},${lng}&destination=${bank.lat},${bank.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          Directions
                        </a>
                      </div>
                    </div>

                    {/* Requested group box + Reserve CTA */}
                    <div className="flex shrink-0 flex-row items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50/50 p-3 sm:flex-col sm:items-end sm:text-right">
                      <div>
                        <div className="text-[11px] font-semibold uppercase text-zinc-500">
                          {bloodGroup} Stock
                        </div>
                        <div
                          className={`text-2xl font-extrabold ${
                            reqUnits >= units
                              ? 'text-emerald-700'
                              : reqUnits > 0
                                ? 'text-amber-700'
                                : 'text-red-600'
                          }`}
                        >
                          {reqUnits} <span className="text-xs font-semibold">units</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={reqUnits < 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          openReserve(bank, bloodGroup);
                        }}
                        className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
                      >
                        {reqUnits > 0 ? 'Reserve (30m hold)' : 'Out of Stock'}
                      </button>
                    </div>
                  </div>

                  {/* Compatible Alternatives */}
                  {availableAlts.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl bg-emerald-50/60 px-3 py-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-900 mr-1">
                        <Info className="h-3.5 w-3.5 text-emerald-700" />
                        Compatible alternatives:
                      </span>
                      {availableAlts.map((alt) => (
                        <button
                          key={alt.group}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openReserve(bank, alt.group);
                          }}
                          className="rounded-lg border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                          title={`Reserve compatible ${alt.group} units`}
                        >
                          Reserve {alt.group} ({alt.units}u)
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Compact All 8 Blood Groups */}
                  <div className="mt-3 border-t border-zinc-100 pt-3">
                    <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                      {ALL_BLOOD_GROUPS.map((g) => {
                        const u = bank.stock[g]?.units ?? 0;
                        const isTarget = g === bloodGroup;
                        return (
                          <div
                            key={g}
                            className={`rounded-lg border px-1.5 py-1 text-center text-[11px] ${
                              isTarget
                                ? 'border-red-400 bg-red-50 font-bold text-red-800'
                                : u === 0
                                  ? 'border-zinc-200 bg-zinc-50 text-zinc-400'
                                  : 'border-zinc-200 bg-white text-zinc-700'
                            }`}
                          >
                            <div>{g}</div>
                            <div className="font-semibold">{u}u</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>

      {reserveModal && (
        <ReservationModal
          bank={reserveModal.bank}
          reserveGroup={reserveModal.group}
          requestedUnits={units}
          intake={intakeContext}
          onClose={() => setReserveModal(null)}
          onReserved={() => fetchNearbyBanks(lat, lng)}
        />
      )}
    </div>
  );
}
