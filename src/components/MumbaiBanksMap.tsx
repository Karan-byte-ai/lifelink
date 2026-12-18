'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import type { BankWithStock, BloodGroup } from '@/types/database';
import { getAlternativeGroups } from '@/lib/blood';
import {
  MAP_PIN_COLORS,
  buildBankPopupHtml,
  buildTeardropDataUrl,
} from '@/lib/map-markers';

const LeafletBanksMap = dynamic(() => import('@/components/LeafletBanksMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 w-full items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-xs text-zinc-500">
      Loading interactive Mumbai map...
    </div>
  ),
});

interface Props {
  patientLat: number;
  patientLng: number;
  requestedGroup: BloodGroup;
  banks: BankWithStock[];
  selectedBankId: string | null;
  onSelectBank: (bankId: string) => void;
  onPatientPinChange?: (lat: number, lng: number) => void;
}

export function MumbaiBanksMap({
  patientLat,
  patientLng,
  requestedGroup,
  banks,
  selectedBankId,
  onSelectBank,
  onPatientPinChange,
}: Props) {
  const googleMapRef = useRef<HTMLDivElement | null>(null);
  const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const hasRealMapsKey = Boolean(mapsKey && !mapsKey.includes('your-'));
  const altGroups = useMemo(() => getAlternativeGroups(requestedGroup), [requestedGroup]);

  const getTier = (bank: BankWithStock): 'exact' | 'alt' | 'none' => {
    if ((bank.stock[requestedGroup]?.units ?? 0) > 0) return 'exact';
    if (altGroups.some((g) => (bank.stock[g]?.units ?? 0) > 0)) return 'alt';
    return 'none';
  };

  useEffect(() => {
    if (!hasRealMapsKey || !googleMapRef.current) return;

    const renderGoogleMap = () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const gMaps = (window as any).google?.maps;
      if (!gMaps || !googleMapRef.current) return;

      const map = new gMaps.Map(googleMapRef.current, {
        center: { lat: patientLat, lng: patientLng },
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false,
      });

      const infoWindow = new gMaps.InfoWindow();

      const userMarker = new gMaps.Marker({
        position: { lat: patientLat, lng: patientLng },
        map,
        draggable: Boolean(onPatientPinChange),
        title: 'Your Location (drag to move)',
        icon: {
          path: gMaps.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: MAP_PIN_COLORS.user,
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2.5,
        },
      });

      if (onPatientPinChange) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        userMarker.addListener('dragend', (e: any) => {
          if (!e?.latLng) return;
          onPatientPinChange(
            Number(e.latLng.lat().toFixed(5)),
            Number(e.latLng.lng().toFixed(5))
          );
        });
      }

      banks.forEach((bank) => {
        const tier = getTier(bank);
        const color = MAP_PIN_COLORS[tier];
        const marker = new gMaps.Marker({
          position: { lat: bank.lat, lng: bank.lng },
          map,
          title: `${bank.name} (${bank.stock[requestedGroup]?.units ?? 0}u ${requestedGroup})`,
          icon: {
            url: buildTeardropDataUrl(color, 'hospital'),
            scaledSize: new gMaps.Size(30, 42),
            anchor: new gMaps.Point(15, 42),
          },
        });
        marker.addListener('click', () => {
          onSelectBank(bank.id);
          infoWindow.setContent(buildBankPopupHtml(bank, requestedGroup, patientLat, patientLng));
          infoWindow.open(map, marker);
        });
      });
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((window as any).google?.maps) {
      renderGoogleMap();
      return;
    }

    const existing = document.getElementById('google-maps-sdk');
    if (existing) {
      existing.addEventListener('load', renderGoogleMap);
      return () => existing.removeEventListener('load', renderGoogleMap);
    }

    const script = document.createElement('script');
    script.id = 'google-maps-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${mapsKey}`;
    script.async = true;
    script.onload = renderGoogleMap;
    document.head.appendChild(script);
  }, [hasRealMapsKey, patientLat, patientLng, banks, requestedGroup, selectedBankId]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedBank = banks.find((b) => b.id === selectedBankId) ?? banks[0];

  return (
    <div className="rounded-3xl border border-red-100 bg-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-zinc-900 flex items-center gap-1.5">
          <MapPin className="h-4 w-4 text-red-600" />
          Mumbai Blood Banks Map ({banks.length})
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
            {hasRealMapsKey ? 'Google Maps' : 'OpenStreetMap'}
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-medium text-zinc-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> You (drag)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> {requestedGroup}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Compatible
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Out
          </span>
        </div>
      </div>

      {hasRealMapsKey ? (
        <div ref={googleMapRef} className="h-80 w-full rounded-2xl border border-zinc-200" />
      ) : (
        <LeafletBanksMap
          patientLat={patientLat}
          patientLng={patientLng}
          requestedGroup={requestedGroup}
          alternativeGroups={altGroups}
          banks={banks}
          selectedBankId={selectedBankId}
          onSelectBank={onSelectBank}
          onPatientPinChange={onPatientPinChange}
        />
      )}

      {selectedBank && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-zinc-50 px-3.5 py-2.5 text-xs">
          <div>
            <span className="font-bold text-zinc-900">{selectedBank.name}</span>
            <span className="ml-2 text-zinc-500">
              {selectedBank.distance_km !== undefined ? `${selectedBank.distance_km} km away` : ''}
            </span>
          </div>
          <a
            href={`https://www.google.com/maps/dir/?api=1&origin=${patientLat},${patientLng}&destination=${selectedBank.lat},${selectedBank.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline"
          >
            <Navigation className="h-3.5 w-3.5" />
            Directions in Google Maps
          </a>
        </div>
      )}
    </div>
  );
}
