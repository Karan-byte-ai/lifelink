'use client';

import { useState } from 'react';
import { Bot, X } from 'lucide-react';
import { FitnessAssistantClient } from '@/components/FitnessAssistantClient';

export function FloatingAssistantButton() {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open && (
        <div className="mb-3 w-[340px] sm:w-[390px] shadow-2xl rounded-3xl">
          <div className="mb-1 flex justify-end">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Fitness Assistant"
              className="rounded-full bg-zinc-900 p-1.5 text-white shadow hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <FitnessAssistantClient compact />
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle Donor Fitness AI Assistant"
        className="inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-3 text-xs font-bold text-white shadow-lg hover:bg-red-700"
      >
        <Bot className="h-4 w-4" />
        <span>Fitness AI</span>
      </button>
    </div>
  );
}
