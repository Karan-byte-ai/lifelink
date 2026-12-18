import { CalendarHeart } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getSeedCampaigns } from '@/lib/mumbai-banks';
import { CampaignsClient } from '@/components/CampaignsClient';
import type { Campaign } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function CampaignsPage() {
  const user = await getCurrentUserProfile();
  const admin = createAdminSupabaseClient();

  let campaigns: Campaign[] = [];
  if (admin) {
    const { data } = await admin
      .from('campaigns')
      .select('*')
      .order('date', { ascending: true });
    if (data && data.length > 0) {
      campaigns = data as Campaign[];
    }
  }
  if (campaigns.length === 0) {
    campaigns = getSeedCampaigns();
  }

  const t = await getTranslations('campaigns');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          <CalendarHeart className="h-3.5 w-3.5" />
          {t('badge')}
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          {t('title')}
        </h1>
        <p className="text-sm text-zinc-600">
          {t('subtitle')}
        </p>
      </div>

      <CampaignsClient
        initialCampaigns={campaigns}
        isAdmin={user?.role === 'admin'}
        defaultName={user?.name ?? ''}
        defaultPhone={user?.phone ?? ''}
      />
    </div>
  );
}
