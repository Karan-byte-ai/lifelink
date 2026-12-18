import type { DeliveryProviderAdapter } from './types';

export const rapidoAdapter: DeliveryProviderAdapter = {
  id: 'rapido',
  displayName: 'Rapido Rapid Med-Bike',
  getQuote({ distanceKm, mode, riders }) {
    const baseFareInr = Math.round(45 + distanceKm * 12);
    const medicalBonusInr = mode === 'emergency' ? 100 : 65;
    const nearestRider = riders[0];
    const pickupApproachMins = nearestRider
      ? Math.max(2, Math.round(nearestRider.distance_to_pickup_km * 2.5))
      : 5;
    const transitMins = Math.max(6, Math.round(distanceKm * 2.6));

    // Rapido does not publish an open third-party prefill deep link API; open official site only.
    return {
      provider: 'rapido',
      displayName: 'Rapido Rapid Med-Bike',
      badge: 'Special medical delivery',
      simulationNotice: 'Simulated partner integration',
      available: riders.length > 0,
      etaMinutes: pickupApproachMins + transitMins,
      baseFareInr,
      medicalBonusInr,
      totalFareInr: baseFareInr + medicalBonusInr,
      vehicleLabel: '2-Wheeler Cold-Box Courier',
      deepLinkUrl: 'https://www.rapido.bike/',
      deepLinkSupportsPrefill: false,
      nearbyRiders: riders,
    };
  },
};
