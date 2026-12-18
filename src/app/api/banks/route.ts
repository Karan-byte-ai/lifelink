import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getDemoBanksWithStock } from '@/lib/demo-store';
import { ALL_BLOOD_GROUPS, haversineDistanceKm } from '@/lib/blood';
import type { BankWithStock, BloodGroup } from '@/types/database';

function normalizeStockMap(
  rawStock: Record<string, { units: number; updated_at: string }> | null | undefined,
  fallbackTimestamp: string
): Record<BloodGroup, { units: number; updated_at: string }> {
  const stockObj = {} as Record<BloodGroup, { units: number; updated_at: string }>;
  for (const g of ALL_BLOOD_GROUPS) {
    const entry = rawStock?.[g];
    stockObj[g] = entry
      ? { units: Number(entry.units ?? 0), updated_at: String(entry.updated_at ?? fallbackTimestamp) }
      : { units: 0, updated_at: fallbackTimestamp };
  }
  return stockObj;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const latParam = searchParams.get('lat');
  const lngParam = searchParams.get('lng');
  const typeFilter = searchParams.get('type'); // 'gov' | 'private'
  const query = searchParams.get('q')?.trim().toLowerCase() ?? '';

  const lat = latParam ? Number(latParam) : undefined;
  const lng = lngParam ? Number(lngParam) : undefined;
  const hasCoords =
    typeof lat === 'number' && !Number.isNaN(lat) && typeof lng === 'number' && !Number.isNaN(lng);

  let banks: BankWithStock[] = [];
  let source: 'supabase' | 'local-fallback' = 'local-fallback';
  let fallbackReason: string | null = null;

  if (isSupabaseConfigured()) {
    const admin = createAdminSupabaseClient();
    const supabase = admin ?? (await createServerSupabaseClient());
    if (supabase) {
      if (hasCoords) {
        // PostGIS RPC: also calls release_expired_reservations() atomically
        const { data: rpcRows, error: rpcErr } = await supabase.rpc('find_nearby_banks', {
          p_lat: lat!,
          p_lng: lng!,
          p_radius_km: 60,
        });

        if (!rpcErr && Array.isArray(rpcRows) && rpcRows.length > 0) {
          source = 'supabase';
          banks = rpcRows.map((row) => {
            const fallbackTs = String(row.last_updated ?? new Date().toISOString());
            return {
              id: row.id,
              name: row.name,
              type: row.type,
              hospital: row.hospital,
              address: row.address,
              lat: row.lat,
              lng: row.lng,
              phone: row.phone,
              place_id: row.place_id,
              created_at: fallbackTs,
              distance_km: Number(row.distance_km ?? 0),
              stock: normalizeStockMap(row.stock_items, fallbackTs),
              last_updated: fallbackTs,
            };
          });
        }
      }

      if (banks.length === 0) {
        // Also ensure expired holds are released before reading stock
        if (admin) {
          await admin.rpc('release_expired_reservations');
        }
        const { data: bankRows, error } = await supabase
          .from('blood_banks')
          .select(
            'id, name, type, hospital, address, lat, lng, phone, place_id, created_at, stock(blood_group, units, updated_at)'
          );

        if (!error && bankRows && bankRows.length > 0) {
          source = 'supabase';
          banks = bankRows.map((row) => {
            const stockObj = {} as Record<BloodGroup, { units: number; updated_at: string }>;
            for (const g of ALL_BLOOD_GROUPS) {
              stockObj[g] = { units: 0, updated_at: row.created_at };
            }
            const stockArr = Array.isArray(row.stock) ? row.stock : [];
            let latest = row.created_at;
            for (const item of stockArr) {
              const grp = item.blood_group as BloodGroup;
              stockObj[grp] = { units: item.units, updated_at: item.updated_at };
              if (item.updated_at > latest) latest = item.updated_at;
            }
            return {
              id: row.id,
              name: row.name,
              type: row.type,
              hospital: row.hospital,
              address: row.address,
              lat: row.lat,
              lng: row.lng,
              phone: row.phone,
              place_id: row.place_id,
              created_at: row.created_at,
              distance_km: hasCoords ? haversineDistanceKm(lat!, lng!, row.lat, row.lng) : undefined,
              stock: stockObj,
              last_updated: latest,
            };
          });
          if (hasCoords) {
            banks.sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0));
          }
        } else if (error) {
          fallbackReason = error.message;
        } else {
          fallbackReason = 'blood_banks table is empty';
        }
      }
    }
  } else {
    fallbackReason = 'Supabase not configured';
  }

  if (banks.length === 0) {
    banks = getDemoBanksWithStock(hasCoords ? lat : undefined, hasCoords ? lng : undefined);
  }

  const filtered = banks.filter((b) => {
    if (typeFilter === 'gov' || typeFilter === 'private') {
      if (b.type !== typeFilter) return false;
    }
    if (query) {
      const hay = `${b.name} ${b.hospital} ${b.address}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  return NextResponse.json({
    source,
    fallbackReason,
    demoStockNotice: 'Stock counts are simulated demo data. Real Mumbai facilities.',
    total: filtered.length,
    banks: filtered,
  });
}
