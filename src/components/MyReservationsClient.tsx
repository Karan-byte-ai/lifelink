'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { Clock, MapPin, Navigation, Phone, RefreshCw } from 'lucide-react';

interface ReservationItem {
  id: string;
  request_id: string;
  bank_id: string;
  blood_group: string;
  units: number;
  expires_at: string;
  status: 'active' | 'collected' | 'expired' | 'cancelled';
  qr_token: string;
  created_at: string;
  blood_banks: {
    name: string;
    type: string;
    hospital: string;
    address: string;
    phone: string | null;
    lat: number;
    lng: number;
  } | null;
  requests: {
    patient_name: string;
    for_whom: string;
    purpose: string | null;
  } | null;
}

function CountdownPill({ expiresAt, status }: { expiresAt: string; status: string }) {
  const [secsLeft, setSecsLeft] = useState(0);

  useEffect(() => {
    if (status !== 'active') return;
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setSecsLeft(diff);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [expiresAt, status]);

  if (status !== 'active') {
    const badgeClass =
      status === 'collected'
        ? 'bg-emerald-100 text-emerald-800'
        : status === 'expired'
          ? 'bg-amber-100 text-amber-800'
          : 'bg-zinc-100 text-zinc-700';
    return (
      <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${badgeClass}`}>
        {status}
      </span>
    );
  }

  const mins = String(Math.floor(secsLeft / 60)).padStart(2, '0');
  const secs = String(secsLeft % 60).padStart(2, '0');
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
      <Clock className="h-3.5 w-3.5" />
      Hold Active · <span className="font-mono">{mins}:{secs}</span>
    </span>
  );
}

export function MyReservationsClient({ initialList }: { initialList: ReservationItem[] }) {
  const [items, setItems] = useState(initialList);
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    try {
      const res = await fetch('/api/reservations');
      const json = await res.json();
      if (res.ok && Array.isArray(json.reservations)) {
        setItems(json.reservations);
      }
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-zinc-600">
          Expired holds are automatically released back to blood bank stock. Blood is not sold;
          only processing fees apply.
        </p>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Status
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-200 bg-white p-8 text-center space-y-3">
          <p className="text-sm font-medium text-zinc-700">No reservations found for your account.</p>
          <Link
            href="/find-blood"
            className="inline-block rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
          >
            Find Blood &amp; Place a Hold →
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-4 rounded-3xl border border-red-100 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <CountdownPill expiresAt={item.expires_at} status={item.status} />
                  <h3 className="pt-1 text-base font-bold text-zinc-900">
                    {item.units} unit(s) of {item.blood_group}
                  </h3>
                  <p className="text-xs font-semibold text-zinc-700">
                    {item.blood_banks?.name ?? 'Mumbai Blood Bank'}
                  </p>
                  {item.requests && (
                    <p className="text-xs text-zinc-500">
                      Patient: <strong>{item.requests.patient_name}</strong> ·{' '}
                      {item.requests.purpose}
                    </p>
                  )}
                  {item.blood_banks && (
                    <div className="space-y-1 pt-1 text-xs text-zinc-500">
                      <p className="flex items-start gap-1">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 text-red-500 shrink-0" />
                        {item.blood_banks.address}
                      </p>
                      {item.blood_banks.phone && (
                        <p className="flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-zinc-400" />
                          {item.blood_banks.phone}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="shrink-0 rounded-2xl border border-zinc-200 bg-white p-2 text-center">
                  <QRCodeSVG
                    value={`LIFELINK|RES:${item.id}|TOKEN:${item.qr_token}|GROUP:${item.blood_group}|UNITS:${item.units}`}
                    size={96}
                  />
                  <div className="mt-1 font-mono text-[9px] text-zinc-500">
                    {item.id.slice(0, 8).toUpperCase()}
                  </div>
                </div>
              </div>

              {item.blood_banks && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs">
                  <span className="text-zinc-500">
                    Created {new Date(item.created_at).toLocaleString()}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {item.status === 'active' && (
                      <>
                        <Link
                          href={`/delivery/new/${item.id}`}
                          className="rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700"
                        >
                          Deliver to me / my family
                        </Link>
                        <Link
                          href={`/delivery/new/${item.id}?mode=emergency`}
                          className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700"
                        >
                          Emergency
                        </Link>
                      </>
                    )}
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${item.blood_banks.lat},${item.blood_banks.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      Directions
                    </a>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
