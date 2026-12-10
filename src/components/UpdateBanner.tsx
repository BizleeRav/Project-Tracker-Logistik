import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import type { UpdateState } from '../types/logistics';

interface UpdateBannerProps {
  updateState: UpdateState;
  dismissed: boolean;
  onDismiss: () => void;
  onApplyOta: () => void;
  onDownloadApk: () => void;
}

export function UpdateBanner({
  updateState,
  dismissed,
  onDismiss,
  onApplyOta,
  onDownloadApk,
}: UpdateBannerProps) {
  if (dismissed) return null;

  const { status, manifest, progressPct } = updateState;
  if (status !== 'downloading' && status !== 'ota-ready' && status !== 'apk-available') {
    return null;
  }

  return (
    <div className="px-3 pb-2 bg-transparent z-30 shrink-0">
      <div className="max-w-lg mx-auto rounded-2xl bg-slate-900 text-white p-3 shadow-xl border border-slate-700/80">
        {status === 'downloading' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-400" />
                <span>Mengunduh update v{manifest?.version}...</span>
              </span>
              <span className="tabular-nums text-blue-300">{progressPct ?? 0}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all"
                style={{ width: `${Math.min(100, progressPct ?? 0)}%` }}
              />
            </div>
          </div>
        )}

        {status === 'ota-ready' && manifest && (
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Routely v{manifest.version} siap diterapkan</span>
              </div>
              {manifest.notes && (
                <p className="text-[11px] text-slate-300 line-clamp-1 mt-0.5">{manifest.notes}</p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onApplyOta}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold"
              >
                Terapkan
              </button>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Tutup banner update"
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {status === 'apk-available' && manifest && (
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Update APK v{manifest.version} tersedia</span>
              </div>
              <p className="text-[11px] text-slate-300 line-clamp-1 mt-0.5">
                {manifest.notes || 'Pembaruan sistem Android tersedia di GitHub Releases.'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onDownloadApk}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold"
              >
                Unduh APK
              </button>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Tutup banner update"
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

