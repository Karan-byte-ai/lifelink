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
  provider?: string;
  vehicleModel?: string;
  pickupLat: number;
  pickupLng: number;
  pickupName: string;
  dropLat: number;
  dropLng: number;
  dropLabel: string;
  riderLat: number | null;
  riderLng: number | null;
  riderName?: string;
  riderAssignedAt?: string | null;
  inTransitAt?: string | null;
  riderUpdatedAt?: string | null;
}

const LEG_DURATION_SEC = 50;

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

function isBikeDelivery(provider?: string, vehicleModel?: string): boolean {
  const hay = `${provider ?? ''} ${vehicleModel ?? ''}`.toLowerCase();
  return (
    hay.includes('rapido') ||
    hay.includes('activa') ||
    hay.includes('bike') ||
    hay.includes('scooter') ||
    hay.includes('moto') ||
    hay.includes('2-wheeler')
  );
}

function computeBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLon = toRad(lng2 - lng1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function buildVehicleMarkerHtml(kind: 'bike' | 'car', bearingDeg: number): string {
  // Subtle tilt/rotation toward direction of travel (-30 to +30 deg for side-profile readability, or full directional heading)
  const clampedTilt = Math.round(((bearingDeg + 180) % 360) - 180) * 0.25;
  const iconSvg =
    kind === 'bike'
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(${clampedTilt}deg);transition:transform 0.4s ease;">
           <circle cx="18.5" cy="17.5" r="3.5"/>
           <circle cx="5.5" cy="17.5" r="3.5"/>
           <circle cx="15" cy="5" r="1"/>
           <path d="M12 17.5V14l-3-3 4-3 2 3h2"/>
         </svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(${clampedTilt}deg);transition:transform 0.4s ease;">
           <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/>
           <circle cx="7" cy="17" r="2"/>
           <path d="M9 17h6"/>
           <circle cx="17" cy="17" r="2"/>
         </svg>`;

  return `
    <div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
      <span style="position:absolute;inset:2px;border-radius:50%;background:rgba(37,99,235,0.28);animation:ping 1.6s cubic-bezier(0,0,0.2,1) infinite;"></span>
      <div style="position:relative;width:32px;height:32px;border-radius:50%;background:#1d4ed8;border:2.5px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
        ${iconSvg}
      </div>
    </div>
  `.trim();
}

export default function LiveDeliveryMap({
  status,
  provider,
  vehicleModel,
  pickupLat,
  pickupLng,
  pickupName,
  dropLat,
  dropLng,
  dropLabel,
  riderLat,
  riderLng,
  riderName = 'Rider',
  riderAssignedAt,
  inTransitAt,
  riderUpdatedAt,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const plannedLineRef = useRef<L.Polyline | null>(null);
  const completedLineRef = useRef<L.Polyline | null>(null);
  const [clockTick, setClockTick] = useState(0);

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

  // Consistent Mumbai approach start point anchored near the Blood Bank
  const approachOrigin: [number, number] = [
    safePickupLat - 0.016,
    safePickupLng - 0.013,
  ];

  const vehicleKind: 'bike' | 'car' = isBikeDelivery(provider, vehicleModel) ? 'bike' : 'car';

  // Compute time-based progression so every refresh advances the vehicle closer
  const computeTargetPos = (): [number, number] => {
    if (status === 'delivered') return [safeDropLat, safeDropLng];
    if (status === 'picked_up') return [safePickupLat, safePickupLng];

    // If real GPS was pushed recently (within 20s), honor real GPS position
    if (
      riderUpdatedAt &&
      isInMumbai(riderLat, riderLng) &&
      Date.now() - new Date(riderUpdatedAt).getTime() < 20_000
    ) {
      return [riderLat!, riderLng!];
    }

    if (isBeforePickup) {
      const startMs = riderAssignedAt ? new Date(riderAssignedAt).getTime() : Date.now() - 8000;
      const elapsedSec = Math.max(2, (Date.now() - startMs) / 1000);
      const progress = Math.min(0.95, Math.max(0.08, elapsedSec / LEG_DURATION_SEC));
      return [
        approachOrigin[0] + (safePickupLat - approachOrigin[0]) * progress,
        approachOrigin[1] + (safePickupLng - approachOrigin[1]) * progress,
      ];
    }

    // Leg 2: in_transit along Blood Bank -> Patient Drop
    const startMs = inTransitAt ? new Date(inTransitAt).getTime() : Date.now() - 5000;
    const elapsedSec = Math.max(2, (Date.now() - startMs) / 1000);
    const progress = Math.min(0.95, Math.max(0.05, elapsedSec / LEG_DURATION_SEC));
    return [
      safePickupLat + (safeDropLat - safePickupLat) * progress,
      safePickupLng + (safeDropLng - safePickupLng) * progress,
    ];
  };

  const [targetLat, targetLng] = computeTargetPos();
  const displayedPosRef = useRef<[number, number]>([targetLat, targetLng]);
  const animFrameRef = useRef<number | null>(null);

  const [liveDistanceKm, setLiveDistanceKm] = useState<number>(() =>
    status === 'delivered'
      ? 0
      : status === 'picked_up'
        ? haversineDistanceKm(safePickupLat, safePickupLng, safeDropLat, safeDropLng)
        : haversineDistanceKm(
            targetLat,
            targetLng,
            isBeforePickup ? safePickupLat : safeDropLat,
            isBeforePickup ? safePickupLng : safeDropLng
          )
  );

  // Advance smooth 1-second time-based progression while tab is open
  useEffect(() => {
    if (status === 'delivered' || status === 'picked_up') return;
    const id = setInterval(() => {
      setClockTick((t) => t + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [status]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [(safePickupLat + safeDropLat) / 2, (safePickupLng + safeDropLng) / 2],
      zoom: 13,
      minZoom: 11,
      maxZoom: 17,
      zoomControl: true,
    });

    // Free, no-key Leaflet tile layers: Street Map (default) + Esri Satellite View
    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const satelliteLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19,
      }
    );

    L.control
      .layers(
        {
          'Street Map': streetLayer,
          'Satellite View': satelliteLayer,
        },
        undefined,
        { position: 'topright' }
      )
      .addTo(map);

    // Subtle markers for all Mumbai Blood Banks from /api/banks
    const otherBanksGroup = L.layerGroup().addTo(map);
    fetch('/api/banks')
      .then((res) => res.json())
      .then((json) => {
        if (!mapRef.current || !Array.isArray(json?.banks)) return;
        for (const bank of json.banks) {
          if (
            typeof bank.lat !== 'number' ||
            typeof bank.lng !== 'number' ||
            (Math.abs(bank.lat - safePickupLat) < 0.0005 &&
              Math.abs(bank.lng - safePickupLng) < 0.0005)
          ) {
            continue;
          }
          const isGov = bank.type === 'gov';
          const dot = L.circleMarker([bank.lat, bank.lng], {
            radius: 5,
            color: '#ffffff',
            weight: 1.5,
            fillColor: isGov ? '#059669' : '#0284c7',
            fillOpacity: 0.78,
          });
          const typeLabel = isGov ? 'Government Blood Bank' : 'Private Blood Bank';
          dot.bindTooltip(`${bank.name} (${isGov ? 'Gov' : 'Private'})`, { direction: 'top' });
          dot.bindPopup(
            `<div style="font-family:system-ui,sans-serif;font-size:12px;">
              <b>${escapeHtml(bank.name)}</b><br/>
              <span style="color:#52525b;">${typeLabel}</span>
            </div>`
          );
          dot.addTo(otherBanksGroup);
        }
      })
      .catch(() => {
        // ignore background bank marker fetch errors
      });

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

    const initBearing = isBeforePickup
      ? computeBearingDeg(approachOrigin[0], approachOrigin[1], safePickupLat, safePickupLng)
      : computeBearingDeg(safePickupLat, safePickupLng, safeDropLat, safeDropLng);

    const riderIcon = L.divIcon({
      html: buildVehicleMarkerHtml(vehicleKind, initBearing),
      iconSize: [44, 44],
      iconAnchor: [22, 22],
      className: 'lifelink-rider-vehicle-pin',
    });

    L.marker([safePickupLat, safePickupLng], { icon: pickupIcon })
      .bindPopup(`<b>Blood Bank:</b> ${escapeHtml(pickupName)}`)
      .addTo(map);

    L.marker([safeDropLat, safeDropLng], { icon: dropIcon })
      .bindPopup(`<b>Patient Drop:</b> ${escapeHtml(dropLabel)}`)
      .addTo(map);

    const plannedLine = L.polyline(
      [
        approachOrigin,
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

    const completedLine = L.polyline([], {
      color: '#16a34a',
      weight: 5,
      opacity: 0.95,
    }).addTo(map);

    const riderMarker = L.marker(displayedPosRef.current, {
      icon: riderIcon,
      zIndexOffset: 1000,
    })
      .bindTooltip(`${riderName} (${vehicleKind === 'bike' ? 'Bike' : 'Cab'})`, {
        direction: 'top',
      })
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

  // Smoothly animate marker & completed green route every second / on stage change
  useEffect(() => {
    const map = mapRef.current;
    const riderMarker = riderMarkerRef.current;
    const plannedLine = plannedLineRef.current;
    const completedLine = completedLineRef.current;
    if (!map || !riderMarker || !plannedLine || !completedLine) return;

    const bearing = isBeforePickup
      ? computeBearingDeg(approachOrigin[0], approachOrigin[1], safePickupLat, safePickupLng)
      : computeBearingDeg(safePickupLat, safePickupLng, safeDropLat, safeDropLng);

    riderMarker.setIcon(
      L.divIcon({
        html: buildVehicleMarkerHtml(vehicleKind, bearing),
        iconSize: [44, 44],
        iconAnchor: [22, 22],
        className: 'lifelink-rider-vehicle-pin',
      })
    );

    plannedLine.setLatLngs([
      approachOrigin,
      [safePickupLat, safePickupLng],
      [safeDropLat, safeDropLng],
    ]);

    const startPos = displayedPosRef.current;
    const endPos: [number, number] = [targetLat, targetLng];
    const startTime = performance.now();
    const durationMs = 750;

    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);

    const updateLinesAt = (pos: [number, number]) => {
      riderMarker.setLatLng(pos);

      if (status === 'delivered') {
        completedLine.setLatLngs([
          approachOrigin,
          [safePickupLat, safePickupLng],
          [safeDropLat, safeDropLng],
        ]);
        setLiveDistanceKm(0);
      } else if (status === 'picked_up') {
        completedLine.setLatLngs([approachOrigin, [safePickupLat, safePickupLng]]);
        setLiveDistanceKm(
          haversineDistanceKm(safePickupLat, safePickupLng, safeDropLat, safeDropLng)
        );
      } else if (isBeforePickup) {
        completedLine.setLatLngs([approachOrigin, pos]);
        setLiveDistanceKm(haversineDistanceKm(pos[0], pos[1], safePickupLat, safePickupLng));
      } else {
        completedLine.setLatLngs([approachOrigin, [safePickupLat, safePickupLng], pos]);
        setLiveDistanceKm(haversineDistanceKm(pos[0], pos[1], safeDropLat, safeDropLng));
      }
    };

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const lat = startPos[0] + (endPos[0] - startPos[0]) * eased;
      const lng = startPos[1] + (endPos[1] - startPos[1]) * eased;
      const current: [number, number] = [lat, lng];
      displayedPosRef.current = current;
      updateLinesAt(current);

      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(tick);
      }
    };

    animFrameRef.current = requestAnimationFrame(tick);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [
    clockTick,
    targetLat,
    targetLng,
    status,
    vehicleKind,
    isBeforePickup,
    safePickupLat,
    safePickupLng,
    safeDropLat,
    safeDropLng,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fit bounds on status transitions (e.g. picked_up / delivered)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = L.latLngBounds([
      [safePickupLat, safePickupLng],
      [safeDropLat, safeDropLng],
      [targetLat, targetLng],
    ]);
    map.fitBounds(bounds, { padding: [42, 42], maxZoom: 15 });
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const etaMinutes = status === 'delivered' ? 0 : Math.max(1, Math.round(liveDistanceKm * 3.2));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Blood Bank
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-700" />{' '}
            {vehicleKind === 'bike' ? 'Bike' : 'Cab'} (Live)
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Completed Route
          </span>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 font-bold ring-1 ${
            status === 'delivered'
              ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
              : status === 'picked_up'
                ? 'bg-amber-50 text-amber-800 ring-amber-200'
                : 'bg-red-50 text-red-700 ring-red-200'
          }`}
        >
          {status === 'delivered'
            ? '0.0 km left · Arrived at Drop'
            : status === 'picked_up'
              ? `Blood Bank Arrived · ${liveDistanceKm.toFixed(1)} km to Drop`
              : `${liveDistanceKm.toFixed(1)} km to ${isBeforePickup ? 'Bank' : 'Drop'} · ETA ~${etaMinutes} min`}
        </span>
      </div>
      <div ref={containerRef} className="z-0 h-64 w-full rounded-2xl border border-zinc-200" />
    </div>
  );
}
