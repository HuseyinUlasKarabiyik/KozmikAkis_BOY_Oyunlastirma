import { Sparkles, X, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ToastMessage } from '../types';

interface Props {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function SystemToasts({ toasts, onDismiss }: Props) {
  if (toasts.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Sistem Bildirimleri"
      aria-live="polite"
      aria-atomic="false"
      className="fixed top-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((t) => {
        const isGold = t.variant === 'gold';
        const isError = t.variant === 'error';
        const isSuccess = t.variant === 'success';
        return (
          <div
            key={t.id}
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto rounded-lg p-3.5 text-sm shadow-2xl border backdrop-blur-md transition-all ${
              isGold
                ? 'bg-amber-950/90 border-amber-400/60 text-amber-100'
                : isError
                ? 'bg-rose-950/90 border-rose-400/60 text-rose-100'
                : isSuccess
                ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-100'
                : 'orv-window text-sky-100'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                {isError ? (
                  <AlertTriangle aria-hidden="true" className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : isSuccess ? (
                  <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Sparkles
                    aria-hidden="true"
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      isGold ? 'text-amber-400' : 'text-sky-400'
                    }`}
                  />
                )}
                <div>
                  <div className="orv-badge text-[11px] opacity-90 mb-0.5">
                    [ {t.title} ]
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">{t.message}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                className="opacity-60 hover:opacity-100 p-0.5 cursor-pointer"
                aria-label={`${t.title} bildirimini kapat`}
              >
                <X aria-hidden="true" className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
