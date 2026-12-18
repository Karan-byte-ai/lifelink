import { Database, CheckCircle2, AlertTriangle, MapPin, Activity } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { getDemoBanksWithStock, getDemoStore } from '@/lib/demo-store';
import { isGooglePlacesConfigured, isSupabaseConfigured } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { ALL_BLOOD_GROUPS } from '@/lib/blood';
import { BankDirectoryExplorer } from '@/components/BankDirectoryExplorer';
import type { BankWithStock, BloodGroup } from '@/types/database';

export const dynamic = 'force-dynamic';

async function loadInitialBanks(): Promise<{
  banks: BankWithStock[];
  source: 'supabase' | 'local-fallback';
  fallbackReason: string | null;
  logCount: number;
}> {
  let fallbackReason: string | null = null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const [{ data: bankRows, error }, { count: logCount }] = await Promise.all([
          supabase
            .from('blood_banks')
            .select(
              'id, name, type, hospital, address, lat, lng, phone, place_id, created_at, stock(blood_group, units, updated_at)'
            ),
          supabase.from('stock_log').select('*', { count: 'exact', head: true }),
        ]);

        if (!error && bankRows && bankRows.length > 0) {
          const mapped: BankWithStock[] = bankRows.map((row) => {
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
              stock: stockObj,
              last_updated: latest,
            };
          });
          return {
            banks: mapped,
            source: 'supabase',
            fallbackReason: null,
            logCount: logCount ?? 0,
          };
        }

        fallbackReason = error
          ? `Supabase query error: ${error.message}`
          : 'Supabase blood_banks table is empty (run npm run seed).';
      }
    } catch (err) {
      fallbackReason =
        err instanceof Error ? `Supabase unreachable: ${err.message}` : 'Supabase unreachable';
    }
  } else {
    fallbackReason = 'Supabase credentials not configured in .env.local.';
  }

  const demo = getDemoStore();
  return {
    banks: getDemoBanksWithStock(),
    source: 'local-fallback',
    fallbackReason,
    logCount: demo.stockLogs.length,
  };
}

export default async function HomePage() {
  const [{ banks, source, fallbackReason, logCount }, t] = await Promise.all([
    loadInitialBanks(),
    getTranslations('home'),
  ]);
  const placesReady = isGooglePlacesConfigured();

  const totalUnits = banks.reduce(
    (sum, b) => sum + ALL_BLOOD_GROUPS.reduce((s, g) => s + (b.stock[g]?.units ?? 0), 0),
    0
  );

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-red-100 bg-gradient-to-br from-white via-red-50/40 to-red-100/40 p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
              <Activity className="h-3.5 w-3.5" />
              {t('badge')}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
              {t('title')}
            </h1>
            <p className="text-sm text-zinc-600">
              {t('description')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:w-auto">
            <div className="rounded-2xl border border-red-100 bg-white p-3.5 shadow-xs">
              <div className="text-xs font-medium text-zinc-500">Mumbai Banks</div>
              <div className="mt-1 text-2xl font-bold text-zinc-900">{banks.length}</div>
            </div>
            <div className="rounded-2xl border border-red-100 bg-white p-3.5 shadow-xs">
              <div className="text-xs font-medium text-zinc-500">Stock Rows</div>
              <div className="mt-1 text-2xl font-bold text-zinc-900">{banks.length * 8}</div>
            </div>
            <div className="rounded-2xl border border-red-100 bg-white p-3.5 shadow-xs">
              <div className="text-xs font-medium text-zinc-500">Demo Units</div>
              <div className="mt-1 text-2xl font-bold text-red-600">{totalUnits}</div>
            </div>
            <div className="rounded-2xl border border-red-100 bg-white p-3.5 shadow-xs">
              <div className="text-xs font-medium text-zinc-500">21d Audit Logs</div>
              <div className="mt-1 text-2xl font-bold text-zinc-900">{logCount}</div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 text-xs">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <div className="flex items-center gap-2 font-semibold text-zinc-900">
                Database Mode:
                {source === 'supabase' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Supabase Live
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-700 ring-1 ring-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5" /> Local Fallback (Demo Store)
                  </span>
                )}
              </div>
              <p className="mt-1 text-zinc-500">
                {source === 'supabase'
                  ? `Reading live Mumbai blood banks, stock, and ${logCount} audit logs directly from Supabase PostgreSQL.`
                  : fallbackReason ??
                    'Falling back to local demo data because Supabase is empty or unreachable.'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 text-xs">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <div className="flex items-center gap-2 font-semibold text-zinc-900">
                Google Places Integration:
                {placesReady ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> API Key Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sky-700">
                    Curated 28 Mumbai Facilities Active
                  </span>
                )}
              </div>
              <p className="mt-1 text-zinc-500">
                Seed script fetches live Mumbai hospitals/blood banks via Google Places Text Search
                when GOOGLE_PLACES_API_KEY is set, enriched with verified Mumbai government &amp;
                private centres.
              </p>
            </div>
          </div>
        </div>
      </section>

      <BankDirectoryExplorer initialBanks={banks} dataSource={source} />
    </div>
  );
}
