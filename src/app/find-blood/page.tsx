import { Search } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { FindBloodClient } from '@/components/FindBloodClient';

export const dynamic = 'force-dynamic';

export default async function FindBloodPage() {
  const admin = createAdminSupabaseClient();
  if (admin) {
    await admin.rpc('release_expired_reservations');
  }
  const [user, t] = await Promise.all([
    getCurrentUserProfile(),
    getTranslations('findBlood'),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          <Search className="h-3.5 w-3.5" />
          {t('badge')}
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          {t('title')}
        </h1>
        <p className="text-sm text-zinc-600">
          {t('subtitle')}
        </p>
      </div>

      <FindBloodClient defaultPatientName={user?.name ?? ''} />
    </div>
  );
}
