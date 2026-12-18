import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const localeSchema = z.object({
  locale: z.enum(['en', 'hi', 'mr']),
});

export async function POST(req: NextRequest) {
  const parsed = localeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Unsupported language' }, { status: 400 });
  }

  const res = NextResponse.json({ ok: true, locale: parsed.data.locale });
  res.cookies.set('NEXT_LOCALE', parsed.data.locale, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  });
  return res;
}
