'use client';

import { useEffect, useRef, useState } from 'react';
import { Send, ShieldAlert, Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'Am I eligible to donate blood?',
  'Explain O- and AB+ blood group compatibility',
  'What should I eat and drink before donating?',
  'I need urgent blood in Mumbai, what should I do?',
];

export function FitnessAssistantClient({
  userBloodGroup = null,
}: {
  userBloodGroup?: string | null;
}) {
  const t = useTranslations('assistant');
  const locale = useLocale() as 'en' | 'hi' | 'mr';

  const [sessionId] = useState(
    () => `sess_${Math.random().toString(36).substring(2, 11)}`
  );
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hi! Ask me about blood donation eligibility, blood group compatibility, or how to find donors.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const prevMessages = messages;
    setMessages((prev) => [
      ...prev,
      { role: 'user', text: trimmed },
      { role: 'assistant', text: 'Thinking...' },
    ]);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          message: trimmed,
          user_blood_group: userBloodGroup,
          locale,
          history: prevMessages.slice(-10),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg = data.detail || `HTTP ${res.status}`;
        setError(errMsg);
        setMessages((prev) => prev.slice(0, -1));
        return;
      }

      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = {
          role: 'assistant',
          text: data.reply || 'No reply returned from server.',
        };
        return next;
      });
    } catch {
      setError('Unable to reach the assistant server.');
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-[560px] flex-col overflow-hidden rounded-2xl border border-[#e0e0e0] bg-white shadow-sm">
      <div className="flex items-center justify-between bg-[#c62828] px-4 py-3 text-white">
        <span className="font-semibold text-sm">🩸 BloodLink Assistant</span>
        {userBloodGroup && (
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold">
            Group: {userBloodGroup}
          </span>
        )}
      </div>

      <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-[11px] text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <span>{t('disclaimer')}</span>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto bg-[#fafafa] p-4">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`max-w-[82%] whitespace-pre-wrap break-words rounded-[10px] px-3.5 py-2.5 text-sm leading-relaxed ${
              msg.role === 'user'
                ? 'self-end bg-[#c62828] text-white'
                : 'self-start bg-[#eeeeee] text-[#222222]'
            }`}
          >
            {msg.text}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="flex flex-wrap gap-1.5 border-t border-zinc-100 bg-white px-4 py-2">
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
        className="flex border-t border-[#e0e0e0] bg-white"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question..."
          className="flex-1 border-none bg-white px-4 py-3 text-sm text-[#222222] outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 bg-[#c62828] px-5 text-sm font-semibold text-white hover:bg-[#b71c1c] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
