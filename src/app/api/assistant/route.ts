import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';

const assistantSchema = z.object({
  message: z.string().trim().min(2, 'Please enter a question').max(800),
  locale: z.enum(['en', 'hi', 'mr']).default('en'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1000),
      })
    )
    .max(10)
    .optional(),
});

const LANGUAGE_LABELS = {
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  mr: 'Marathi (मराठी)',
} as const;

const DISCLAIMER_BY_LOCALE = {
  en: 'Note: This is general wellness information, not medical advice — please consult a doctor for any health conditions or symptoms.',
  hi: 'नोट: यह सामान्य जानकारी है, चिकित्सीय सलाह नहीं — किसी भी स्वास्थ्य समस्या के लिए डॉक्टर से परामर्श करें।',
  mr: 'टीप: ही सामान्य माहिती आहे, वैद्यकीय सल्ला नाही — कोणत्याही आरोग्य समस्येसाठी डॉक्टरांचा सल्ला घ्या.',
} as const;

function buildFallbackReply(message: string, locale: 'en' | 'hi' | 'mr'): string {
  const lower = message.toLowerCase();
  const disclaimer = DISCLAIMER_BY_LOCALE[locale];

  if (locale === 'hi') {
    if (lower.includes('iron') || lower.includes('खाना') || lower.includes('diet') || lower.includes('आहार')) {
      return `रक्तदान से पहले और बाद आयरन से भरपूर आहार जैसे पालक, चुकंदर, गुड़, खजूर, दाल, और विटामिन C (नींबू/संतरा) लें ताकि आयरन अच्छी तरह अवशोषित हो। पर्याप्त पानी पिएं।\n\n${disclaimer}`;
    }
    return `रक्तदान से पहले 500 मिली पानी पिएं, हल्का पौष्टिक भोजन करें, और दान के बाद 15–20 मिनट आराम करें व 24 घंटे भारी व्यायाम से बचें। पुरुष 3 महीने और महिलाएं 4 महीने के अंतराल पर रक्तदान कर सकती हैं।\n\n${disclaimer}`;
  }

  if (locale === 'mr') {
    if (lower.includes('iron') || lower.includes('आहार') || lower.includes('diet')) {
      return `रक्तदानापूर्वी व नंतर पालक, बीट, खजूर, गूळ, डाळी आणि व्हिटॅमिन C युक्त फळे (संत्रे/लिंबू) घ्या. भरपूर पाणी प्या.\n\n${disclaimer}`;
    }
    return `रक्तदानापूर्वी ५०० मिली पाणी प्या आणि हलका आहार घ्या. रक्तदानानंतर १५-२० मिनिटे विश्रांती घ्या आणि २४ तास जड व्यायाम टाळा. पुरुष ३ महिन्यांनी व महिला ४ महिन्यांनी पुन्हा रक्तदान करू शकतात.\n\n${disclaimer}`;
  }

  if (lower.includes('iron') || lower.includes('food') || lower.includes('diet') || lower.includes('eat')) {
    return `Before and after donating blood, eat iron-rich foods such as spinach, dates, jaggery, lentils, beans, and pair them with Vitamin C (citrus/amla) to boost absorption. Avoid fatty meals right before donation and drink plenty of water.\n\n${disclaimer}`;
  }

  if (lower.includes('eligible') || lower.includes('gap') || lower.includes('days') || lower.includes('often')) {
    return `Standard whole-blood donation eligibility in India: age 18–65, weight at least 45 kg, healthy hemoglobin, and a minimum recovery gap of ~3 months (90 days) for men or ~4 months (120 days) for women.\n\n${disclaimer}`;
  }

  return `Pre-donation: drink 500 ml of water, eat a balanced meal 2–3 hours prior, and get good sleep. Post-donation: rest 15–20 minutes, keep the bandage on for a few hours, hydrate well, and avoid heavy lifting for 24 hours.\n\n${disclaimer}`;
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(`assistant:${getClientIp(req.headers)}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many assistant requests. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const parsed = assistantSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid question.' },
      { status: 400 }
    );
  }

  const { message, locale, history = [] } = parsed.data;
  const apiKey = process.env.GEMINI_API_KEY;
  const hasRealKey = Boolean(apiKey && !apiKey.includes('your-'));

  if (!hasRealKey) {
    return NextResponse.json({
      reply: buildFallbackReply(message, locale),
      provider: 'fallback-guidance',
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: apiKey! });
    const systemInstruction = [
      'You are the LifeLink Mumbai Donor Fitness & Eligibility Assistant.',
      'Provide helpful, concise pre-donation and post-donation guidance covering hydration, diet, iron-rich foods, rest, and standard blood donation eligibility intervals (age 18-65, >=45kg, ~3 months men, ~4 months women).',
      'STRICT RULE: You MUST refuse to diagnose medical conditions, interpret lab reports, or prescribe medications.',
      `ALWAYS reply in ${LANGUAGE_LABELS[locale]}.`,
      `ALWAYS end your response with: "${DISCLAIMER_BY_LOCALE[locale]}"`,
    ].join(' ');

    const transcript = history
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
      .join('\n');

    const prompt = transcript
      ? `${transcript}\nUser: ${message}`
      : message;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.4,
      },
    });

    const text = response.text?.trim() || buildFallbackReply(message, locale);
    return NextResponse.json({
      reply: text,
      provider: 'gemini',
    });
  } catch (err) {
    logger.warn('assistant.gemini.fallback', {
      reason: err instanceof Error ? err.message : 'Gemini call failed',
    });
    return NextResponse.json({
      reply: buildFallbackReply(message, locale),
      provider: 'fallback-guidance',
    });
  }
}
