import {
  Download,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import {
  HERE_MONTHLY_LIMIT,
  TOMTOM_DAILY_LIMIT,
  VEHICLE_PRESETS,
} from '../data/presets';
import { fetchJson } from '../lib/http';
import type {
  AppSettings,
  QuotaState,
  RoutingMode,
  UpdateState,
  VehiclePresetId,
} from '../types/logistics';
import { UPDATE_REPO } from '../version';

interface SettingsTabProps {
  settings: AppSettings;
  quota: QuotaState;
  updateState: UpdateState;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetQuota: () => void;
  onCheckUpdate: () => void;
  onApplyOta: () => void;
  onDownloadApk: () => void;
}

const ROUTING_MODES: Array<{
  id: RoutingMode;
  title: string;
  badge: string;
  desc: string;
}> = [
  {
    id: 'auto',
    title: 'Auto Hybrid (Disarankan)',
    badge: 'Smart Fallback',
    desc: 'TomTom Live Traffic → cadangan HERE Truck → cadangan OSRM gratis unlimited.',
  },
  {
    id: 'osrm',
    title: 'OSRM (Gratis Unlimited)',
    badge: 'Tanpa API Key',
    desc: 'Langsung jalan gratis tanpa batas kuota. Pakai kecepatan normal + buffer macet.',
  },
  {
    id: 'tomtom',
    title: 'TomTom (Live Traffic)',
    badge: '2.500/hari',
    desc: 'Fokus estimasi macet real-time dengan kuota gratis reset setiap hari.',
  },
  {
    id: 'here',
    title: 'HERE (Mode Truk)',
    badge: '30.000/bulan',
    desc: 'Rute khusus truk sesuai dimensi/berat kendaraan + live traffic.',
  },
];

export function SettingsTab({
  settings,
  quota,
  updateState,
  onUpdateSettings,
  onResetQuota,
  onCheckUpdate,
  onApplyOta,
  onDownloadApk,
}: SettingsTabProps) {
  const [showTomTomKey, setShowTomTomKey] = useState(false);
  const [showHereKey, setShowHereKey] = useState(false);
  const [proxyTestState, setProxyTestState] = useState<{
    loading: boolean;
    error?: string;
    providers?: { tomtom: boolean; here: boolean; osrm: boolean };
  }>({ loading: false });

  const handleTestProxy = async () => {
    const base = settings.proxyBaseUrl.trim().replace(/\/+$/, '');
    if (!base) {
      setProxyTestState({ loading: false, error: 'Masukkan URL Vercel terlebih dahulu.' });
      return;
    }
    setProxyTestState({ loading: true });
    try {
      const res = await fetchJson<{
        ok: boolean;
        providers: { tomtom: boolean; here: boolean; osrm: boolean };
      }>(`${base}/api/health`, { timeoutMs: 10000 });
      setProxyTestState({ loading: false, providers: res.providers });
    } catch {
      setProxyTestState({
        loading: false,
        error: 'Gagal terhubung ke /api/health. Pastikan URL Vercel benar.',
      });
    }
  };

  const activePreset = VEHICLE_PRESETS[settings.vehiclePreset] ?? VEHICLE_PRESETS.cde;

  const handleSelectVehicle = (id: VehiclePresetId) => {
    const preset = VEHICLE_PRESETS[id];
    onUpdateSettings({
      vehiclePreset: id,
      fuelKmPerLiter: preset.fuelKmPerLiter,
    });
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 pb-6">
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 py-3">
        <h1 className="text-base font-extrabold text-slate-900">Pengaturan Sistem</h1>
        <p className="text-[11px] text-slate-500">
          Mode Hybrid OSM · OSRM · TomTom · HERE & Profil Armada
        </p>
      </div>

      <div className="p-4 space-y-5 max-w-2xl mx-auto">
        {/* Routing Engine Mode */}
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Mesin Rute Hybrid</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {ROUTING_MODES.map((m) => {
              const selected = settings.routingMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateSettings({ routingMode: m.id })}
                  className={`text-left p-3.5 rounded-2xl border transition ${
                    selected
                      ? 'bg-blue-50/70 border-blue-600 ring-1 ring-blue-600'
                      : 'bg-white border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{m.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        selected
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {m.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{m.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* API Keys & Quota Monitor */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <KeyRound className="w-4 h-4 text-blue-700" />
              <span>API Key & Pemakaian Kuota</span>
            </div>
            <button
              type="button"
              onClick={onResetQuota}
              className="text-[11px] font-semibold text-blue-700"
            >
              Reset Counter
            </button>
          </div>

          {/* TomTom */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label className="font-bold text-slate-700">TomTom API Key (Opsional)</label>
              <span className="text-slate-500 tabular-nums">
                {quota.tomtomCount} / {TOMTOM_DAILY_LIMIT} hari ini
              </span>
            </div>
            <div className="flex gap-1.5">
              <input
                type={showTomTomKey ? 'text' : 'password'}
                value={settings.tomtomApiKey}
                onChange={(e) => onUpdateSettings({ tomtomApiKey: e.target.value })}
                placeholder="Tempel API Key dari developer.tomtom.com"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowTomTomKey((v) => !v)}
                className="px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600"
              >
                {showTomTomKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full"
                style={{
                  width: `${Math.min(100, (quota.tomtomCount / TOMTOM_DAILY_LIMIT) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* HERE */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label className="font-bold text-slate-700">HERE API Key (Opsional)</label>
              <span className="text-slate-500 tabular-nums">
                {quota.hereCount} / {HERE_MONTHLY_LIMIT.toLocaleString('id-ID')} bulan ini
              </span>
            </div>
            <div className="flex gap-1.5">
              <input
                type={showHereKey ? 'text' : 'password'}
                value={settings.hereApiKey}
                onChange={(e) => onUpdateSettings({ hereApiKey: e.target.value })}
                placeholder="Tempel API Key dari platform.here.com"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowHereKey((v) => !v)}
                className="px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600"
              >
                {showHereKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full"
                style={{
                  width: `${Math.min(100, (quota.hereCount / HERE_MONTHLY_LIMIT) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* Team Server Proxy (Vercel) */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Server className="w-3.5 h-3.5 text-blue-700" />
                <span>Server Proxy Tim (Vercel)</span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                Maks. 10 User
              </span>
            </div>
            <div className="flex gap-1.5">
              <input
                type="url"
                value={settings.proxyBaseUrl}
                onChange={(e) => {
                  onUpdateSettings({ proxyBaseUrl: e.target.value });
                  setProxyTestState({ loading: false });
                }}
                placeholder="https://nama-project.vercel.app"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
              />
              <button
                type="button"
                onClick={handleTestProxy}
                disabled={proxyTestState.loading}
                className="px-3 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold disabled:opacity-50 shrink-0"
              >
                {proxyTestState.loading ? 'Tes...' : 'Tes Koneksi'}
              </button>
            </div>
            {proxyTestState.error && (
              <div className="text-[11px] text-rose-600 font-medium">
                {proxyTestState.error}
              </div>
            )}
            {proxyTestState.providers && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    proxyTestState.providers.tomtom
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  TomTom: {proxyTestState.providers.tomtom ? 'Aktif' : 'Belum diset'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    proxyTestState.providers.here
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  HERE: {proxyTestState.providers.here ? 'Aktif' : 'Belum diset'}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                  OSRM: Aktif
                </span>
              </div>
            )}
            <p className="text-[11px] text-slate-400">
              Jika diisi, API Key TomTom & HERE diambil aman dari server Vercel tanpa perlu isi key di HP.
            </p>
          </div>
        </section>

        {/* Fleet Vehicle Preset */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <Truck className="w-4 h-4 text-blue-700" />
            <span>Profil Armada</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(VEHICLE_PRESETS) as VehiclePresetId[]).map((id) => {
              const p = VEHICLE_PRESETS[id];
              const active = settings.vehiclePreset === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectVehicle(id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    active
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {p.shortName}
                </button>
              );
            })}
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3 text-[11px] text-slate-600 space-y-0.5">
            <div className="font-bold text-slate-900">{activePreset.name}</div>
            <div>{activePreset.description}</div>
            <div className="tabular-nums text-slate-500">
              Kapasitas {activePreset.capacityKg} kg · Dimensi{' '}
              {(activePreset.lengthCm / 100).toFixed(1)}m ×{' '}
              {(activePreset.widthCm / 100).toFixed(1)}m ×{' '}
              {(activePreset.heightCm / 100).toFixed(1)}m
            </div>
          </div>
        </section>

        {/* Cost & Time Parameters */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <Gauge className="w-4 h-4 text-blue-700" />
            <span>Parameter Biaya & Estimasi Waktu</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Harga BBM (Rp/L)</label>
              <input
                type="number"
                value={settings.fuelPricePerLiter}
                onChange={(e) =>
                  onUpdateSettings({ fuelPricePerLiter: Number(e.target.value) || 0 })
                }
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Konsumsi (km/L)</label>
              <input
                type="number"
                step="0.5"
                value={settings.fuelKmPerLiter}
                onChange={(e) =>
                  onUpdateSettings({ fuelKmPerLiter: Number(e.target.value) || 1 })
                }
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Tol & Parkir (Rp)</label>
              <input
                type="number"
                value={settings.tollAndParkingRp}
                onChange={(e) =>
                  onUpdateSettings({ tollAndParkingRp: Number(e.target.value) || 0 })
                }
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Biaya Tetap/Driver (Rp)</label>
              <input
                type="number"
                value={settings.fixedCostPerTrip}
                onChange={(e) =>
                  onUpdateSettings({ fixedCostPerTrip: Number(e.target.value) || 0 })
                }
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Bongkar Default (mnt)</label>
              <input
                type="number"
                value={settings.defaultServiceTimeMin}
                onChange={(e) =>
                  onUpdateSettings({ defaultServiceTimeMin: Number(e.target.value) || 0 })
                }
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Buffer Macet OSRM (%)</label>
              <input
                type="number"
                value={settings.osrmTrafficBufferPct}
                onChange={(e) =>
                  onUpdateSettings({ osrmTrafficBufferPct: Number(e.target.value) || 0 })
                }
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs tabular-nums"
              />
            </div>
          </div>
        </section>

        {/* Auto-Update Section */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <Sparkles className="w-4 h-4 text-blue-700" />
              <span>Pembaruan Aplikasi (Auto-Update)</span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold tabular-nums">
              v{updateState.activeVersion} ·{' '}
              {updateState.activeSource === 'ota'
                ? 'OTA'
                : updateState.activeSource === 'builtin'
                  ? 'APK'
                  : 'Web'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <div className="text-xs font-semibold text-slate-800">
                Cek Update Otomatis Saat Dibuka
              </div>
              <div className="text-[11px] text-slate-500">
                Sumber: github.com/{UPDATE_REPO}
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoCheckUpdate}
              onChange={(e) => onUpdateSettings({ autoCheckUpdate: e.target.checked })}
              className="w-5 h-5 accent-blue-700 rounded"
            />
          </div>

          {updateState.message && (
            <div className="text-[11px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/70 text-slate-700">
              {updateState.message}
              {updateState.status === 'downloading' &&
                updateState.progressPct !== undefined &&
                ` (${updateState.progressPct}%)`}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onCheckUpdate}
              disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
              className="flex-1 py-2.5 px-3 rounded-2xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  updateState.status === 'checking' ? 'animate-spin' : ''
                }`}
              />
              <span>
                {updateState.status === 'checking' ? 'Memeriksa...' : 'Cek Update Sekarang'}
              </span>
            </button>

            {updateState.status === 'ota-ready' && (
              <button
                type="button"
                onClick={onApplyOta}
                className="py-2.5 px-4 rounded-2xl bg-emerald-600 text-white text-xs font-bold"
              >
                Terapkan v{updateState.manifest?.version}
              </button>
            )}

            {updateState.status === 'apk-available' && (
              <button
                type="button"
                onClick={onDownloadApk}
                className="py-2.5 px-4 rounded-2xl bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh APK</span>
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

