import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { FloatingAssistantButton } from '@/components/FloatingAssistantButton';
import { getCurrentUserProfile } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export const metadata: Metadata = {
  title: 'LifeLink Mumbai | Smart Emergency Blood Donor & Availability Network',
  description:
    'AI-based smart emergency blood donor matching and availability prediction platform for Mumbai (PS23 · Team Pacific Coders).',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [user, locale, messages] = await Promise.all([
    getCurrentUserProfile(),
    getLocale(),
    getMessages(),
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
    <html lang={locale}>
      <body className="min-h-screen overflow-x-hidden bg-[#fffafa] text-zinc-900 antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Navbar user={user} />
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
          <FloatingAssistantButton userBloodGroup={userBloodGroup} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
