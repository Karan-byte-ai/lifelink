import type { DeliveryProviderAdapter } from './types';

export const olaAdapter: DeliveryProviderAdapter = {
  id: 'ola',
  displayName: 'Ola Priority Dispatch',
  getQuote({ pickup, drop, distanceKm, mode, riders }) {
    const baseFareInr = Math.round(68 + distanceKm * 16);
    const medicalBonusInr = mode === 'emergency' ? 110 : 75;
    const nearestRider = riders[0];
    const pickupApproachMins = nearestRider
      ? Math.max(4, Math.round(nearestRider.distance_to_pickup_km * 3.2))
      : 7;
    const transitMins = Math.max(8, Math.round(distanceKm * 3.4));

    // Documented Ola Web Deep Link (book.olacabs.com)
    const url = new URL('https://book.olacabs.com/');
    url.searchParams.set('utm_source', 'lifelink');
    url.searchParams.set('lat', String(pickup.lat));
    url.searchParams.set('lng', String(pickup.lng));
    url.searchParams.set('pickup_name', pickup.label);
    url.searchParams.set('drop_lat', String(drop.lat));
    url.searchParams.set('drop_lng', String(drop.lng));
    url.searchParams.set('drop_name', drop.label);

    return {
      provider: 'ola',
      displayName: 'Ola Priority Dispatch',
      badge: 'Special medical delivery',
      simulationNotice: 'Simulated partner integration',
      available: riders.length > 0,
      etaMinutes: pickupApproachMins + transitMins,
      baseFareInr,
      medicalBonusInr,
      totalFareInr: baseFareInr + medicalBonusInr,
      vehicleLabel: 'Ola Mini / Bike',
      deepLinkUrl: url.toString(),
      deepLinkSupportsPrefill: true,
      nearbyRiders: riders,
    };
  },
};
