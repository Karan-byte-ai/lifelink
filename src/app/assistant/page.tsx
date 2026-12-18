import { Bot } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { FitnessAssistantClient } from '@/components/FitnessAssistantClient';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export default async function AssistantPage() {
  const [t, user] = await Promise.all([
    getTranslations('assistant'),
    getCurrentUserProfile(),
  ]);

  let userBloodGroup: string | null = null;
  if (user) {
    const admin = createAdminSupabaseClient();
    if (admin) {
      const { data } = await admin
        .from('donors')
        .select('blood_group')
        .eq('user_id', user.id)
        .maybeSingle();
      userBloodGroup = data?.blood_group ?? null;
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          <Bot className="h-3.5 w-3.5" />
          {t('badge')}
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">{t('title')}</h1>
        <p className="text-sm text-zinc-600">{t('subtitle')}</p>
      </div>

      <FitnessAssistantClient userBloodGroup={userBloodGroup} />
    </div>
  );
}
