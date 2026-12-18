'use client';

import { useState } from 'react';
import { CalendarDays, CheckCircle2, MapPin, Navigation, PlusCircle, Users } from 'lucide-react';
import { ALL_BLOOD_GROUPS } from '@/lib/blood';
import { MumbaiLocationPicker } from '@/components/MumbaiLocationPicker';
import { MUMBAI_CENTER } from '@/lib/map-markers';
import type { BloodGroup, Campaign } from '@/types/database';

export function CampaignsClient({
  initialCampaigns,
  isAdmin,
  defaultName,
  defaultPhone,
}: {
  initialCampaigns: Campaign[];
  isAdmin: boolean;
  defaultName: string;
  defaultPhone: string;
}) {
  const [campaigns, setCampaigns] = useState<Campaign[]>(initialCampaigns);
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [regName, setRegName] = useState(defaultName);
  const [regPhone, setRegPhone] = useState(defaultPhone);
  const [regGroup, setRegGroup] = useState<BloodGroup>('O+');
  const [registeredIds, setRegisteredIds] = useState<string[]>([]);

  // Admin Create Form
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16));
  const [locationName, setLocationName] = useState('');
  const [address, setAddress] = useState('Mumbai');
  const [lat, setLat] = useState(MUMBAI_CENTER.lat);
  const [lng, setLng] = useState(MUMBAI_CENTER.lng);
  const [organiser, setOrganiser] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!registeringId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/campaigns/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaign_id: registeringId,
          name: regName,
          phone: regPhone,
          blood_group: regGroup,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not register for campaign.');
        return;
      }
      setRegisteredIds((prev) => [...prev, registeringId]);
      setRegisteringId(null);
      setSuccessMsg('Registered for the Mumbai blood donation camp!');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          date: new Date(date).toISOString(),
          location_name: locationName,
          address,
          lat,
          lng,
          organiser,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to create campaign.');
        return;
      }
      setCampaigns((prev) => [...prev, json.campaign]);
      setShowCreate(false);
      setTitle('');
      setDescription('');
      setLocationName('');
      setOrganiser('');
      setSuccessMsg('New Mumbai blood donation campaign published!');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {isAdmin && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700"
          >
            <PlusCircle className="h-4 w-4" />
            {showCreate ? 'Close Admin Form' : 'Create New Camp (Admin)'}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 ring-1 ring-red-200">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
          {successMsg}
        </div>
      )}

      {isAdmin && showCreate && (
        <form
          onSubmit={handleCreateCampaign}
          className="rounded-3xl border border-red-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-bold text-zinc-900">Publish Mumbai Donation Camp</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Campaign Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Dadar Shivaji Park Blood Drive"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Organiser</label>
              <input
                type="text"
                required
                value={organiser}
                onChange={(e) => setOrganiser(e.target.value)}
                placeholder="e.g., KEM Hospital & Lions Club"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Venue Name</label>
              <input
                type="text"
                required
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="e.g., Mayor Hall, Shivaji Park"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Date &amp; Time</label>
              <input
                type="datetime-local"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Walk-in voluntary donation camp details"
              className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
            />
          </div>

          <MumbaiLocationPicker
            lat={lat}
            lng={lng}
            area={address}
            onChange={(next) => {
              setLat(next.lat);
              setLng(next.lng);
              setAddress(next.area);
            }}
            label="Camp Location Pin (Mumbai)"
          />

          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-red-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {busy ? 'Publishing...' : 'Publish Camp'}
          </button>
        </form>
      )}

      {/* Campaign Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {campaigns.map((camp) => {
          const isRegistered = registeredIds.includes(camp.id);
          const isOpen = registeringId === camp.id;

          return (
            <article
              key={camp.id}
              className="flex flex-col justify-between rounded-3xl border border-red-100 bg-white p-5 shadow-sm space-y-4"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-3 py-1 font-bold text-red-700 ring-1 ring-red-200">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {new Date(camp.date).toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                  <span className="inline-flex items-center gap-1 text-zinc-500">
                    <Users className="h-3.5 w-3.5" />
                    {camp.organiser}
                  </span>
                </div>

                <h3 className="text-lg font-extrabold text-zinc-900">{camp.title}</h3>
                {camp.description && (
                  <p className="text-xs text-zinc-600">{camp.description}</p>
                )}

                <div className="flex items-start gap-1.5 text-xs text-zinc-600 pt-1">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                  <span>
                    <strong>{camp.location_name}</strong> · {camp.address}
                  </span>
                </div>
              </div>

              <div className="space-y-3 border-t border-zinc-100 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${camp.lat},${camp.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    View on Google Maps
                  </a>

                  {isRegistered ? (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Registered
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRegisteringId(isOpen ? null : camp.id)}
                      className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
                    >
                      {isOpen ? 'Cancel' : 'Register to Donate'}
                    </button>
                  )}
                </div>

                {isOpen && (
                  <form
                    onSubmit={handleRegister}
                    className="grid gap-2 rounded-2xl border border-red-100 bg-red-50/50 p-3 text-xs sm:grid-cols-3"
                  >
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Full Name"
                      className="rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 outline-none"
                    />
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="Mobile (10 digits)"
                      className="rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 outline-none"
                    />
                    <select
                      value={regGroup}
                      onChange={(e) => setRegGroup(e.target.value as BloodGroup)}
                      className="rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 font-bold text-red-700 outline-none"
                    >
                      {ALL_BLOOD_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={busy}
                      className="sm:col-span-3 rounded-xl bg-zinc-900 py-2 font-bold text-white hover:bg-zinc-800 disabled:opacity-60"
                    >
                      {busy ? 'Registering...' : 'Confirm Camp Registration'}
                    </button>
                  </form>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
