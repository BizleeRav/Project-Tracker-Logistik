import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export function Toast({ toast }: { toast: ToastMessage | null }) {
  if (!toast) return null;

  const styles =
    toast.type === 'success'
      ? 'bg-slate-900 text-white border-emerald-500/40'
      : toast.type === 'error'
        ? 'bg-rose-600 text-white border-rose-400/40'
        : 'bg-slate-900 text-white border-blue-400/40';

  const Icon =
    toast.type === 'success'
      ? CheckCircle2
      : toast.type === 'error'
        ? AlertCircle
        : Info;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4">
      <div
        className={`flex items-center gap-2.5 max-w-md px-4 py-2.5 rounded-2xl shadow-xl border text-xs font-medium leading-snug animate-[fadeIn_0.2s_ease-out] ${styles}`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span>{toast.text}</span>
      </div>
    </div>
  );
}

