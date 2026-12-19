'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, ShieldAlert, X, LogIn, UserCheck } from 'lucide-react';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LogoutButton } from '@/components/LogoutButton';
import type { AppUserProfile } from '@/lib/auth';

interface NavLabels {
  banks: string;
  findBlood: string;
  myHolds: string;
  becomeDonor: string;
  donorDashboard: string;
  campaigns: string;
  assistant: string;
  bankDashboard: string;
  deliveries: string;
  verifyPickup: string;
  sos: string;
  signIn: string;
}

export function MobileNavMenu({
  user,
  labels,
}: {
  user: AppUserProfile | null;
  labels: NavLabels;
}) {
  const [open, setOpen] = useState(false);

  const links = [
    { href: '/', label: labels.banks },
    { href: '/find-blood', label: labels.findBlood },
    { href: '/reservations', label: labels.myHolds },
    { href: '/donor/register', label: labels.becomeDonor },
    { href: '/donor/dashboard', label: labels.donorDashboard },
    { href: '/campaigns', label: labels.campaigns },
    { href: '/assistant', label: labels.assistant },
  ];

  const isBankOrAdmin = user?.role === 'bank' || user?.role === 'admin';

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={open}
        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 hover:bg-red-50"
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      {open && (
        <div className="fixed inset-x-0 top-[61px] z-50 max-h-[calc(100vh-61px)] overflow-y-auto border-b border-red-100 bg-white px-4 py-4 shadow-xl">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
              {links.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5 text-zinc-800 active:bg-red-50"
                >
                  {item.label}
                </Link>
              ))}

              {isBankOrAdmin && (
                <>
                  <Link
                    href="/bank"
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-red-800"
                  >
                    {labels.bankDashboard}
                  </Link>
                  <Link
                    href="/bank/deliveries"
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5 text-zinc-800"
                  >
                    {labels.deliveries}
                  </Link>
                  <Link
                    href="/bank/verify"
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5 text-zinc-800"
                  >
                    {labels.verifyPickup}
                  </Link>
                </>
              )}
            </div>

            <Link
              href="/sos"
              onClick={() => setOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-3 text-sm font-extrabold text-white shadow-sm"
            >
              <ShieldAlert className="h-4 w-4" />
              {labels.sos}
            </Link>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3">
              <LanguageSwitcher />

              {user ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800">
                    <UserCheck className="h-3.5 w-3.5" />
                    <span className="max-w-[110px] truncate">{user.name}</span>
                  </span>
                  <LogoutButton />
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {labels.signIn}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
