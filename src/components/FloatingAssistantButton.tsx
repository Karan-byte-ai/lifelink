'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale } from 'next-intl';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const INITIAL_GREETING =
  'Hi! Ask me about blood donation eligibility, blood group compatibility, or how to find donors.';

export function FloatingAssistantButton({
  userBloodGroup = null,
}: {
  userBloodGroup?: string | null;
}) {
  const locale = useLocale() as 'en' | 'hi' | 'mr';
  const [open, setOpen] = useState(false);
  const [sessionId] = useState(
    () => `sess_${Math.random().toString(36).substring(2, 11)}`
  );
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', text: INITIAL_GREETING },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSending) return;
    const text = input.trim();
    if (!text) return;

    setIsSending(true);
    const prevMessages = messages;
    setMessages((prev) => [
      ...prev,
      { role: 'user', text },
      { role: 'assistant', text: 'Thinking...' },
    ]);
    setInput('');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          message: text,
          user_blood_group: userBloodGroup,
          locale,
          history: prevMessages.slice(-10),
        }),
      });

      const data = await response.json().catch(() => ({}));
      const replyText = !response.ok
        ? `Error: ${data.detail || `HTTP ${response.status}`}`
        : data.reply || 'No reply returned from server.';

      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = { role: 'assistant', text: replyText };
        return next;
      });
    } catch {
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = {
          role: 'assistant',
          text: 'Unable to reach the assistant server. Please try again.',
        };
        return next;
      });
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 sm:bottom-5 sm:right-5">
      {open && (
        <div
          className="mb-3 flex h-[min(450px,calc(100vh-90px))] w-[calc(100vw-24px)] max-w-[360px] flex-col overflow-hidden rounded-[14px] border border-[#e0e0e0] bg-white shadow-[0_8px_24px_rgba(0,0,0,0.18)] sm:w-[340px]"
          role="dialog"
          aria-label="BloodLink Assistant"
        >
          <div className="flex items-center justify-between bg-[#c62828] px-4 py-3.5 font-semibold text-white">
            <span className="text-sm">🩸 BloodLink Assistant</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="cursor-pointer border-none bg-transparent text-xl leading-none text-white hover:opacity-80"
            >
              &times;
            </button>
          </div>

          <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto bg-[#fafafa] p-3 text-sm">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`max-w-[85%] whitespace-pre-wrap break-words rounded-[10px] px-3 py-2.5 text-[13.5px] leading-[1.4] ${
                  msg.role === 'user'
                    ? 'self-end bg-[#c62828] text-white'
                    : 'self-start bg-[#eeeeee] text-[#222222]'
                }`}
              >
                {msg.text}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex border-t border-[#e0e0e0] bg-white"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question..."
              autoComplete="off"
              className="flex-1 border-none bg-white p-3 text-sm text-[#222222] outline-none"
            />
            <button
              type="submit"
              disabled={isSending}
              className="cursor-pointer border-none bg-[#c62828] px-4 text-sm font-semibold text-white hover:bg-[#b71c1c] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Send
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle BloodLink Assistant"
        className="float-right cursor-pointer rounded-full border-none bg-[#c62828] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(198,40,40,0.35)] hover:bg-[#b71c1c] md:px-5 md:py-3.5 md:text-[15px]"
      >
        💬 Blood Help
      </button>
    </div>
  );
}
