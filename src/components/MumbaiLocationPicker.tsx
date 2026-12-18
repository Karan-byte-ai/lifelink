'use client';

import { useEffect, useRef, useState } from 'react';
import { Crosshair, MapPin, Navigation } from 'lucide-react';

export interface MumbaiSpot {
  label: string;
  lat: number;
  lng: number;
}

export const MUMBAI_HUBS: MumbaiSpot[] = [
  { label: 'Parel, Mumbai', lat: 19.0022, lng: 72.8415 },
  { label: 'Dadar East, Mumbai', lat: 19.0178, lng: 72.8478 },
  { label: 'Bandra West, Mumbai', lat: 19.0548, lng: 72.8286 },
  { label: 'Sion, Mumbai', lat: 19.0383, lng: 72.8602 },
  { label: 'Byculla, Mumbai', lat: 18.9756, lng: 72.8337 },
  { label: 'Fort / CSMT, Mumbai', lat: 18.9408, lng: 72.8355 },
  { label: 'Andheri West, Mumbai', lat: 19.1312, lng: 72.8269 },
  { label: 'Andheri East, Mumbai', lat: 19.1181, lng: 72.8781 },
  { label: 'Powai, Mumbai', lat: 19.1211, lng: 72.9167 },
  { label: 'Ghatkopar East, Mumbai', lat: 19.0785, lng: 72.9056 },
  { label: 'Kandivali West, Mumbai', lat: 19.2054, lng: 72.8473 },
  { label: 'Mulund West, Mumbai', lat: 19.1627, lng: 72.9422 },
];

interface Props {
  lat: number;
  lng: number;
  area: string;
  onChange: (next: { lat: number; lng: number; area: string }) => void;
  label?: string;
}

declare global {
  interface Window {
    google?: {
      maps?: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
          addListener: (evt: string, cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void) => void;
          panTo: (pos: { lat: number; lng: number }) => void;
        };
        Marker: new (opts: Record<string, unknown>) => {
          setPosition: (pos: { lat: number; lng: number }) => void;
          addListener: (evt: string, cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void) => void;
        };
      };
    };
  }
}

function nearestMumbaiArea(lat: number, lng: number): string {
  let best = MUMBAI_HUBS[0];
  let bestDist = Infinity;
  for (const hub of MUMBAI_HUBS) {
    const d = Math.hypot(hub.lat - lat, hub.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      best = hub;
    }
  }
  return `Near ${best.label}`;
}

export function MumbaiLocationPicker({
  lat,
  lng,
  area,
  onChange,
  label = 'Location Pin (Mumbai)',
}: Props) {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [mapsReady, setMapsReady] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<{ setPosition: (pos: { lat: number; lng: number }) => void } | null>(null);
  const mapObjRef = useRef<{ panTo: (pos: { lat: number; lng: number }) => void } | null>(null);

  const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const hasRealMapsKey = Boolean(mapsKey && !mapsKey.includes('your-'));

  useEffect(() => {
    if (!hasRealMapsKey || !mapContainerRef.current) return;

    const initMap = () => {
      if (!window.google?.maps || !mapContainerRef.current) return;
      const map = new window.google.maps.Map(mapContainerRef.current, {
        center: { lat, lng },
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false,
      });
      const marker = new window.google.maps.Marker({
        position: { lat, lng },
        map,
        draggable: true,
        title: 'Selected Mumbai Location',
      });
      mapObjRef.current = map;
      markerRef.current = marker;

      map.addListener('click', (e) => {
        if (!e.latLng) return;
        const nLat = Number(e.latLng.lat().toFixed(5));
        const nLng = Number(e.latLng.lng().toFixed(5));
        marker.setPosition({ lat: nLat, lng: nLng });
        onChange({ lat: nLat, lng: nLng, area: nearestMumbaiArea(nLat, nLng) });
      });

      marker.addListener('dragend', (e) => {
        if (!e.latLng) return;
        const nLat = Number(e.latLng.lat().toFixed(5));
        const nLng = Number(e.latLng.lng().toFixed(5));
        onChange({ lat: nLat, lng: nLng, area: nearestMumbaiArea(nLat, nLng) });
      });

      setMapsReady(true);
    };

    if (window.google?.maps) {
      initMap();
      return;
    }

    const existingScript = document.getElementById('google-maps-sdk');
    if (existingScript) {
      existingScript.addEventListener('load', initMap);
      return () => existingScript.removeEventListener('load', initMap);
    }

    const script = document.createElement('script');
    script.id = 'google-maps-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${mapsKey}`;
    script.async = true;
    script.onload = initMap;
    document.head.appendChild(script);
  }, [hasRealMapsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (markerRef.current && mapObjRef.current) {
      markerRef.current.setPosition({ lat, lng });
      mapObjRef.current.panTo({ lat, lng });
    }
  }, [lat, lng]);

  function handleUseMyLocation() {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported in this browser.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const rawLat = pos.coords.latitude;
        const rawLng = pos.coords.longitude;
        // Clamp or warn if outside Mumbai metro bounds
        if (rawLat < 18.85 || rawLat > 19.35 || rawLng < 72.72 || rawLng > 73.05) {
          setGpsError(
            'Your GPS coordinates appear outside Mumbai; pinned to Mumbai Centre (19.0760, 72.8777). You can drag the pin or pick a locality.'
          );
          onChange({ lat: 19.076, lng: 72.8777, area: 'Mumbai Centre (BKC / Kurla West)' });
        } else {
          const nLat = Number(rawLat.toFixed(5));
          const nLng = Number(rawLng.toFixed(5));
          onChange({ lat: nLat, lng: nLng, area: nearestMumbaiArea(nLat, nLng) });
        }
        setGpsLoading(false);
      },
      (err) => {
        setGpsError(err.message || 'Could not detect GPS location.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  return (
    <div className="space-y-2.5 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-sm font-semibold text-zinc-800">
          <MapPin className="h-4 w-4 text-red-600" />
          {label}
        </label>
        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={gpsLoading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-60"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {gpsLoading ? 'Detecting GPS...' : 'Use my location'}
        </button>
      </div>

      {gpsError && (
        <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 ring-1 ring-amber-200">
          {gpsError}
        </p>
      )}

      {hasRealMapsKey ? (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <div ref={mapContainerRef} className="h-56 w-full" />
          {!mapsReady && (
            <div className="px-3 py-2 text-xs text-zinc-500">Loading Google Map...</div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-red-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-600">
            <span className="font-medium flex items-center gap-1">
              <Navigation className="h-3.5 w-3.5 text-red-500" />
              Select Mumbai Locality Pin
            </span>
            <span className="text-[11px] text-zinc-400">
              (Add NEXT_PUBLIC_GOOGLE_MAPS_API_KEY for interactive map tiles)
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MUMBAI_HUBS.map((hub) => {
              const active = area === hub.label;
              return (
                <button
                  key={hub.label}
                  type="button"
                  onClick={() => onChange({ lat: hub.lat, lng: hub.lng, area: hub.label })}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-red-50 hover:text-red-700'
                  }`}
                >
                  {hub.label.replace(', Mumbai', '')}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-zinc-500">
            Approximate Area (publicly visible, exact address stays private)
          </label>
          <input
            type="text"
            value={area}
            onChange={(e) => onChange({ lat, lng, area: e.target.value })}
            placeholder="e.g., Dadar East, Mumbai"
            className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-red-400"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-500">Pin Coordinates</label>
          <div className="mt-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-mono text-zinc-600">
            {lat.toFixed(4)}, {lng.toFixed(4)}
          </div>
        </div>
      </div>
    </div>
  );
}
