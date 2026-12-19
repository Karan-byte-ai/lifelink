'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MAP_PIN_COLORS,
  buildTeardropPinSvg,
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

function buildBikeRiderHtml(): string {
  return `
    <div style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(37,99,235,0.22);">
      <div style="width:26px;height:26px;border-radius:50%;background:#1d4ed8;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="18.5" cy="17.5" r="3.5"/>
          <circle cx="5.5" cy="17.5" r="3.5"/>
          <circle cx="15" cy="5" r="1"/>
          <path d="M12 17.5V14l-3-3 4-3 2 3h2"/>
        </svg>
      </div>
    </div>
  `.trim();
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
  const plannedLineRef = useRef<L.Polyline | null>(null);
  const completedLineRef = useRef<L.Polyline | null>(null);

  const safePickupLat = isInMumbai(pickupLat, pickupLng) ? pickupLat : 19.0022;
  const safePickupLng = isInMumbai(pickupLat, pickupLng) ? pickupLng : 72.8415;
  const safeDropLat = isInMumbai(dropLat, dropLng) ? dropLat : 19.076;
  const safeDropLng = isInMumbai(dropLat, dropLng) ? dropLng : 72.8777;

  const isBeforePickup = [
    'reserved',
    'pending_bank_approval',
    'approved',
    'rider_assigned',
    'rider_accepted',
    'training_completed',
  ].includes(status);

  // Determine target coordinates for the rider icon based on stage
  const rawRiderLat = isInMumbai(riderLat, riderLng) ? riderLat! : safePickupLat - 0.015;
  const rawRiderLng = isInMumbai(riderLat, riderLng) ? riderLng! : safePickupLng - 0.012;

  const targetLat =
    status === 'delivered'
      ? safeDropLat
      : status === 'picked_up'
        ? safePickupLat
        : rawRiderLat;
  const targetLng =
    status === 'delivered'
      ? safeDropLng
      : status === 'picked_up'
        ? safePickupLng
        : rawRiderLng;

  // Remember the initial rider approach point so the completed green trail stays anchored
  const approachOriginRef = useRef<[number, number]>([rawRiderLat, rawRiderLng]);
  const displayedPosRef = useRef<[number, number]>([targetLat, targetLng]);
  const animFrameRef = useRef<number | null>(null);

  const [liveDistanceKm, setLiveDistanceKm] = useState<number>(() =>
    status === 'delivered'
      ? 0
      : haversineDistanceKm(
          targetLat,
          targetLng,
          isBeforePickup ? safePickupLat : safeDropLat,
          isBeforePickup ? safePickupLng : safeDropLng
        )
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [(safePickupLat + safeDropLat) / 2, (safePickupLng + safeDropLng) / 2],
      zoom: 13,
      minZoom: 11,
      maxZoom: 17,
      zoomControl: true,
    });

    // Clean, modern CartoDB Voyager tiles so roads & route lines pop clearly
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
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
      html: buildBikeRiderHtml(),
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      className: 'lifelink-rider-bike-pin',
    });

    L.marker([safePickupLat, safePickupLng], { icon: pickupIcon })
      .bindPopup(`<b>Blood Bank:</b> ${escapeHtml(pickupName)}`)
      .addTo(map);

    L.marker([safeDropLat, safeDropLng], { icon: dropIcon })
      .bindPopup(`<b>Patient Drop:</b> ${escapeHtml(dropLabel)}`)
      .addTo(map);

    // 1. Subtle dashed planned route
    const plannedLine = L.polyline(
      [
        approachOriginRef.current,
        [safePickupLat, safePickupLng],
        [safeDropLat, safeDropLng],
      ],
      {
        color: '#94a3b8',
        weight: 4,
        dashArray: '6, 8',
        opacity: 0.75,
      }
    ).addTo(map);

    // 2. Solid emerald green completed progress line
    const completedLine = L.polyline([], {
      color: '#16a34a',
      weight: 5,
      opacity: 0.95,
    }).addTo(map);

    const riderMarker = L.marker(displayedPosRef.current, {
      icon: riderIcon,
      zIndexOffset: 1000,
    })
      .bindTooltip(`${riderName} (Live)`, { direction: 'top' })
      .addTo(map);

    const bounds = L.latLngBounds([
      [safePickupLat, safePickupLng],
      [safeDropLat, safeDropLng],
      displayedPosRef.current,
    ]);
    map.fitBounds(bounds, { padding: [42, 42], maxZoom: 15 });

    mapRef.current = map;
    riderMarkerRef.current = riderMarker;
    plannedLineRef.current = plannedLine;
    completedLineRef.current = completedLine;

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      map.remove();
      mapRef.current = null;
      riderMarkerRef.current = null;
      plannedLineRef.current = null;
      completedLineRef.current = null;
    };
  }, [safePickupLat, safePickupLng, safeDropLat, safeDropLng]); // eslint-disable-line react-hooks/exhaustive-deps

  // Smoothly glide the bike marker along the route using requestAnimationFrame
  useEffect(() => {
    const map = mapRef.current;
    const riderMarker = riderMarkerRef.current;
    const plannedLine = plannedLineRef.current;
    const completedLine = completedLineRef.current;
    if (!map || !riderMarker || !plannedLine || !completedLine) return;

    plannedLine.setLatLngs([
      approachOriginRef.current,
      [safePickupLat, safePickupLng],
      [safeDropLat, safeDropLng],
    ]);

    const startPos = displayedPosRef.current;
    const endPos: [number, number] = [targetLat, targetLng];
    const startTime = performance.now();
    const durationMs = 850;

    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);

    const updateLinesAt = (pos: [number, number]) => {
      riderMarker.setLatLng(pos);

      if (status === 'delivered') {
        completedLine.setLatLngs([
          approachOriginRef.current,
          [safePickupLat, safePickupLng],
          [safeDropLat, safeDropLng],
        ]);
        setLiveDistanceKm(0);
      } else if (status === 'picked_up') {
        completedLine.setLatLngs([
          approachOriginRef.current,
          [safePickupLat, safePickupLng],
        ]);
        setLiveDistanceKm(
          haversineDistanceKm(safePickupLat, safePickupLng, safeDropLat, safeDropLng)
        );
      } else if (isBeforePickup) {
        completedLine.setLatLngs([approachOriginRef.current, pos]);
        setLiveDistanceKm(
          haversineDistanceKm(pos[0], pos[1], safePickupLat, safePickupLng)
        );
      } else {
        // in_transit: Bank -> Rider (growing solid green)
        completedLine.setLatLngs([
          approachOriginRef.current,
          [safePickupLat, safePickupLng],
          pos,
        ]);
        setLiveDistanceKm(
          haversineDistanceKm(pos[0], pos[1], safeDropLat, safeDropLng)
        );
      }
    };

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for natural vehicle glide
      const eased = 1 - Math.pow(1 - t, 3);
      const lat = startPos[0] + (endPos[0] - startPos[0]) * eased;
      const lng = startPos[1] + (endPos[1] - startPos[1]) * eased;
      const current: [number, number] = [lat, lng];
      displayedPosRef.current = current;
      updateLinesAt(current);

      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(tick);
      } else {
        const bounds = L.latLngBounds([
          [safePickupLat, safePickupLng],
          [safeDropLat, safeDropLng],
          endPos,
        ]);
        map.fitBounds(bounds, { padding: [42, 42], maxZoom: 15 });
      }
    };

    animFrameRef.current = requestAnimationFrame(tick);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [
    targetLat,
    targetLng,
    status,
    isBeforePickup,
    safePickupLat,
    safePickupLng,
    safeDropLat,
    safeDropLng,
  ]);

  const etaMinutes = status === 'delivered' ? 0 : Math.max(1, Math.round(liveDistanceKm * 3.2));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Blood Bank
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-700" /> Rider
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Completed Route
          </span>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 font-bold ring-1 ${
            status === 'delivered'
              ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
              : 'bg-red-50 text-red-700 ring-red-200'
          }`}
        >
          {status === 'delivered'
            ? '0.0 km · Arrived'
            : status === 'picked_up'
              ? `At Bank · ${liveDistanceKm.toFixed(1)} km to Drop`
              : `${liveDistanceKm.toFixed(1)} km to ${isBeforePickup ? 'Bank' : 'Drop'} · ETA ~${etaMinutes} min`}
        </span>
      </div>
      <div ref={containerRef} className="z-0 h-64 w-full rounded-2xl border border-zinc-200" />
    </div>
  );
}
