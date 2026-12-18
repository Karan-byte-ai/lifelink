import type { SupabaseClient } from '@supabase/supabase-js';
import { checkDonorEligibility, getCompatibleGroups } from '@/lib/blood';
import { dispatchSosDonorAlert } from '@/lib/notify';
import { logger } from '@/lib/logger';
import type { BloodGroup, Gender } from '@/types/database';

function normalizePhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function getEscalationThresholdsSec(): { stage5km: number; stage10km: number } {
  const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
  return isDemo
    ? { stage5km: 20, stage10km: 40 }
    : { stage5km: 5 * 60, stage10km: 10 * 60 };
}

export async function runSosEscalationForRequest(
  admin: SupabaseClient,
  requestId: string,
  options: { forceNextStage?: boolean } = {}
): Promise<{ stage: '3km' | '5km' | '10km'; newlyNotified: number }> {
  const { data: reqRow } = await admin
    .from('requests')
    .select(
      'id, requester_id, phone, lat, lng, blood_group, units, hospital_name, urgency, escalation_stage, status, created_at'
    )
    .eq('id', requestId)
    .maybeSingle();

  if (!reqRow || ['fulfilled', 'cancelled'].includes(reqRow.status)) {
    return { stage: (reqRow?.escalation_stage as '3km' | '5km' | '10km') ?? '3km', newlyNotified: 0 };
  }

  const elapsedSec = Math.max(0, (Date.now() - new Date(reqRow.created_at).getTime()) / 1000);
  const { stage5km, stage10km } = getEscalationThresholdsSec();

  let targetStage = reqRow.escalation_stage as '3km' | '5km' | '10km';

  if (options.forceNextStage) {
    targetStage = targetStage === '3km' ? '5km' : '10km';
  } else {
    if (elapsedSec >= stage10km) {
      targetStage = '10km';
    } else if (elapsedSec >= stage5km && targetStage === '3km') {
      targetStage = '5km';
    }
  }

  if (targetStage !== reqRow.escalation_stage) {
    await admin
      .from('requests')
      .update({ escalation_stage: targetStage })
      .eq('id', reqRow.id);
  }

  const radiusKm = targetStage === '3km' ? 3 : targetStage === '5km' ? 5 : 10;
  const compatible = getCompatibleGroups(reqRow.blood_group as BloodGroup);

  const { data: candidates } = await admin.rpc('find_eligible_donors', {
    p_lat: reqRow.lat,
    p_lng: reqRow.lng,
    p_compatible_groups: compatible,
    p_radius_km: radiusKm,
  });

  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { stage: targetStage, newlyNotified: 0 };
  }

  const { data: existingMatches } = await admin
    .from('sos_matches')
    .select('donor_id')
    .eq('request_id', reqRow.id);

  const alreadyNotified = new Set((existingMatches ?? []).map((m) => m.donor_id));
  const requesterPhone = normalizePhone(reqRow.phone);

  // Fetch donor eligibility fields & phone to enforce self-exclusion and recovery-gap rules
  const candidateIds = candidates.map((c) => c.donor_id);
  const { data: donorDetails } = await admin
    .from('donors')
    .select('id, user_id, age, weight, gender, last_donation_date, users(phone)')
    .in('id', candidateIds);

  const detailMap = new Map(
    (donorDetails ?? []).map((d) => [d.id, d])
  );

  // Rank by compatibility order (exact match = 1, alternatives = 2+), then distance & response rate
  const ranked = [...candidates]
    .filter((c) => {
      if (alreadyNotified.has(c.donor_id)) return false;
      if (reqRow.requester_id && c.user_id === reqRow.requester_id) return false;

      const detail = detailMap.get(c.donor_id);
      if (detail) {
        const userObj = Array.isArray(detail.users) ? detail.users[0] : detail.users;
        const donorPhone = normalizePhone(userObj?.phone);
        if (requesterPhone && donorPhone && donorPhone === requesterPhone) {
          return false;
        }
        const elig = checkDonorEligibility({
          age: detail.age,
          weight: detail.weight,
          gender: detail.gender as Gender,
          lastDonationDate: detail.last_donation_date,
        });
        if (!elig.eligible) return false;
      }
      return true;
    })
    .map((c) => {
      const compatIdx = compatible.indexOf(c.blood_group as BloodGroup);
      return {
        ...c,
        compatibility_rank: compatIdx >= 0 ? compatIdx + 1 : 99,
      };
    })
    .sort((a, b) => {
      if (a.compatibility_rank !== b.compatibility_rank) {
        return a.compatibility_rank - b.compatibility_rank;
      }
      if (a.approx_distance_km !== b.approx_distance_km) {
        return a.approx_distance_km - b.approx_distance_km;
      }
      return b.response_rate - a.response_rate;
    });

  let newlyNotified = 0;
  for (const donor of ranked) {
    const { error: insErr } = await admin.from('sos_matches').insert({
      request_id: reqRow.id,
      donor_id: donor.donor_id,
      radius_km: radiusKm,
      distance_km: donor.approx_distance_km,
      compatibility_rank: donor.compatibility_rank,
      status: 'notified',
    });

    if (!insErr) {
      newlyNotified += 1;
      await dispatchSosDonorAlert(admin, {
        donorUserId: donor.user_id,
        requestId: reqRow.id,
        bloodGroup: reqRow.blood_group,
        units: reqRow.units,
        hospitalName: reqRow.hospital_name || 'Mumbai Emergency',
        radiusKm,
        approxDistanceKm: donor.approx_distance_km,
        urgency: reqRow.urgency,
      });
    }
  }

  if (newlyNotified > 0) {
    logger.info('sos.escalation.notified', {
      request_id: reqRow.id,
      stage: targetStage,
      newlyNotified,
    });
  }

  return { stage: targetStage, newlyNotified };
}
