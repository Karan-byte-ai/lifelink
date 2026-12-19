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

export default function LiveDeliveryMap({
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
  const routeLineRef = useRef<L.Polyline | null>(null);

  const curLat = riderLat ?? pickupLat;
  const curLng = riderLng ?? pickupLng;
  const remainingKm = haversineDistanceKm(curLat, curLng, dropLat, dropLng);
  const etaMinutes = Math.max(1, Math.round(remainingKm * 3.2));

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [(pickupLat + dropLat) / 2, (pickupLng + dropLng) / 2],
      zoom: 12,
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

    L.marker([pickupLat, pickupLng], { icon: pickupIcon })
      .bindPopup(`<b>Pickup:</b> ${escapeHtml(pickupName)}`)
      .addTo(map);

    L.marker([dropLat, dropLng], { icon: dropIcon })
      .bindPopup(`<b>Drop:</b> ${escapeHtml(dropLabel)}`)
      .addTo(map);

    const line = L.polyline(
      [
        [curLat, curLng],
        [dropLat, dropLng],
      ],
      { color: '#dc2626', weight: 3, dashArray: '6, 6' }
    ).addTo(map);

    const riderMarker = L.marker([curLat, curLng], {
      icon: riderIcon,
      zIndexOffset: 1000,
    })
      .bindTooltip(`${riderName} (Live)`, { direction: 'top' })
      .addTo(map);

    const bounds = L.latLngBounds([
      [pickupLat, pickupLng],
      [dropLat, dropLng],
      [curLat, curLng],
    ]);
    map.fitBounds(bounds.pad(0.25));

    mapRef.current = map;
    riderMarkerRef.current = riderMarker;
    routeLineRef.current = line;

    return () => {
      map.remove();
      mapRef.current = null;
      riderMarkerRef.current = null;
      routeLineRef.current = null;
    };
  }, [pickupLat, pickupLng, dropLat, dropLng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (riderMarkerRef.current && routeLineRef.current) {
      riderMarkerRef.current.setLatLng([curLat, curLng]);
      routeLineRef.current.setLatLngs([
        [curLat, curLng],
        [dropLat, dropLng],
      ]);
    }
  }, [curLat, curLng, dropLat, dropLng]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Bank
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Rider (Live)
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Drop
          </span>
        </div>
        <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-bold text-red-700 ring-1 ring-red-200">
          {remainingKm.toFixed(1)} km left · ETA ~{etaMinutes} min
        </span>
      </div>
      <div ref={containerRef} className="z-0 h-64 w-full rounded-2xl border border-zinc-200" />
    </div>
  );
}
