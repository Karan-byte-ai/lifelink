import type { BloodGroup, Gender, UrgencyLevel } from '@/types/database';

export const ALL_BLOOD_GROUPS: BloodGroup[] = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
];

/**
 * Red Blood Cell compatibility: given a recipient blood group,
 * returns compatible donor blood groups ordered by preference (exact match first).
 */
export const COMPATIBLE_DONORS: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'],
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
};

export function getCompatibleGroups(requested: BloodGroup): BloodGroup[] {
  return COMPATIBLE_DONORS[requested] ?? [requested];
}

export function getAlternativeGroups(requested: BloodGroup): BloodGroup[] {
  return getCompatibleGroups(requested).filter((g) => g !== requested);
}

/**
 * Eligibility check per Indian blood donation guidelines:
 * Age 18-65, weight >= 45 kg, gap ~3 months (90 days) for men/other, ~4 months (120 days) for women.
 */
export function checkDonorEligibility(params: {
  age: number;
  weight: number;
  gender: Gender;
  lastDonationDate: string | null;
  referenceDate?: Date;
}): {
  eligible: boolean;
  daysRemaining: number;
  nextEligibleDate: string | null;
  reasons: string[];
} {
  const now = params.referenceDate ?? new Date();
  const reasons: string[] = [];

  if (params.age < 18 || params.age > 65) {
    reasons.push('Age must be between 18 and 65 years.');
  }
  if (params.weight < 45) {
    reasons.push('Minimum weight required is 45 kg.');
  }

  const requiredGapDays = params.gender === 'female' ? 120 : 90;
  let daysRemaining = 0;
  let nextEligibleDate: string | null = null;

  if (params.lastDonationDate) {
    const last = new Date(params.lastDonationDate);
    if (!Number.isNaN(last.getTime())) {
      const nextDate = new Date(last.getTime());
      nextDate.setDate(nextDate.getDate() + requiredGapDays);
      nextEligibleDate = nextDate.toISOString().split('T')[0];

      const diffMs = nextDate.getTime() - now.getTime();
      if (diffMs > 0) {
        daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        reasons.push(
          `Minimum ${requiredGapDays}-day recovery gap (${params.gender === 'female' ? '4 months' : '3 months'}) not yet complete.`
        );
      }
    }
  }

  return {
    eligible: reasons.length === 0,
    daysRemaining,
    nextEligibleDate,
    reasons,
  };
}

export function getUrgencyPriorityScore(urgency: UrgencyLevel, bloodGroup: BloodGroup): number {
  const baseScore: Record<UrgencyLevel, number> = {
    critical: 90,
    urgent: 65,
    planned: 30,
  };
  const rareBonus = ['AB-', 'B-', 'A-', 'O-'].includes(bloodGroup) ? 10 : 0;
  return Math.min(100, baseScore[urgency] + rareBonus);
}

export function getFreshnessStatus(updatedAt: string): {
  label: string;
  tier: 'fresh' | 'aging' | 'stale';
  hoursAgo: number;
} {
  const updatedMs = new Date(updatedAt).getTime();
  const diffMinutes = Math.max(0, Math.round((Date.now() - updatedMs) / 60000));
  const hoursAgo = diffMinutes / 60;

  let label: string;
  if (diffMinutes < 60) {
    label = diffMinutes <= 1 ? 'updated just now' : `updated ${diffMinutes}m ago`;
  } else if (hoursAgo < 24) {
    label = `updated ${Math.round(hoursAgo)}h ago`;
  } else {
    label = `updated ${Math.round(hoursAgo / 24)}d ago`;
  }

  const tier = hoursAgo <= 2 ? 'fresh' : hoursAgo <= 12 ? 'aging' : 'stale';
  return { label, tier, hoursAgo };
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}
