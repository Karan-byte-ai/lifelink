'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { Globe } from 'lucide-react';

const LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हि' },
  { code: 'mr', label: 'म' },
] as const;

export function LanguageSwitcher() {
  const router = useRouter();
  const currentLocale = useLocale();
  const [switching, setSwitching] = useState(false);

  async function changeLocale(next: 'en' | 'hi' | 'mr') {
    if (next === currentLocale || switching) return;
    setSwitching(true);
    try {
      await fetch('/api/locale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: next }),
      });
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-xl border border-zinc-200 bg-zinc-50 p-0.5"
      role="group"
      aria-label="Language switcher"
    >
      <Globe className="mx-1.5 h-3.5 w-3.5 text-zinc-500 hidden sm:block" />
      {LANGUAGES.map((lang) => {
        const active = currentLocale === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            disabled={switching}
            onClick={() => changeLocale(lang.code)}
            className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
              active
                ? 'bg-red-600 text-white'
                : 'text-zinc-600 hover:bg-white hover:text-zinc-900'
            }`}
          >
            {lang.label}
          </button>
        );
      })}
    </div>
  );
}
