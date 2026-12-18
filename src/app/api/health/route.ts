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

function isPresent(name: string): boolean {
  const val = process.env[name];
  return Boolean(val && val.trim().length > 0 && !val.includes('your-') && !val.includes('replace-with-'));
}

export async function GET() {
  const supabaseReady = isSupabaseConfigured();
  const mapsReady = isGoogleMapsConfigured();
  const placesReady = isGooglePlacesConfigured();

  const envPresence = {
    NEXT_PUBLIC_SUPABASE_URL: isPresent('NEXT_PUBLIC_SUPABASE_URL'),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: isPresent('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    SUPABASE_SERVICE_ROLE_KEY: isPresent('SUPABASE_SERVICE_ROLE_KEY'),
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: isPresent('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY'),
    GOOGLE_PLACES_API_KEY: isPresent('GOOGLE_PLACES_API_KEY'),
    GEMINI_API_KEY: isPresent('GEMINI_API_KEY'),
    CRON_SECRET: isPresent('CRON_SECRET'),
    NEXT_PUBLIC_DEMO_MODE: Boolean(process.env.NEXT_PUBLIC_DEMO_MODE),
  };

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
          envPresence,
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
    envPresence,
    counts: {
      banks: demo.banks.length,
      stockRows: demo.banks.length * 8,
      stockLogs: demo.stockLogs.length,
    },
  });
}
