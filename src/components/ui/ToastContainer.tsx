import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useFinanceStore } from '@/src/store/useFinanceStore';

export function ToastContainer() {
  const toasts = useFinanceStore((s) => s.toasts);
  const dismissToast = useFinanceStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.kind === 'success'
            ? CheckCircle2
            : toast.kind === 'error'
            ? XCircle
            : Info;
        const iconColor =
          toast.kind === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : toast.kind === 'error'
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-sky-600 dark:text-sky-400';

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg text-sm text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
              <span className="truncate">{toast.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {toast.onUndo && toast.undoLabel && (
                <button
                  type="button"
                  onClick={async () => {
                    await toast.onUndo?.();
                    dismissToast(toast.id);
                  }}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline px-1.5 py-1"
                >
                  {toast.undoLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
