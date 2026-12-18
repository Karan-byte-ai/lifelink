import { HeartHandshake } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { DonorRegisterForm } from '@/components/DonorRegisterForm';
import type { BloodGroup, Gender } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function DonorRegisterPage() {
  const user = await getCurrentUserProfile();

  let existingDonor: {
    blood_group: BloodGroup;
    age: number;
    gender: Gender;
    weight: number;
    lat: number;
    lng: number;
    approx_area: string | null;
    last_donation_date: string | null;
    consent: boolean;
  } | null = null;

  if (user) {
    const admin = createAdminSupabaseClient();
    if (admin) {
      const { data } = await admin
        .from('donors')
        .select('blood_group, age, gender, weight, lat, lng, approx_area, last_donation_date, consent')
        .eq('user_id', user.id)
        .maybeSingle();
      if (data) {
        existingDonor = {
          blood_group: data.blood_group as BloodGroup,
          age: data.age,
          gender: data.gender as Gender,
          weight: data.weight,
          lat: data.lat,
          lng: data.lng,
          approx_area: data.approx_area,
          last_donation_date: data.last_donation_date,
          consent: Boolean(data.consent),
        };
      }
    }
  }

  const t = await getTranslations('donorRegister');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          <HeartHandshake className="h-3.5 w-3.5" />
          {t('badge')}
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          {existingDonor ? t('updateTitle') : t('title')}
        </h1>
        <p className="text-sm text-zinc-600">
          {t('subtitle')}
        </p>
      </div>

      <DonorRegisterForm user={user} existingDonor={existingDonor} />
    </div>
  );
}
