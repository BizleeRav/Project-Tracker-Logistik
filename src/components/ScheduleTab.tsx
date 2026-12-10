import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import {
  AlertTriangle,
  CalendarClock,
  Download,
  Fuel,
  Route,
  Share2,
  Truck,
} from 'lucide-react';
import { VEHICLE_PRESETS } from '../data/presets';
import { exportRouteCsv, formatWhatsAppSummary } from '../lib/csv';
import { formatDuration, formatKm, formatRupiah } from '../lib/format';
import type { AppSettings, RouteResult, Warehouse } from '../types/logistics';

interface ScheduleTabProps {
  warehouse: Warehouse;
  routeResult: RouteResult | null;
  settings: AppSettings;
  onCalculateRoute: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function ScheduleTab({
  warehouse,
  routeResult,
  settings,
  onCalculateRoute,
  onNotify,
}: ScheduleTabProps) {
  const preset = VEHICLE_PRESETS[settings.vehiclePreset] ?? VEHICLE_PRESETS.cde;

  if (!routeResult) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-slate-50">
        <div className="w-14 h-14 rounded-3xl bg-blue-100 text-blue-700 flex items-center justify-center mb-4">
          <CalendarClock className="w-7 h-7" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900">Belum Ada Jadwal Rute</h2>
        <p className="text-xs text-slate-500 max-w-xs mt-1 mb-5">
          Hitung rute terlebih dahulu untuk melihat jadwal tiba tiap pelanggan, jam pulang, dan rincian biaya operasional.
        </p>
        <button
          type="button"
          onClick={onCalculateRoute}
          className="px-5 py-3 rounded-2xl bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-700/20 flex items-center gap-2"
        >
          <Route className="w-4 h-4" />
          <span>Hitung Rute Sekarang</span>
        </button>
      </div>
    );
  }

  const handleShareSummary = async () => {
    const text = formatWhatsAppSummary(routeResult, warehouse);
    try {
      if (Capacitor.isNativePlatform()) {
        await Share.share({
          title: 'Jadwal Distribusi Routely',
          text,
          dialogTitle: 'Bagikan Jadwal Rute',
        });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: 'Jadwal Distribusi Routely', text });
        return;
      }
    } catch {
      // User cancelled share or share unavailable -> fallback to clipboard
    }

    try {
      await navigator.clipboard.writeText(text);
      onNotify('success', 'Ringkasan jadwal disalin ke clipboard (siap paste ke WhatsApp).');
    } catch {
      onNotify('error', 'Gagal membagikan atau menyalin ringkasan.');
    }
  };

  const handleExportCsv = async () => {
    const csv = exportRouteCsv(routeResult, warehouse);
    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({
          title: 'Export Jadwal CSV Routely',
          text: csv,
          dialogTitle: 'Bagikan / Simpan Data CSV',
        });
        return;
      } catch {
        // Fallback to download/clipboard
      }
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jadwal-routely-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', 'File CSV jadwal perjalanan diunduh.');
  };

  const { summary } = routeResult;
  const overloaded = summary.capacityPct > 100;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 pb-6">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 py-3 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-extrabold text-slate-900">Jadwal & Biaya</h1>
          <p className="text-[11px] text-slate-500">
            {warehouse.name} · Berangkat {summary.departureTime}
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
            routeResult.providerUsed === 'tomtom'
              ? 'bg-emerald-50 text-emerald-700'
              : routeResult.providerUsed === 'here'
                ? 'bg-amber-50 text-amber-800'
                : 'bg-blue-50 text-blue-700'
          }`}
        >
          {routeResult.providerUsed.toUpperCase()}
          {routeResult.liveTrafficUsed ? ' · Live' : ' · Simulasi'}
        </span>
      </div>

      <div className="p-4 space-y-4 max-w-2xl mx-auto">
        {routeResult.fallbackReason && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-3 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{routeResult.fallbackReason}</span>
          </div>
        )}

        {/* 2x2 KPI Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
            <div className="text-[11px] text-slate-500 font-medium">Total Jarak Tempuh</div>
            <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
              {formatKm(summary.totalDistanceKm)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {routeResult.orderedStops.length} pelanggan
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
            <div className="text-[11px] text-slate-500 font-medium">
              {routeResult.returnToWarehouse ? 'Estimasi Jam Pulang' : 'Estimasi Selesai'}
            </div>
            <div className="text-lg font-extrabold text-emerald-700 tabular-nums mt-0.5">
              {summary.returnTime}
              {summary.returnDayOffset > 0 && (
                <span className="text-xs ml-1">+{summary.returnDayOffset}h</span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Total {formatDuration(summary.totalDurationMin)}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
            <div className="text-[11px] text-slate-500 font-medium">Waktu Jalan & Bongkar</div>
            <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-1">
              {formatDuration(summary.totalDriveMin)} jalan
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
              {formatDuration(summary.totalServiceMin)} bongkar muat
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-blue-200/80 p-3.5 shadow-xs bg-linear-to-br from-white to-blue-50/40">
            <div className="text-[11px] text-blue-700 font-semibold">Total Estimasi Biaya</div>
            <div className="text-base font-extrabold text-blue-900 tabular-nums mt-1">
              {formatRupiah(summary.totalCostRp)}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
              BBM {summary.fuelLiters.toFixed(1)} L
            </div>
          </div>
        </div>

        {/* Capacity Bar */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-blue-700" />
              <span>Kapasitas {preset.shortName}</span>
            </span>
            <span
              className={`font-bold tabular-nums ${
                overloaded ? 'text-rose-600' : 'text-slate-700'
              }`}
            >
              {summary.totalLoadKg} / {preset.capacityKg} kg ({Math.round(summary.capacityPct)}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                overloaded ? 'bg-rose-500' : 'bg-blue-600'
              }`}
              style={{ width: `${Math.min(100, summary.capacityPct)}%` }}
            />
          </div>
          {overloaded && (
            <p className="text-[11px] text-rose-600 font-medium mt-1.5">
              Muatan melebihi kapasitas armada ({preset.capacityKg} kg). Pertimbangkan ganti armada di Pengaturan.
            </p>
          )}
        </section>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleShareSummary}
            className="py-2.5 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
          >
            <Share2 className="w-4 h-4" />
            <span>Bagikan Jadwal</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="py-2.5 px-3 rounded-2xl bg-white border border-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>

        {/* Route Legs Table Cards */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Rincian Segmen Perjalanan
          </h2>
          {routeResult.legs.map((leg) => {
            const isReturn = leg.toType === 'warehouse';
            return (
              <div
                key={`${leg.sequence}-${leg.toName}`}
                className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-bold text-white flex items-center justify-center shrink-0 ${
                        isReturn ? 'bg-emerald-600' : 'bg-blue-700'
                      }`}
                    >
                      {isReturn ? '🏁' : leg.sequence}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400 truncate">
                        Dari {leg.fromName}
                      </div>
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {isReturn ? `Kembali ke ${leg.toName}` : leg.toName}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-xs font-extrabold text-blue-700">
                      Tiba {leg.arriveTime}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Berangkat {leg.departTime}
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                  <span>
                    {formatKm(leg.distanceKm)} · {formatDuration(leg.driveDurationMin)}
                  </span>
                  {!isReturn ? (
                    <span>
                      Bongkar {leg.serviceTimeMin} mnt → Lanjut{' '}
                      <strong className="text-slate-800">{leg.nextDepartTime}</strong>
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-semibold">Rute Selesai</span>
                  )}
                  <span className="font-semibold text-slate-800">
                    {formatRupiah(leg.fuelCostRp)}
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        {/* Cost Breakdown Card */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-1">
            <Fuel className="w-4 h-4 text-blue-700" />
            <span>Rincian Estimasi Biaya Operasional</span>
          </div>
          <div className="flex justify-between text-xs text-slate-600 tabular-nums">
            <span>
              BBM ({summary.fuelLiters.toFixed(1)} L × {formatRupiah(settings.fuelPricePerLiter)})
            </span>
            <span className="font-semibold text-slate-900">{formatRupiah(summary.fuelCostRp)}</span>
          </div>
          <div className="flex justify-between text-xs text-slate-600 tabular-nums">
            <span>Tol & Parkir</span>
            <span className="font-semibold text-slate-900">
              {formatRupiah(summary.tollAndParkingRp)}
            </span>
          </div>
          <div className="flex justify-between text-xs text-slate-600 tabular-nums">
            <span>Biaya Tetap / Uang Jalan Driver</span>
            <span className="font-semibold text-slate-900">
              {formatRupiah(summary.fixedCostRp)}
            </span>
          </div>
          <div className="border-t border-slate-100 pt-2 flex justify-between text-sm font-extrabold text-blue-900 tabular-nums">
            <span>Total Biaya Perjalanan</span>
            <span>{formatRupiah(summary.totalCostRp)}</span>
          </div>
        </section>
      </div>
    </div>
  );
}

