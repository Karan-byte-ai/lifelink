import Link from 'next/link';
import { LogIn, PackageCheck } from 'lucide-react';
import { getCurrentUserProfile } from '@/lib/auth';
import { BankVerifyClient } from '@/components/BankVerifyClient';

export const dynamic = 'force-dynamic';

export default async function BankVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ deliveryId?: string }>;
}) {
  const user = await getCurrentUserProfile();
  const sp = await searchParams;

  if (!user || !['bank', 'admin'].includes(user.role)) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <LogIn className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-zinc-900">Blood Bank Staff Login Required</h1>
        <p className="text-sm text-zinc-600">
          Sign in as Blood Bank Staff (or Admin) to verify rider pickup codes and hand over sealed
          blood units.
        </p>
        <Link
          href="/login"
          className="inline-block rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
        >
          Sign In / Demo Bank Staff →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
            <PackageCheck className="h-3.5 w-3.5" />
            Blood Bank Staff · Cold-Box Handover
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
            Verify Rider Pickup Code
          </h1>
        </div>
        <Link
          href="/bank/deliveries"
          className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
        >
          ← Pending Deliveries
        </Link>
      </div>

      <BankVerifyClient initialDeliveryId={sp.deliveryId ?? ''} />
    </div>
  );
}
