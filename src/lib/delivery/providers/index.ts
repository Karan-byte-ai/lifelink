import { haversineDistanceKm } from '@/lib/blood';
import { olaAdapter } from './ola';
import { rapidoAdapter } from './rapido';
import type {
  DeliveryProviderAdapter,
  DeliveryProviderId,
  DeliveryProviderQuote,
  ProviderLocation,
  SimulatedRiderQuote,
} from './types';
import { uberAdapter } from './uber';

const ADAPTERS: Record<DeliveryProviderId, DeliveryProviderAdapter> = {
  uber: uberAdapter,
  ola: olaAdapter,
  rapido: rapidoAdapter,
};

export interface RawRiderRow {
  id: string;
  provider: DeliveryProviderId;
  name: string;
  vehicle_type: string;
  lat: number;
  lng: number;
  available: boolean;
}

export function getProviderQuotes(params: {
  pickup: ProviderLocation;
  drop: ProviderLocation;
  mode: 'standard' | 'emergency';
  riders: RawRiderRow[];
}): DeliveryProviderQuote[] {
  const distanceKm = Math.max(
    0.8,
    haversineDistanceKm(params.pickup.lat, params.pickup.lng, params.drop.lat, params.drop.lng)
  );

  return (['uber', 'ola', 'rapido'] as DeliveryProviderId[]).map((providerId) => {
    const providerRiders: SimulatedRiderQuote[] = params.riders
      .filter((r) => r.provider === providerId && r.available)
      .map((r) => ({
        id: r.id,
        provider: r.provider,
        name: r.name,
        vehicle_type: r.vehicle_type,
        lat: r.lat,
        lng: r.lng,
        distance_to_pickup_km: haversineDistanceKm(params.pickup.lat, params.pickup.lng, r.lat, r.lng),
      }))
      .sort((a, b) => a.distance_to_pickup_km - b.distance_to_pickup_km);

    return ADAPTERS[providerId].getQuote({
      pickup: params.pickup,
      drop: params.drop,
      distanceKm,
      mode: params.mode,
      riders: providerRiders,
    });
  });
}

export type { DeliveryProviderId, DeliveryProviderQuote, ProviderLocation, SimulatedRiderQuote };
