import {
  generateSimulatedStockAndLogs,
  getSeedCampaigns,
  MUMBAI_BANKS_CATALOG,
} from '@/lib/mumbai-banks';
import { ALL_BLOOD_GROUPS, haversineDistanceKm } from '@/lib/blood';
import type {
  BankWithStock,
  BloodBank,
  BloodGroup,
  Campaign,
  StockLogEntry,
} from '@/types/database';

interface DemoStoreState {
  banks: BloodBank[];
  stockMap: Map<string, Record<BloodGroup, { units: number; updated_at: string }>>;
  stockLogs: StockLogEntry[];
  campaigns: Campaign[];
}

declare global {
  // eslint-disable-next-line no-var
  var __lifelinkDemoStore: DemoStoreState | undefined;
}

function initDemoStore(): DemoStoreState {
  const now = new Date();
  const banks: BloodBank[] = MUMBAI_BANKS_CATALOG.map((b, i) => ({
    id: `bank-${String(i + 1).padStart(2, '0')}`,
    name: b.name,
    type: b.type,
    hospital: b.hospital,
    address: b.address,
    lat: b.lat,
    lng: b.lng,
    phone: b.phone,
    place_id: b.place_id,
    created_at: now.toISOString(),
  }));

  const { stock, stockLogs } = generateSimulatedStockAndLogs(banks, now);
  const stockMap = new Map<string, Record<BloodGroup, { units: number; updated_at: string }>>();

  for (const bank of banks) {
    const emptyGroup = {} as Record<BloodGroup, { units: number; updated_at: string }>;
    for (const g of ALL_BLOOD_GROUPS) {
      emptyGroup[g] = { units: 0, updated_at: now.toISOString() };
    }
    stockMap.set(bank.id, emptyGroup);
  }

  for (const item of stock) {
    const record = stockMap.get(item.bank_id);
    if (record) {
      record[item.blood_group] = { units: item.units, updated_at: item.updated_at };
    }
  }

  return {
    banks,
    stockMap,
    stockLogs,
    campaigns: getSeedCampaigns(now),
  };
}

export function getDemoStore(): DemoStoreState {
  if (!globalThis.__lifelinkDemoStore) {
    globalThis.__lifelinkDemoStore = initDemoStore();
  }
  return globalThis.__lifelinkDemoStore;
}

export function getDemoBanksWithStock(lat?: number, lng?: number): BankWithStock[] {
  const store = getDemoStore();
  const list: BankWithStock[] = store.banks.map((bank) => {
    const stock = store.stockMap.get(bank.id)!;
    const latest = Object.values(stock).reduce(
      (max, item) => (item.updated_at > max ? item.updated_at : max),
      bank.created_at
    );
    return {
      ...bank,
      distance_km:
        typeof lat === 'number' && typeof lng === 'number'
          ? haversineDistanceKm(lat, lng, bank.lat, bank.lng)
          : undefined,
      stock,
      last_updated: latest,
    };
  });

  if (typeof lat === 'number' && typeof lng === 'number') {
    list.sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0));
  }
  return list;
}
