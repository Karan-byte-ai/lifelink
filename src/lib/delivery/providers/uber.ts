import type { DeliveryProviderAdapter } from './types';

export const uberAdapter: DeliveryProviderAdapter = {
  id: 'uber',
  displayName: 'Uber Medical Courier',
  getQuote({ pickup, drop, distanceKm, mode, riders }) {
    const baseFareInr = Math.round(75 + distanceKm * 18);
    const medicalBonusInr = mode === 'emergency' ? 120 : 80;
    const nearestRider = riders[0];
    const pickupApproachMins = nearestRider
      ? Math.max(3, Math.round(nearestRider.distance_to_pickup_km * 3))
      : 6;
    const transitMins = Math.max(8, Math.round(distanceKm * 3.2));

    // Official Uber Universal Deep Link (m.uber.com/ul/)
    const url = new URL('https://m.uber.com/ul/');
    url.searchParams.set('action', 'setPickup');
    url.searchParams.set('pickup[latitude]', String(pickup.lat));
    url.searchParams.set('pickup[longitude]', String(pickup.lng));
    url.searchParams.set('pickup[nickname]', pickup.label);
    if (pickup.address) url.searchParams.set('pickup[formatted_address]', pickup.address);
    url.searchParams.set('dropoff[latitude]', String(drop.lat));
    url.searchParams.set('dropoff[longitude]', String(drop.lng));
    url.searchParams.set('dropoff[nickname]', drop.label);
    if (drop.address) url.searchParams.set('dropoff[formatted_address]', drop.address);

    return {
      provider: 'uber',
      displayName: 'Uber Medical Courier',
      badge: 'Special medical delivery',
      simulationNotice: 'Simulated partner integration',
      available: riders.length > 0,
      etaMinutes: pickupApproachMins + transitMins,
      baseFareInr,
      medicalBonusInr,
      totalFareInr: baseFareInr + medicalBonusInr,
      vehicleLabel: 'Priority Cab / Moto',
      deepLinkUrl: url.toString(),
      deepLinkSupportsPrefill: true,
      nearbyRiders: riders,
    };
  },
};
