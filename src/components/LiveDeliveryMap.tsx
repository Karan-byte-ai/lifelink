'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MAP_PIN_COLORS,
  buildTeardropPinSvg,
  buildUserLocationHtml,
  escapeHtml,
} from '@/lib/map-markers';
import { haversineDistanceKm } from '@/lib/blood';

interface Props {
  status: string;
  pickupLat: number;
  pickupLng: number;
  pickupName: string;
  dropLat: number;
  dropLng: number;
  dropLabel: string;
  riderLat: number | null;
  riderLng: number | null;
  riderName?: string;
}

function isInMumbai(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    lat >= 18.85 &&
    lat <= 19.35 &&
    lng >= 72.7 &&
    lng <= 73.05
  );
}

export default function LiveDeliveryMap({
  status,
  pickupLat,
  pickupLng,
  pickupName,
  dropLat,
  dropLng,
  dropLabel,
  riderLat,
  riderLng,
  riderName = 'Rider',
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const primaryLineRef = useRef<L.Polyline | null>(null);
  const secondaryLineRef = useRef<L.Polyline | null>(null);

  const safePickupLat = isInMumbai(pickupLat, pickupLng) ? pickupLat : 19.0022;
  const safePickupLng = isInMumbai(pickupLat, pickupLng) ? pickupLng : 72.8415;
  const safeDropLat = isInMumbai(dropLat, dropLng) ? dropLat : 19.076;
  const safeDropLng = isInMumbai(dropLat, dropLng) ? dropLng : 72.8777;

  const curLat = isInMumbai(riderLat, riderLng) ? riderLat! : safePickupLat;
  const curLng = isInMumbai(riderLat, riderLng) ? riderLng! : safePickupLng;

  const isBeforePickup = [
    'reserved',
    'pending_bank_approval',
    'approved',
    'rider_assigned',
    'rider_accepted',
    'training_completed',
  ].includes(status);

  const targetLat = isBeforePickup ? safePickupLat : safeDropLat;
  const targetLng = isBeforePickup ? safePickupLng : safeDropLng;
  const remainingKm = haversineDistanceKm(curLat, curLng, targetLat, targetLng);
  const etaMinutes = status === 'delivered' ? 0 : Math.max(1, Math.round(remainingKm * 3.2));

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [(safePickupLat + safeDropLat) / 2, (safePickupLng + safeDropLng) / 2],
      zoom: 13,
      minZoom: 11,
      maxZoom: 17,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const pickupIcon = L.divIcon({
      html: buildTeardropPinSvg(MAP_PIN_COLORS.none, 'hospital'),
      iconSize: [30, 42],
      iconAnchor: [15, 42],
      className: 'lifelink-pickup-pin',
    });

    const dropIcon = L.divIcon({
      html: buildTeardropPinSvg(MAP_PIN_COLORS.exact, 'camp'),
      iconSize: [30, 42],
      iconAnchor: [15, 42],
      className: 'lifelink-drop-pin',
    });

    const riderIcon = L.divIcon({
      html: buildUserLocationHtml(),
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      className: 'lifelink-rider-live-pin',
    });

    L.marker([safePickupLat, safePickupLng], { icon: pickupIcon })
      .bindPopup(`<b>Blood Bank:</b> ${escapeHtml(pickupName)}`)
      .addTo(map);

    L.marker([safeDropLat, safeDropLng], { icon: dropIcon })
      .bindPopup(`<b>Patient Drop:</b> ${escapeHtml(dropLabel)}`)
      .addTo(map);

    const primaryLine = L.polyline([], {
      color: isBeforePickup ? '#2563eb' : '#16a34a',
      weight: 4,
      dashArray: isBeforePickup ? '7, 7' : undefined,
    }).addTo(map);

    const secondaryLine = L.polyline([], {
      color: '#94a3b8',
      weight: 2,
      dashArray: '4, 6',
    }).addTo(map);

    const riderMarker = L.marker([curLat, curLng], {
      icon: riderIcon,
      zIndexOffset: 1000,
    })
      .bindTooltip(`${riderName} (Live)`, { direction: 'top' })
      .addTo(map);

    const bounds = L.latLngBounds([
      [safePickupLat, safePickupLng],
      [safeDropLat, safeDropLng],
      [curLat, curLng],
    ]);
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });

    mapRef.current = map;
    riderMarkerRef.current = riderMarker;
    primaryLineRef.current = primaryLine;
    secondaryLineRef.current = secondaryLine;

    return () => {
      map.remove();
      mapRef.current = null;
      riderMarkerRef.current = null;
      primaryLineRef.current = null;
      secondaryLineRef.current = null;
    };
  }, [safePickupLat, safePickupLng, safeDropLat, safeDropLng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    const riderMarker = riderMarkerRef.current;
    const primaryLine = primaryLineRef.current;
    const secondaryLine = secondaryLineRef.current;
    if (!map || !riderMarker || !primaryLine || !secondaryLine) return;

    riderMarker.setLatLng([curLat, curLng]);

    if (isBeforePickup) {
      // Dashed blue line from Rider -> Blood Bank
      primaryLine.setStyle({ color: '#2563eb', weight: 4, dashArray: '7, 7' });
      primaryLine.setLatLngs([
        [curLat, curLng],
        [safePickupLat, safePickupLng],
      ]);
      secondaryLine.setLatLngs([
        [safePickupLat, safePickupLng],
        [safeDropLat, safeDropLng],
      ]);
    } else {
      // Solid green/blue line from Blood Bank -> Rider -> Patient Drop
      primaryLine.setStyle({ color: '#16a34a', weight: 4, dashArray: undefined });
      primaryLine.setLatLngs([
        [safePickupLat, safePickupLng],
        [curLat, curLng],
        [safeDropLat, safeDropLng],
      ]);
      secondaryLine.setLatLngs([]);
    }

    const bounds = L.latLngBounds([
      [safePickupLat, safePickupLng],
      [safeDropLat, safeDropLng],
      [curLat, curLng],
    ]);
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  }, [curLat, curLng, safePickupLat, safePickupLng, safeDropLat, safeDropLng, isBeforePickup]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Blood Bank
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Rider (Live)
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Drop
          </span>
        </div>
        <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-bold text-red-700 ring-1 ring-red-200">
          {status === 'delivered'
            ? 'Arrived at Drop'
            : `${remainingKm.toFixed(1)} km to ${isBeforePickup ? 'Bank' : 'Patient'} · ETA ~${etaMinutes} min`}
        </span>
      </div>
      <div ref={containerRef} className="z-0 h-64 w-full rounded-2xl border border-zinc-200" />
    </div>
  );
}
