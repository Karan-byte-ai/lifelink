import { redirect } from 'next/navigation';
import { getCurrentUserProfile } from '@/lib/auth';
import { AuthForm } from '@/components/AuthForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await getCurrentUserProfile();
  if (user) {
    redirect(user.role === 'donor' ? '/donor/dashboard' : '/');
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
          Sign In to LifeLink Mumbai
        </h1>
        <p className="text-sm text-zinc-600">
          Sign in with your account or choose a Demo Mode role to explore immediately.
        </p>
      </div>
      <AuthForm />
    </div>
  );
}
