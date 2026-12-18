import type { BankType, BloodBank, BloodGroup, Campaign, StockItem, StockLogEntry } from '@/types/database';
import { ALL_BLOOD_GROUPS } from '@/lib/blood';

export interface CuratedBankInput {
  name: string;
  type: BankType;
  hospital: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  place_id: string;
}

/**
 * Verified Mumbai blood banks & hospital blood centres (real facilities across Mumbai).
 * Enriched/replaced by live Google Places API results when GOOGLE_PLACES_API_KEY is configured.
 */
export const MUMBAI_BANKS_CATALOG: CuratedBankInput[] = [
  {
    name: 'KEM Hospital Blood Bank',
    type: 'gov',
    hospital: 'Seth GS Medical College & KEM Hospital',
    address: 'Acharya Donde Marg, Parel, Mumbai 400012',
    lat: 19.0022,
    lng: 72.8415,
    phone: '+91-22-24107000',
    place_id: 'mumbai_kem_hospital_blood_bank',
  },
  {
    name: 'Sion Hospital Blood Bank',
    type: 'gov',
    hospital: 'Lokmanya Tilak Municipal General Hospital',
    address: 'Dr. Babasaheb Ambedkar Rd, Sion West, Mumbai 400022',
    lat: 19.0383,
    lng: 72.8602,
    phone: '+91-22-24063000',
    place_id: 'mumbai_sion_ltmg_blood_bank',
  },
  {
    name: 'BYL Nair Hospital Blood Bank',
    type: 'gov',
    hospital: 'Topiwala National Medical College & BYL Nair Hospital',
    address: 'Dr. A.L. Nair Rd, Mumbai Central, Mumbai 400008',
    lat: 18.9735,
    lng: 72.8226,
    phone: '+91-22-23027643',
    place_id: 'mumbai_byl_nair_blood_bank',
  },
  {
    name: 'Sir JJ Hospital Blood Bank',
    type: 'gov',
    hospital: 'Grant Medical College & Sir J.J. Group of Hospitals',
    address: 'J.J. Marg, Nagpada, Byculla, Mumbai 400008',
    lat: 18.9628,
    lng: 72.8337,
    phone: '+91-22-23735555',
    place_id: 'mumbai_jj_hospital_blood_bank',
  },
  {
    name: 'Tata Memorial Hospital Blood Bank',
    type: 'gov',
    hospital: 'Tata Memorial Centre',
    address: 'Dr. Ernest Borges Rd, Parel, Mumbai 400012',
    lat: 19.0048,
    lng: 72.8434,
    phone: '+91-22-24177000',
    place_id: 'mumbai_tata_memorial_blood_bank',
  },
  {
    name: 'Cooper Hospital Blood Bank',
    type: 'gov',
    hospital: 'HBT Medical College & Dr. R.N. Cooper Municipal General Hospital',
    address: 'Bhaktivedanta Swami Marg, Juhu, Vile Parle West, Mumbai 400056',
    lat: 19.1076,
    lng: 72.8364,
    phone: '+91-22-26207254',
    place_id: 'mumbai_cooper_hospital_blood_bank',
  },
  {
    name: 'Rajawadi Municipal Hospital Blood Bank',
    type: 'gov',
    hospital: 'Seth V.C. Gandhi & M.A. Vora Municipal General Hospital',
    address: 'Rajawadi Rd, Ghatkopar East, Mumbai 400077',
    lat: 19.0785,
    lng: 72.9056,
    phone: '+91-22-21024151',
    place_id: 'mumbai_rajawadi_blood_bank',
  },
  {
    name: 'K.B. Bhabha Hospital Blood Bank',
    type: 'gov',
    hospital: 'Khan Bahadur Bhabha Municipal General Hospital',
    address: 'R.K. Patkar Marg, Bandra West, Mumbai 400050',
    lat: 19.0558,
    lng: 72.8323,
    phone: '+91-22-26422541',
    place_id: 'mumbai_bhabha_bandra_blood_bank',
  },
  {
    name: 'G.T. Hospital Blood Bank',
    type: 'gov',
    hospital: 'Gokuldas Tejpal Hospital',
    address: 'Tilak Rd, Near Crawford Market, Fort, Mumbai 400001',
    lat: 18.9447,
    lng: 72.8324,
    phone: '+91-22-22621464',
    place_id: 'mumbai_gt_hospital_blood_bank',
  },
  {
    name: "St. George's Hospital Blood Bank",
    type: 'gov',
    hospital: "St. George's Hospital",
    address: 'P D Mello Rd, Near CSMT, Fort, Mumbai 400001',
    lat: 18.9389,
    lng: 72.8375,
    phone: '+91-22-22620242',
    place_id: 'mumbai_st_george_blood_bank',
  },
  {
    name: 'Shatabdi Municipal Hospital Blood Bank',
    type: 'gov',
    hospital: 'Bharatratna Dr. Babasaheb Ambedkar Municipal General Hospital',
    address: 'S.V. Rd, Kandivali West, Mumbai 400067',
    lat: 19.2054,
    lng: 72.8473,
    phone: '+91-22-28647000',
    place_id: 'mumbai_shatabdi_kandivali_blood_bank',
  },
  {
    name: 'Central Railway Hospital Blood Bank',
    type: 'gov',
    hospital: 'Dr. Babasaheb Ambedkar Memorial Central Railway Hospital',
    address: 'Dr. Ambedkar Rd, Byculla East, Mumbai 400027',
    lat: 18.9794,
    lng: 72.8342,
    phone: '+91-22-23717246',
    place_id: 'mumbai_central_railway_blood_bank',
  },
  {
    name: 'Lilavati Hospital Blood Bank',
    type: 'private',
    hospital: 'Lilavati Hospital & Research Centre',
    address: 'A-791, Bandra Reclamation, Bandra West, Mumbai 400050',
    lat: 19.0511,
    lng: 72.8286,
    phone: '+91-22-26751000',
    place_id: 'mumbai_lilavati_blood_bank',
  },
  {
    name: 'Kokilaben Dhirubhai Ambani Hospital Blood Bank',
    type: 'private',
    hospital: 'Kokilaben Dhirubhai Ambani Hospital',
    address: 'Rao Saheb Achutrao Patwardhan Marg, Four Bungalows, Andheri West, Mumbai 400053',
    lat: 19.1312,
    lng: 72.8249,
    phone: '+91-22-42696969',
    place_id: 'mumbai_kokilaben_blood_bank',
  },
  {
    name: 'P.D. Hinduja Hospital Blood Bank',
    type: 'private',
    hospital: 'P.D. Hinduja National Hospital & Medical Research Centre',
    address: 'Veer Savarkar Marg, Mahim West, Mumbai 400016',
    lat: 19.0334,
    lng: 72.8384,
    phone: '+91-22-24451515',
    place_id: 'mumbai_hinduja_mahim_blood_bank',
  },
  {
    name: 'Nanavati Max Hospital Blood Bank',
    type: 'private',
    hospital: 'Nanavati Max Super Speciality Hospital',
    address: 'S.V. Rd, LIC Colony, Vile Parle West, Mumbai 400056',
    lat: 19.0958,
    lng: 72.8403,
    phone: '+91-22-26267500',
    place_id: 'mumbai_nanavati_blood_bank',
  },
  {
    name: 'Breach Candy Hospital Blood Bank',
    type: 'private',
    hospital: 'Breach Candy Hospital Trust',
    address: '60-A, Bhulabhai Desai Marg, Breach Candy, Mumbai 400026',
    lat: 18.9721,
    lng: 72.8048,
    phone: '+91-22-23667788',
    place_id: 'mumbai_breach_candy_blood_bank',
  },
  {
    name: 'Jaslok Hospital Blood Bank',
    type: 'private',
    hospital: 'Jaslok Hospital & Research Centre',
    address: '15, Dr. G. Deshmukh Marg, Pedder Rd, Mumbai 400026',
    lat: 18.9718,
    lng: 72.8099,
    phone: '+91-22-66573333',
    place_id: 'mumbai_jaslok_blood_bank',
  },
  {
    name: 'Saifee Hospital Blood Bank',
    type: 'private',
    hospital: 'Saifee Hospital',
    address: '15/17, Maharshi Karve Rd, Charni Road, Mumbai 400004',
    lat: 18.9522,
    lng: 72.8181,
    phone: '+91-22-67570111',
    place_id: 'mumbai_saifee_blood_bank',
  },
  {
    name: 'Bombay Hospital Blood Bank',
    type: 'private',
    hospital: 'Bombay Hospital & Medical Research Centre',
    address: '12, Vitthaldas Thackersey Marg, Marine Lines, Mumbai 400020',
    lat: 18.9408,
    lng: 72.8286,
    phone: '+91-22-22067676',
    place_id: 'mumbai_bombay_hospital_blood_bank',
  },
  {
    name: 'Sir H.N. Reliance Foundation Blood Bank',
    type: 'private',
    hospital: 'Sir H.N. Reliance Foundation Hospital',
    address: 'Raja Rammohan Roy Rd, Prarthana Samaj, Girgaon, Mumbai 400004',
    lat: 18.9591,
    lng: 72.8199,
    phone: '+91-22-61305005',
    place_id: 'mumbai_hn_reliance_blood_bank',
  },
  {
    name: 'Wockhardt Hospital Blood Bank',
    type: 'private',
    hospital: 'Wockhardt Hospitals, Mumbai Central',
    address: '1877, Dr. Anandrao Nair Marg, Mumbai Central, Mumbai 400011',
    lat: 18.9756,
    lng: 72.8235,
    phone: '+91-22-61784444',
    place_id: 'mumbai_wockhardt_central_blood_bank',
  },
  {
    name: 'Fortis Hospital Mulund Blood Bank',
    type: 'private',
    hospital: 'Fortis Hospital Mulund',
    address: 'Mulund Goregaon Link Rd, Nahur West, Mulund West, Mumbai 400078',
    lat: 19.1627,
    lng: 72.9422,
    phone: '+91-22-67994444',
    place_id: 'mumbai_fortis_mulund_blood_bank',
  },
  {
    name: 'Dr. L.H. Hiranandani Hospital Blood Bank',
    type: 'private',
    hospital: 'Dr. L.H. Hiranandani Hospital',
    address: 'Hill Side Ave, Hiranandani Gardens, Powai, Mumbai 400076',
    lat: 19.1211,
    lng: 72.9167,
    phone: '+91-22-25763300',
    place_id: 'mumbai_hiranandani_powai_blood_bank',
  },
  {
    name: 'Gleneagles Global Hospital Blood Bank',
    type: 'private',
    hospital: 'Gleneagles Hospital Mumbai',
    address: '35, Dr. Ernest Borges Rd, Parel, Mumbai 400012',
    lat: 19.0007,
    lng: 72.8414,
    phone: '+91-22-67670101',
    place_id: 'mumbai_global_parel_blood_bank',
  },
  {
    name: 'Holy Family Hospital Blood Bank',
    type: 'private',
    hospital: 'Holy Family Hospital & Medical Research Centre',
    address: 'St. Andrew Rd, Bandra West, Mumbai 400050',
    lat: 19.0548,
    lng: 72.8266,
    phone: '+91-22-62670555',
    place_id: 'mumbai_holy_family_blood_bank',
  },
  {
    name: 'SevenHills Hospital Blood Bank',
    type: 'private',
    hospital: 'SevenHills Hospital',
    address: 'Marol Maroshi Rd, Andheri East, Mumbai 400059',
    lat: 19.1181,
    lng: 72.8781,
    phone: '+91-22-67676767',
    place_id: 'mumbai_sevenhills_blood_bank',
  },
  {
    name: 'Samarpan Blood Centre Ghatkopar',
    type: 'private',
    hospital: 'Samarpan Blood Centre (Charitable Trust)',
    address: 'LBS Marg, Near Sarvodaya Hospital, Ghatkopar West, Mumbai 400086',
    lat: 19.0882,
    lng: 72.9096,
    phone: '+91-22-25150020',
    place_id: 'mumbai_samarpan_ghatkopar_blood_bank',
  },
];

const GOV_KEYWORDS = [
  'kem',
  'sion',
  'ltmg',
  'nair',
  'jj ',
  'j.j.',
  'tata memorial',
  'cooper',
  'rajawadi',
  'bhabha',
  'g.t.',
  'gt hospital',
  'st. george',
  'st george',
  'shatabdi',
  'municipal',
  'bmc',
  'government',
  'govt',
  'central railway',
  'esic',
  'cama',
  'kasturba',
];

export function classifyMumbaiBankType(name: string): BankType {
  const lower = name.toLowerCase();
  return GOV_KEYWORDS.some((kw) => lower.includes(kw)) ? 'gov' : 'private';
}

/**
 * Queries Google Places Text Search API for real blood banks & hospital blood centres in Mumbai.
 * Falls back gracefully to curated list if API key is missing or returns fewer results.
 */
export async function fetchMumbaiBanksFromGooglePlaces(
  apiKey?: string
): Promise<CuratedBankInput[]> {
  if (!apiKey || apiKey.includes('your-')) {
    return MUMBAI_BANKS_CATALOG;
  }

  const queries = [
    'blood bank in Mumbai',
    'government hospital blood bank in Mumbai',
    'hospital blood bank Bandra Andheri Dadar Parel Borivali Powai Mumbai',
  ];

  const discovered = new Map<string, CuratedBankInput>();

  // Seed with catalog first, then overlay/append real Google Places results
  for (const item of MUMBAI_BANKS_CATALOG) {
    discovered.set(item.place_id, item);
  }

  for (const query of queries) {
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/place/textsearch/json');
      url.searchParams.set('query', query);
      url.searchParams.set('location', '19.0760,72.8777');
      url.searchParams.set('radius', '28000');
      url.searchParams.set('key', apiKey);

      const res = await fetch(url.toString());
      if (!res.ok) continue;
      const data = await res.json();
      if (!Array.isArray(data.results)) continue;

      for (const place of data.results) {
        const lat = place.geometry?.location?.lat;
        const lng = place.geometry?.location?.lng;
        if (typeof lat !== 'number' || typeof lng !== 'number') continue;
        // Strict Mumbai bounding box check
        if (lat < 18.88 || lat > 19.32 || lng < 72.75 || lng > 73.02) continue;

        const name: string = place.name;
        const placeId: string = place.place_id;

        // Fetch phone number via Place Details when available
        let phone = '+91-22-24107000';
        try {
          const detailUrl = new URL('https://maps.googleapis.com/maps/api/place/details/json');
          detailUrl.searchParams.set('place_id', placeId);
          detailUrl.searchParams.set('fields', 'formatted_phone_number');
          detailUrl.searchParams.set('key', apiKey);
          const detailRes = await fetch(detailUrl.toString());
          const detailJson = await detailRes.json();
          if (detailJson.result?.formatted_phone_number) {
            phone = detailJson.result.formatted_phone_number;
          }
        } catch {
          // keep fallback phone
        }

        discovered.set(placeId, {
          name,
          type: classifyMumbaiBankType(name),
          hospital: name.replace(/blood bank/i, '').trim() || name,
          address: place.formatted_address ?? 'Mumbai, Maharashtra',
          lat,
          lng,
          phone,
          place_id: placeId,
        });
      }
    } catch {
      // Ignore transient network errors and retain catalog entries
    }
  }

  return Array.from(discovered.values());
}

/** Deterministic PRNG so simulated demo data is consistent across runs */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates realistic simulated demo stock across all 8 blood groups (including low & zero)
 * plus 21 days of historical stock_log entries for AI 7-day prediction.
 */
export function generateSimulatedStockAndLogs(
  banks: BloodBank[],
  referenceTime = new Date()
): {
  stock: StockItem[];
  stockLogs: StockLogEntry[];
} {
  const rand = mulberry32(20261218);
  const stock: StockItem[] = [];
  const stockLogs: StockLogEntry[] = [];

  // Realistic Mumbai blood group frequency weights
  const groupRange: Record<BloodGroup, [number, number]> = {
    'O+': [4, 24],
    'B+': [4, 22],
    'A+': [3, 18],
    'AB+': [1, 10],
    'O-': [0, 5],
    'B-': [0, 5],
    'A-': [0, 6],
    'AB-': [0, 4],
  };

  banks.forEach((bank, idx) => {
    // Vary freshness across green (<2h), amber (2-12h), red (>12h)
    const freshnessHoursBucket = [0.25, 0.8, 1.4, 3.5, 6.2, 9.8, 15.0, 22.0][idx % 8];
    const bankUpdatedAt = new Date(
      referenceTime.getTime() - freshnessHoursBucket * 60 * 60 * 1000
    ).toISOString();

    for (const group of ALL_BLOOD_GROUPS) {
      const [minU, maxU] = groupRange[group];
      // Force occasional zero / low stock for realism
      const r = rand();
      let units =
        r < 0.14
          ? 0
          : r < 0.3
            ? 1 + Math.floor(rand() * 2)
            : minU + Math.floor(rand() * (maxU - minU + 1));

      if (bank.type === 'gov' && ['O+', 'B+', 'A+'].includes(group)) {
        units = Math.max(units, Math.floor(rand() * 14) + 2);
      }

      stock.push({
        bank_id: bank.id,
        blood_group: group,
        units,
        updated_at: bankUpdatedAt,
      });

      // Generate 21 days of historical stock_log entries (issues & restocks)
      for (let daysAgo = 21; daysAgo >= 1; daysAgo--) {
        const dayDate = new Date(referenceTime.getTime() - daysAgo * 86400000);
        const weekday = dayDate.getDay(); // 0 Sun .. 6 Sat
        // Higher hospital surgery/trauma outflow Mon-Fri
        const weekdayFactor = weekday === 0 ? 0.55 : weekday === 6 ? 0.8 : 1.15;
        const baseOutflow = ['O+', 'B+', 'A+'].includes(group) ? 3 : 1;
        const issueUnits = Math.max(
          0,
          Math.round((baseOutflow + rand() * 3) * weekdayFactor)
        );

        if (issueUnits > 0) {
          stockLogs.push({
            id: `log-${bank.id}-${group}-${daysAgo}-out`,
            bank_id: bank.id,
            blood_group: group,
            delta: -issueUnits,
            reason: rand() < 0.65 ? 'patient_issue' : 'hospital_surgery_dispatch',
            created_at: dayDate.toISOString(),
          });
        }

        // Periodic camp / donor replenishment every ~4 days
        if (daysAgo % 4 === idx % 4) {
          const restock = Math.max(2, Math.round(issueUnits * 2.2 + rand() * 4));
          stockLogs.push({
            id: `log-${bank.id}-${group}-${daysAgo}-in`,
            bank_id: bank.id,
            blood_group: group,
            delta: restock,
            reason: 'donor_camp_replenishment',
            created_at: new Date(dayDate.getTime() + 3600000).toISOString(),
          });
        }
      }
    }
  });

  return { stock, stockLogs };
}

export function getSeedCampaigns(referenceTime = new Date()): Campaign[] {
  const plusDays = (d: number) =>
    new Date(referenceTime.getTime() + d * 86400000).toISOString();

  return [
    {
      id: 'camp-1',
      title: 'Parel Mega Blood Donation Drive',
      description: 'Joint community blood donation camp with KEM Hospital Transfusion Dept.',
      date: plusDays(3),
      location_name: 'KEM Hospital Auditorium, Parel',
      address: 'Acharya Donde Marg, Parel, Mumbai 400012',
      lat: 19.0028,
      lng: 72.8421,
      organiser: 'Pacific Coders & KEM Blood Centre',
      created_at: referenceTime.toISOString(),
    },
    {
      id: 'camp-2',
      title: 'Bandra Reclamation Youth Donor Camp',
      description: 'Walk-in voluntary donation camp with free hemoglobin & BP screening.',
      date: plusDays(6),
      location_name: 'Bandra Reclamation Promenade',
      address: 'Bandra West, Mumbai 400050',
      lat: 19.0504,
      lng: 72.8277,
      organiser: 'Rotary Club of Bandra & Lilavati Blood Bank',
      created_at: referenceTime.toISOString(),
    },
    {
      id: 'camp-3',
      title: 'Powai Tech Park LifeSaver Camp',
      description: 'Corporate & campus blood donation drive for rare negative groups.',
      date: plusDays(10),
      location_name: 'Hiranandani Knowledge Park, Powai',
      address: 'Powai, Mumbai 400076',
      lat: 19.1197,
      lng: 72.9133,
      organiser: 'Hiranandani Hospital & Red Cross Mumbai',
      created_at: referenceTime.toISOString(),
    },
    {
      id: 'camp-4',
      title: 'Andheri West Community Blood Camp',
      description: 'Weekend voluntary blood donation camp supporting western suburb hospitals.',
      date: plusDays(14),
      location_name: 'Andheri Sports Complex',
      address: 'Veera Desai Rd, Andheri West, Mumbai 400053',
      lat: 19.1268,
      lng: 72.8316,
      organiser: 'Kokilaben Hospital Blood Centre',
      created_at: referenceTime.toISOString(),
    },
  ];
}
