'use client';

import { useState } from 'react';
import { Bot, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'What should I eat before donating blood?',
  'How much water should I drink after donation?',
  'Iron-rich vegetarian foods for recovery?',
  'How many days gap is needed between donations?',
];

export function FitnessAssistantClient({ compact = false }: { compact?: boolean }) {
  const t = useTranslations('assistant');
  const locale = useLocale() as 'en' | 'hi' | 'mr';

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: `${t('subtitle')}\n\n${t('disclaimer')}`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const nextHistory = [...messages, { role: 'user' as const, text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          locale,
          history: messages.slice(-6),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Assistant unavailable.');
        return;
      }
      setMessages([...nextHistory, { role: 'assistant', text: json.reply }]);
    } catch {
      setError('Network error while contacting assistant.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={`flex flex-col rounded-3xl border border-red-100 bg-white shadow-sm ${
        compact ? 'h-[430px]' : 'h-[560px]'
      }`}
    >
      <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-2.5 rounded-t-3xl text-[11px] text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <span>{t('disclaimer')}</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-red-600 text-white'
                  : 'border border-zinc-200 bg-zinc-50 text-zinc-800'
              }`}
            >
              {msg.role === 'assistant' && (
                <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase text-red-700">
                  <Bot className="h-3 w-3" /> LifeLink AI
                </div>
              )}
              {msg.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs text-zinc-500">
              Thinking...
            </div>
          </div>
        )}
      </div>

      {!compact && (
        <div className="flex flex-wrap gap-1.5 border-t border-zinc-100 px-4 py-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => sendMessage(q)}
              className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100"
            >
              <Sparkles className="h-3 w-3" />
              {q}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="mx-4 mb-2 rounded-xl bg-red-50 px-3 py-1.5 text-xs text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-2 border-t border-zinc-100 p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('placeholder')}
          className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs outline-none focus:border-red-400 focus:bg-white"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t('send')}</span>
        </button>
      </form>
    </div>
  );
}
