export type DeliveryProviderId = 'uber' | 'ola' | 'rapido';

export interface ProviderLocation {
  lat: number;
  lng: number;
  label: string;
  address?: string;
}

export interface SimulatedRiderQuote {
  id: string;
  provider: DeliveryProviderId;
  name: string;
  vehicle_type: string;
  lat: number;
  lng: number;
  distance_to_pickup_km: number;
}

export interface DeliveryProviderQuote {
  provider: DeliveryProviderId;
  displayName: string;
  badge: string;
  simulationNotice: string;
  available: boolean;
  etaMinutes: number;
  baseFareInr: number;
  medicalBonusInr: number;
  totalFareInr: number;
  vehicleLabel: string;
  deepLinkUrl: string;
  deepLinkSupportsPrefill: boolean;
  nearbyRiders: SimulatedRiderQuote[];
}

export interface DeliveryProviderAdapter {
  id: DeliveryProviderId;
  displayName: string;
  getQuote(params: {
    pickup: ProviderLocation;
    drop: ProviderLocation;
    distanceKm: number;
    mode: 'standard' | 'emergency';
    riders: SimulatedRiderQuote[];
  }): DeliveryProviderQuote;
}
