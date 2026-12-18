import { NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ready: false, reason: 'Supabase not configured' }, { status: 503 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ ready: false, reason: 'Admin client unavailable' }, { status: 503 });
  }

  const { error } = await admin.from('blood_banks').select('id').limit(1);
  if (error) {
    return NextResponse.json({ ready: false, reason: error.message }, { status: 503 });
  }

  return NextResponse.json({ ready: true });
}
