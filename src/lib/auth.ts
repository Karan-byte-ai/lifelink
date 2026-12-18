import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import type { UserRole, LanguageCode } from '@/types/database';

export interface AppUserProfile {
  id: string;
  email: string | null;
  role: UserRole;
  name: string;
  phone: string | null;
  language: LanguageCode;
  bank_id: string | null;
  is_demo: boolean;
}

export async function getCurrentUserProfile(): Promise<AppUserProfile | null> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const admin = createAdminSupabaseClient() ?? supabase;
  const { data: profile } = await admin
    .from('users')
    .select('id, role, name, phone, language, bank_id, is_demo')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile) {
    return {
      id: user.id,
      email: user.email ?? null,
      role: 'patient',
      name: (user.user_metadata?.name as string) || user.email?.split('@')[0] || 'LifeLink User',
      phone: null,
      language: 'en',
      bank_id: null,
      is_demo: false,
    };
  }

  return {
    id: profile.id,
    email: user.email ?? null,
    role: profile.role as UserRole,
    name: profile.name,
    phone: profile.phone,
    language: (profile.language as LanguageCode) ?? 'en',
    bank_id: profile.bank_id ?? null,
    is_demo: Boolean(profile.is_demo),
  };
}
