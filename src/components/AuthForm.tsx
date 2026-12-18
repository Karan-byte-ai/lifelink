'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, ShieldCheck, Sparkles, UserPlus, LogIn } from 'lucide-react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { DEMO_ACCOUNTS } from '@/lib/demo-accounts';
import type { UserRole } from '@/types/database';

export function AuthForm() {
  const router = useRouter();
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'patient' | 'donor'>('patient');
  const [loading, setLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      if (!supabase) {
        setError('Supabase is not configured in .env.local.');
        return;
      }
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) {
        setError(signInErr.message);
        return;
      }
      router.refresh();
      router.push('/');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, phone, role }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not create account.');
        return;
      }
      router.refresh();
      router.push(json.redirectTo || '/');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(targetRole: UserRole) {
    setError(null);
    setDemoLoadingRole(targetRole);
    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: targetRole }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Demo login failed.');
        return;
      }
      router.refresh();
      router.push(json.redirectTo || '/');
    } finally {
      setDemoLoadingRole(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Left: Standard Sign In / Sign Up */}
      <div className="rounded-3xl border border-red-100 bg-white p-6 shadow-sm">
        <div className="flex gap-2 rounded-2xl bg-zinc-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setError(null);
            }}
            className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${
              tab === 'signin'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('signup');
              setError(null);
            }}
            className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${
              tab === 'signup'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 ring-1 ring-red-200">
            {error}
          </div>
        )}

        {tab === 'signin' ? (
          <form onSubmit={handleSignIn} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignUp} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-zinc-700">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Siddharth Nair"
                className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700">
                  Mobile (10 digits)
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9820012345"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Account Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'patient' | 'donor')}
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-red-400 focus:bg-white"
                >
                  <option value="patient">Patient / Family</option>
                  <option value="donor">Blood Donor</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              {loading ? 'Creating account...' : 'Create LifeLink Account'}
            </button>
          </form>
        )}

        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          Donor phone numbers and exact street addresses are never shown publicly.
        </p>
      </div>

      {/* Right: Demo Mode Sample Accounts */}
      <div className="rounded-3xl border border-red-200 bg-gradient-to-br from-red-50/70 to-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
            <Sparkles className="h-3.5 w-3.5" />
            Demo Mode · One-Click Accounts
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-600">
            <KeyRound className="h-3 w-3" /> DemoUser@123
          </span>
        </div>
        <p className="mt-2 text-xs text-zinc-600">
          Instantly sign in as any Mumbai role to test donor eligibility, reservations, bank staff
          controls, and admin campaigns.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((acct) => (
            <button
              key={acct.role}
              type="button"
              disabled={demoLoadingRole !== null}
              onClick={() => handleDemoLogin(acct.role)}
              className="flex flex-col items-start justify-between rounded-2xl border border-red-100 bg-white p-3.5 text-left shadow-xs transition hover:border-red-300 hover:bg-red-50/40 disabled:opacity-60"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                    {acct.role}
                  </span>
                  <span className="text-xs font-bold text-zinc-900">{acct.label}</span>
                </div>
                <p className="mt-1.5 text-[11px] text-zinc-600">{acct.description}</p>
              </div>
              <div className="mt-2.5 flex w-full items-center justify-between border-t border-zinc-100 pt-2 text-[11px]">
                <span className="font-mono text-zinc-500 truncate">{acct.email}</span>
                <span className="font-semibold text-red-700 shrink-0">
                  {demoLoadingRole === acct.role ? 'Signing in...' : 'Use account →'}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
