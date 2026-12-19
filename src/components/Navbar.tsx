import Link from 'next/link';
import { Droplets, ShieldAlert, UserCheck, LogIn } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { AppUserProfile } from '@/lib/auth';
import { LogoutButton } from '@/components/LogoutButton';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { MobileNavMenu } from '@/components/MobileNavMenu';

interface NavbarProps {
  user: AppUserProfile | null;
}

export async function Navbar({ user }: NavbarProps) {
  const t = await getTranslations('nav');

  const navLabels = {
    banks: t('banks'),
    findBlood: t('findBlood'),
    myHolds: t('myHolds'),
    becomeDonor: t('becomeDonor'),
    donorDashboard: t('donorDashboard'),
    campaigns: t('campaigns'),
    assistant: t('assistant'),
    bankDashboard: t('bankDashboard'),
    deliveries: t('deliveries'),
    verifyPickup: t('verifyPickup'),
    sos: t('sos'),
    signIn: t('signIn'),
  };

  return (
    <header className="sticky top-0 z-40 border-b border-red-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white shadow-sm">
            <Droplets className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-zinc-900">LifeLink</span>
              <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200">
                Mumbai
              </span>
            </div>
            <p className="hidden text-[11px] text-zinc-500 sm:block">{t('subtitle')}</p>
          </div>
        </Link>

        {/* Mobile-only quick SOS + Hamburger */}
        <div className="flex items-center gap-2 md:hidden">
          <Link
            href="/sos"
            className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            SOS
          </Link>
          <MobileNavMenu user={user} labels={navLabels} />
        </div>

        {/* Desktop / Tablet Navbar (md: and up) */}
        <nav className="hidden md:flex flex-wrap items-center gap-1 sm:gap-1.5 text-xs sm:text-sm font-medium">
          <Link
            href="/"
            className="rounded-lg px-2 py-1.5 text-zinc-700 hover:bg-red-50 hover:text-red-700"
          >
            {t('banks')}
          </Link>
          <Link
            href="/find-blood"
            className="rounded-lg px-2 py-1.5 text-zinc-700 hover:bg-red-50 hover:text-red-700 font-semibold"
          >
            {t('findBlood')}
          </Link>
          <Link
            href="/reservations"
            className="hidden rounded-lg px-2 py-1.5 text-zinc-700 hover:bg-red-50 hover:text-red-700 lg:inline-block"
          >
            {t('myHolds')}
          </Link>
          <Link
            href="/donor/register"
            className="hidden rounded-lg px-2 py-1.5 text-zinc-700 hover:bg-red-50 hover:text-red-700 md:inline-block"
          >
            {t('becomeDonor')}
          </Link>
          <Link
            href="/donor/dashboard"
            className="hidden rounded-lg px-2 py-1.5 text-zinc-700 hover:bg-red-50 hover:text-red-700 xl:inline-block"
          >
            {t('donorDashboard')}
          </Link>
          <Link
            href="/campaigns"
            className="hidden rounded-lg px-2 py-1.5 text-zinc-700 hover:bg-red-50 hover:text-red-700 sm:inline-block"
          >
            {t('campaigns')}
          </Link>
          <Link
            href="/assistant"
            className="hidden rounded-lg px-2 py-1.5 text-zinc-700 hover:bg-red-50 hover:text-red-700 md:inline-block"
          >
            {t('assistant')}
          </Link>

          {(user?.role === 'bank' || user?.role === 'admin') && (
            <>
              <Link
                href="/bank"
                className="rounded-lg px-2 py-1.5 text-red-700 bg-red-50 hover:bg-red-100 font-semibold"
              >
                {t('bankDashboard')}
              </Link>
              <Link
                href="/bank/deliveries"
                className="hidden rounded-lg px-2 py-1.5 text-zinc-700 hover:bg-red-50 hover:text-red-700 xl:inline-block"
              >
                {t('deliveries')}
              </Link>
            </>
          )}

          <Link
            href="/sos"
            className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-red-700"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {t('sos')}
          </Link>

          <LanguageSwitcher />

          {user ? (
            <div className="flex items-center gap-1.5 pl-1 border-l border-zinc-200">
              <div className="hidden items-center gap-1 rounded-full bg-red-50 px-2 py-1 text-xs font-semibold text-red-800 xl:flex">
                <UserCheck className="h-3.5 w-3.5" />
                <span className="max-w-[90px] truncate">{user.name}</span>
                <span className="rounded bg-white px-1 py-0.5 text-[10px] uppercase text-red-700 ring-1 ring-red-200">
                  {user.role}
                </span>
              </div>
              <LogoutButton />
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('signIn')}</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
