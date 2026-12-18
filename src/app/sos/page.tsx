import { ShieldAlert } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { SosFormClient } from '@/components/SosFormClient';

export default async function SosPage() {
  const t = await getTranslations('sos');

  return (
    <div className="space-y-6">
      <div className="text-center space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1 text-xs font-bold text-white">
          <ShieldAlert className="h-3.5 w-3.5" />
          {t('badge')}
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
          {t('title')}
        </h1>
        <p className="text-sm text-zinc-600">
          {t('subtitle')}
        </p>
      </div>

      <SosFormClient />
    </div>
  );
}
