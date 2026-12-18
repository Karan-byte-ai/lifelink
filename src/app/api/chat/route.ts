import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';

const BLOOD_BOT_RULES = `
You are 'BloodLink Assistant', a calm, helpful blood donation assistant.
Rules:
1. Answer questions about donation eligibility (generally age 18-65, weight over 50 kg, good general health, 3-month gap between whole blood donations; 4 months for women).
2. Explain blood group compatibility accurately (O- is universal donor; AB+ is universal recipient).
3. If someone needs urgent blood, ask for their Blood Group, City/Hospital, and remind them to use the main website's 'Find Blood' or 'Emergency SOS' feature.
4. Keep replies concise and easy to read on a small chat window.
5. Never give medical diagnoses; always advise confirming with blood bank staff and note this is not medical advice.
`.trim();

const LANGUAGE_LABELS = {
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  mr: 'Marathi (मराठी)',
} as const;

interface StoredTurn {
  role: 'user' | 'model';
  parts: { text: string }[];
}

declare global {
  // eslint-disable-next-line no-var
  var __bloodLinkChatSessions: Map<string, StoredTurn[]> | undefined;
}

function getSessionStore(): Map<string, StoredTurn[]> {
  if (!globalThis.__bloodLinkChatSessions) {
    globalThis.__bloodLinkChatSessions = new Map();
  }
  return globalThis.__bloodLinkChatSessions;
}

const chatSchema = z.object({
  session_id: z.string().trim().min(1).max(120).default('default_session'),
  message: z.string().trim().min(1, 'Message cannot be empty.').max(1000),
  user_blood_group: z.string().trim().max(10).nullable().optional(),
  locale: z.enum(['en', 'hi', 'mr']).default('en'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1500),
      })
    )
    .max(20)
    .optional(),
});

function hasConfiguredGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && !key.includes('your-'));
}

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    gemini_configured: hasConfiguredGeminiKey(),
  });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(`chat:${getClientIp(req.headers)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { status: 'error', detail: 'Too many requests. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const parsed = chatSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      {
        status: 'error',
        detail: parsed.error.issues[0]?.message ?? 'Message cannot be empty.',
      },
      { status: 400 }
    );
  }

  const { session_id, message, user_blood_group, locale, history } = parsed.data;

  if (!hasConfiguredGeminiKey()) {
    return NextResponse.json({
      status: 'offline',
      reply:
        'AI Assistant is not configured on this server yet. Please use the main Find Blood or Emergency SOS page.',
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    const store = getSessionStore();

    // Use server-side session memory, seeded from client history on cold starts
    let sessionHistory = store.get(session_id);
    if (!sessionHistory) {
      sessionHistory = (history ?? []).map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.text }],
      }));
      store.set(session_id, sessionHistory);
    }

    const contextSuffix = user_blood_group
      ? ` [User profile blood group: ${user_blood_group}]`
      : '';
    const userPrompt = `${message}${contextSuffix}`;

    const systemInstruction =
      locale === 'en'
        ? BLOOD_BOT_RULES
        : `${BLOOD_BOT_RULES}\n6. Reply in ${LANGUAGE_LABELS[locale]}.`;

    const contents: StoredTurn[] = [
      ...sessionHistory.slice(-16),
      { role: 'user', parts: [{ text: userPrompt }] },
    ];

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents,
      config: {
        systemInstruction,
        temperature: 0.3,
      },
    });

    const reply =
      response.text?.trim() ||
      "Sorry, I couldn't generate a reply right now. Please try again or use Find Blood.";

    sessionHistory.push(
      { role: 'user', parts: [{ text: userPrompt }] },
      { role: 'model', parts: [{ text: reply }] }
    );
    if (sessionHistory.length > 24) {
      sessionHistory.splice(0, sessionHistory.length - 24);
    }
    store.set(session_id, sessionHistory);

    return NextResponse.json({ status: 'success', reply });
  } catch (err) {
    console.error('[Chatbot Error]:', err);
    logger.error('chatbot.gemini.error', {
      reason: err instanceof Error ? err.message : 'Unknown error',
    });
    return NextResponse.json({
      status: 'error',
      reply:
        "Sorry, I'm having trouble connecting right now. Please try again or search blood banks directly on the site.",
    });
  }
}
