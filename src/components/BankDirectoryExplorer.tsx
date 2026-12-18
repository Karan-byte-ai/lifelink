'use client';

import { useMemo, useState } from 'react';
import { Building2, Clock, MapPin, Phone, Search } from 'lucide-react';
import { ALL_BLOOD_GROUPS, getFreshnessStatus } from '@/lib/blood';
import type { BankWithStock, BloodGroup } from '@/types/database';

interface Props {
  initialBanks: BankWithStock[];
  dataSource: 'supabase' | 'local-fallback';
}

export function BankDirectoryExplorer({ initialBanks, dataSource }: Props) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'gov' | 'private'>('all');
  const [selectedGroup, setSelectedGroup] = useState<BloodGroup | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  const filteredBanks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialBanks.filter((bank) => {
      if (typeFilter !== 'all' && bank.type !== typeFilter) return false;
      if (q) {
        const hay = `${bank.name} ${bank.hospital} ${bank.address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (selectedGroup !== 'ALL') {
        const units = bank.stock[selectedGroup]?.units ?? 0;
        if (units <= 0) return false;
      }
      return true;
    });
  }, [initialBanks, typeFilter, selectedGroup, search]);

  const govCount = initialBanks.filter((b) => b.type === 'gov').length;
  const privateCount = initialBanks.filter((b) => b.type === 'private').length;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              typeFilter === 'all'
                ? 'bg-red-600 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            All ({initialBanks.length})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('gov')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              typeFilter === 'gov'
                ? 'bg-emerald-700 text-white'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            Government ({govCount})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('private')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              typeFilter === 'private'
                ? 'bg-sky-700 text-white'
                : 'bg-sky-50 text-sky-800 hover:bg-sky-100'
            }`}
          >
            Private ({privateCount})
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Mumbai area or hospital..."
              aria-label="Search Mumbai blood banks"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-3 text-sm text-zinc-900 outline-none focus:border-red-400 focus:bg-white sm:w-64"
            />
          </div>

          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value as BloodGroup | 'ALL')}
            aria-label="Filter by available blood group"
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-800 outline-none focus:border-red-400 focus:bg-white"
          >
            <option value="ALL">All Blood Groups</option>
            {ALL_BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                Has {g} in stock
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-zinc-500 px-1">
        <span>
          Showing <strong className="text-zinc-800">{filteredBanks.length}</strong> real Mumbai
          facilities · Source:{' '}
          <strong className="text-zinc-800">
            {dataSource === 'supabase' ? 'Supabase Live (PostgreSQL)' : 'Local Fallback (Demo Store)'}
          </strong>
        </span>
        <span className="rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200">
          Demo data (simulated stock) · Blood is not sold (processing fees only)
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {filteredBanks.map((bank) => {
          const freshness = getFreshnessStatus(bank.last_updated);
          const freshnessClasses =
            freshness.tier === 'fresh'
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
              : freshness.tier === 'aging'
                ? 'bg-amber-50 text-amber-700 ring-amber-200'
                : 'bg-red-50 text-red-700 ring-red-200';

          return (
            <article
              key={bank.id}
              className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:border-red-200"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                          bank.type === 'gov'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {bank.type === 'gov' ? 'Government' : 'Private'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${freshnessClasses}`}
                      >
                        <Clock className="h-3 w-3" />
                        {freshness.label}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-zinc-900">{bank.name}</h3>
                    <p className="flex items-center gap-1.5 text-xs text-zinc-600 mt-0.5">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      {bank.hospital}
                    </p>
                  </div>

                  <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-600">
                    Demo data
                  </span>
                </div>

                <p className="mt-2 flex items-start gap-1.5 text-xs text-zinc-500">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                  <span>{bank.address}</span>
                </p>
                {bank.phone && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-600">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                    <span>{bank.phone}</span>
                  </p>
                )}
              </div>

              <div className="mt-4 border-t border-zinc-100 pt-3">
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                  {ALL_BLOOD_GROUPS.map((group) => {
                    const units = bank.stock[group]?.units ?? 0;
                    const boxClass =
                      units === 0
                        ? 'border-red-200 bg-red-50/70 text-red-700'
                        : units <= 2
                          ? 'border-amber-200 bg-amber-50/80 text-amber-800'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-800';
                    const isHighlighted = selectedGroup === group;

                    return (
                      <div
                        key={group}
                        className={`rounded-lg border px-1.5 py-1.5 text-center ${boxClass} ${
                          isHighlighted ? 'ring-2 ring-red-500' : ''
                        }`}
                      >
                        <div className="text-[11px] font-bold">{group}</div>
                        <div className="text-xs font-semibold">{units}u</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
