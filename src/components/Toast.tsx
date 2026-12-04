'use client';

import { AlertCircle, CheckCircle2 } from 'lucide-react';

interface ToastProps {
  message: string | null;
  variant?: 'success' | 'error';
}

export default function Toast({ message, variant = 'success' }: ToastProps) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="safe-toast pointer-events-none fixed left-1/2 z-30 -translate-x-1/2 px-3"
    >
      <div className="flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-zinc-950/90 px-3.5 py-2 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-md">
        {variant === 'error' ? (
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
        )}
        <span className="whitespace-nowrap">{message}</span>
      </div>
    </div>
  );
}
