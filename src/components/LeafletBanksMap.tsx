'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MAP_PIN_COLORS,
  buildBankPopupHtml,
  buildTeardropPinSvg,
  buildUserLocationHtml,
} from '@/lib/map-markers';
import type { BankWithStock, BloodGroup } from '@/types/database';

interface Props {
  patientLat: number;
  patientLng: number;
  requestedGroup: BloodGroup;
  alternativeGroups: BloodGroup[];
  banks: BankWithStock[];
  selectedBankId: string | null;
  onSelectBank: (bankId: string) => void;
  onPatientPinChange?: (lat: number, lng: number) => void;
}

export default function LeafletBanksMap({
  patientLat,
  patientLng,
  requestedGroup,
  alternativeGroups,
  banks,
  selectedBankId,
  onSelectBank,
  onPatientPinChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);

  const getTier = (bank: BankWithStock): 'exact' | 'alt' | 'none' => {
    if ((bank.stock[requestedGroup]?.units ?? 0) > 0) return 'exact';
    if (alternativeGroups.some((g) => (bank.stock[g]?.units ?? 0) > 0)) return 'alt';
    return 'none';
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [patientLat, patientLng],
      zoom: 12,
      zoomControl: true,
    });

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

    const layerGroup = L.layerGroup().addTo(map);
    const userIcon = L.divIcon({
      html: buildUserLocationHtml(),
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      className: 'lifelink-user-pin',
    });

    const userMarker = L.marker([patientLat, patientLng], {
      icon: userIcon,
      draggable: Boolean(onPatientPinChange),
      zIndexOffset: 1000,
    })
      .bindTooltip('Your Location (drag to move)', { direction: 'top' })
      .addTo(map);

    if (onPatientPinChange) {
      userMarker.on('dragend', () => {
        const pos = userMarker.getLatLng();
        onPatientPinChange(Number(pos.lat.toFixed(5)), Number(pos.lng.toFixed(5)));
      });
    }

    mapRef.current = map;
    layerGroupRef.current = layerGroup;
    userMarkerRef.current = userMarker;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      userMarkerRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Update user marker & pan when patient coordinates change
  useEffect(() => {
    if (userMarkerRef.current && mapRef.current) {
      userMarkerRef.current.setLatLng([patientLat, patientLng]);
      mapRef.current.panTo([patientLat, patientLng], { animate: true });
    }
  }, [patientLat, patientLng]);

  // Re-render all blood bank markers when banks, requestedGroup, or selection changes
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    banks.forEach((bank) => {
      const tier = getTier(bank);
      const color = MAP_PIN_COLORS[tier];
      const isSelected = bank.id === selectedBankId;

      const icon = L.divIcon({
        html: buildTeardropPinSvg(color, 'hospital'),
        iconSize: [30, 42],
        iconAnchor: [15, 42],
        popupAnchor: [0, -36],
        className: isSelected ? 'lifelink-bank-pin ring-2 ring-red-400 rounded-full' : 'lifelink-bank-pin',
      });

      const marker = L.marker([bank.lat, bank.lng], {
        icon,
        zIndexOffset: isSelected ? 500 : 100,
      });

      marker.bindTooltip(`${bank.name} (${bank.stock[requestedGroup]?.units ?? 0}u ${requestedGroup})`, {
        direction: 'top',
        offset: [0, -34],
      });

      marker.bindPopup(buildBankPopupHtml(bank, requestedGroup, patientLat, patientLng), {
        maxWidth: 280,
      });

      marker.on('click', () => {
        onSelectBank(bank.id);
      });

      marker.addTo(group);
    });
  }, [banks, requestedGroup, alternativeGroups, selectedBankId, patientLat, patientLng]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={containerRef} className="h-80 w-full rounded-2xl border border-zinc-200 z-0" />;
}
