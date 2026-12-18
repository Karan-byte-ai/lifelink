import { NextResponse } from 'next/server';
import {
  isGoogleMapsConfigured,
  isGooglePlacesConfigured,
  isSupabaseConfigured,
} from '@/lib/supabase/config';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getDemoStore } from '@/lib/demo-store';

const APP_VERSION = '0.4.0';

export async function GET() {
  const supabaseReady = isSupabaseConfigured();
  const mapsReady = isGoogleMapsConfigured();
  const placesReady = isGooglePlacesConfigured();

  let fallbackReason: string | null = null;

  if (supabaseReady) {
    const client = createAdminSupabaseClient() ?? (await createServerSupabaseClient());
    if (client) {
      const [banksRes, stockRes, logsRes] = await Promise.all([
        client.from('blood_banks').select('id', { count: 'exact' }).limit(1),
        client.from('stock').select('id', { count: 'exact' }).limit(1),
        client.from('stock_log').select('id', { count: 'exact' }).limit(1),
      ]);

      if (!banksRes.error && (banksRes.count ?? 0) > 0) {
        return NextResponse.json({
          status: 'ok',
          dbReachable: true,
          version: APP_VERSION,
          mode: 'supabase',
          supabaseReady,
          mapsReady,
          placesReady,
          counts: {
            banks: banksRes.count ?? 0,
            stockRows: stockRes.count ?? 0,
            stockLogs: logsRes.count ?? 0,
          },
        });
      }

      fallbackReason = banksRes.error
        ? `Supabase error: ${banksRes.error.message || banksRes.error.code || `HTTP ${banksRes.status}`}`
        : 'Supabase blood_banks table is empty (run npm run seed)';
    }
  } else {
    fallbackReason = 'Supabase environment variables not configured';
  }

  const demo = getDemoStore();
  return NextResponse.json({
    status: 'degraded',
    dbReachable: false,
    version: APP_VERSION,
    mode: 'local-fallback',
    fallbackReason,
    supabaseReady,
    mapsReady,
    placesReady,
    counts: {
      banks: demo.banks.length,
      stockRows: demo.banks.length * 8,
      stockLogs: demo.stockLogs.length,
    },
  });
}
