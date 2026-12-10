import { Geolocation } from '@capacitor/geolocation';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Layers,
  Loader2,
  MapPinPlus,
  Navigation,
  Pause,
  Play,
  Route,
  Search,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { addMinutesToTime, formatDuration, formatKm, formatRupiah } from '../lib/format';
import { searchAddress } from '../services/geocoding';
import type {
  AppSettings,
  CustomerStop,
  GeocodingResult,
  LatLng,
  MapStyleId,
  RouteResult,
  Warehouse,
} from '../types/logistics';
import { RouteMap } from './RouteMap';

interface MapTabProps {
  warehouse: Warehouse;
  customers: CustomerStop[];
  routeResult: RouteResult | null;
  settings: AppSettings;
  isCalculating: boolean;
  pickMode: 'none' | 'warehouse' | 'customer';
  onChangePickMode: (mode: 'none' | 'warehouse' | 'customer') => void;
  onCalculateRoute: () => void;
  onMapPick: (coords: LatLng) => void;
  onAddCustomerFromSearch: (item: GeocodingResult) => void;
  onSetWarehouseFromSearch: (item: GeocodingResult) => void;
  onCycleMapStyle: (next: MapStyleId) => void;
  onOpenSettings: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function MapTab({
  warehouse,
  customers,
  routeResult,
  settings,
  isCalculating,
  pickMode,
  onChangePickMode,
  onCalculateRoute,
  onMapPick,
  onAddCustomerFromSearch,
  onSetWarehouseFromSearch,
  onCycleMapStyle,
  onOpenSettings,
  onNotify,
}: MapTabProps) {
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [focusedPoint, setFocusedPoint] = useState<LatLng | null>(null);
  const [fitTrigger, setFitTrigger] = useState(1);

  // Simulation playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [simProgress, setSimProgress] = useState(0); // 0..1
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(1);

  useEffect(() => {
    setIsPlaying(false);
    setSimProgress(0);
    if (routeResult) {
      setFitTrigger((n) => n + 1);
    }
  }, [routeResult?.id]);

  useEffect(() => {
    if (!isPlaying || !routeResult || routeResult.fullGeometry.length < 2) return;

    const timer = setInterval(() => {
      setSimProgress((prev) => {
        const next = prev + 0.008 * simSpeed;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
    }, 60);

    return () => clearInterval(timer);
  }, [isPlaying, simSpeed, routeResult]);

  const simPosition = useMemo<[number, number] | null>(() => {
    if (!routeResult || routeResult.fullGeometry.length < 2) return null;
    if (!isPlaying && simProgress === 0) return null;
    const pts = routeResult.fullGeometry;
    const idx = Math.min(pts.length - 1, Math.floor(simProgress * (pts.length - 1)));
    return pts[idx];
  }, [routeResult, isPlaying, simProgress]);

  const simClockText = useMemo(() => {
    if (!routeResult) return warehouse.departureTime;
    const elapsedMin = simProgress * routeResult.summary.totalDurationMin;
    return addMinutesToTime(warehouse.departureTime, elapsedMin).time;
  }, [routeResult, simProgress, warehouse.departureTime]);

  const engineBadge = useMemo(() => {
    const activeProvider = routeResult?.providerUsed ?? (settings.routingMode === 'auto' ? 'osrm' : settings.routingMode);
    if (activeProvider === 'tomtom') {
      return {
        label: 'Live Traffic',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    }
    if (activeProvider === 'here') {
      return {
        label: 'Mode Truk',
        cls: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    }
    return {
      label: 'Rute Standar',
      cls: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }, [routeResult, settings.routingMode]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const results = await searchAddress(searchQuery);
      setSearchResults(results);
      if (results.length === 0) {
        onNotify('info', 'Lokasi tidak ditemukan. Coba kata kunci lebih spesifik.');
      }
    } catch {
      onNotify('error', 'Pencarian alamat gagal. Periksa koneksi internet.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleLocateMe = async () => {
    try {
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 8000,
      });
      setFocusedPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      onNotify('success', 'Peta diarahkan ke lokasi GPS saat ini');
    } catch {
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setFocusedPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude });
            onNotify('success', 'Peta diarahkan ke lokasi GPS saat ini');
          },
          () => onNotify('error', 'Izin GPS ditolak atau lokasi tidak tersedia'),
          { timeout: 8000 }
        );
      } else {
        onNotify('error', 'Fitur GPS tidak didukung di perangkat ini');
      }
    }
  };

  const handleCycleStyle = () => {
    const order: MapStyleId[] = ['voyager', 'osm', 'satellite'];
    const idx = order.indexOf(settings.mapStyle);
    const next = order[(idx + 1) % order.length];
    onCycleMapStyle(next);
    const label = next === 'voyager' ? 'Peta Bersih' : next === 'osm' ? 'OSM Standar' : 'Satelit';
    onNotify('info', `Tampilan peta: ${label}`);
  };

  const activeCount = customers.filter((c) => c.enabled).length;

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-100">
      {/* Full-bleed OSM Map isolated at z-0 */}
      <div className="absolute inset-0 z-0 isolate">
        <RouteMap
          warehouse={warehouse}
          customers={customers}
          routeResult={routeResult}
          mapStyle={settings.mapStyle}
          pickMode={pickMode}
          focusedPoint={focusedPoint}
          fitTrigger={fitTrigger}
          simPosition={simPosition}
          onMapClickPick={onMapPick}
        />
      </div>

      {/* Top Floating Header & Search */}
      <div className="absolute top-3 inset-x-3 z-20 flex flex-col gap-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="flex-1 flex items-center justify-between gap-2 bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-lg shadow-slate-900/5 rounded-2xl px-3.5 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Route className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold tracking-tight text-slate-900 leading-none">
                  Routely
                </div>
                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                  {warehouse.name} · {activeCount} titik
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenSettings}
                className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition active:scale-95 ${engineBadge.cls}`}
              >
                {engineBadge.label}
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Cari alamat"
                className={`w-8 h-8 rounded-xl flex items-center justify-center border transition ${
                  searchOpen
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Address Search Bar */}
        {searchOpen && (
          <div className="pointer-events-auto bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xl p-2.5">
            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari alamat/kota (mis. Kawasan Industri MM2100)..."
                className="flex-1 text-xs px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={isSearching}
                className="px-3.5 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
              >
                {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Cari'}
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="mt-2 max-h-52 overflow-y-auto divide-y divide-slate-100">
                {searchResults.map((item) => (
                  <div key={item.placeId} className="py-2 flex flex-col gap-1.5">
                    <div className="text-xs font-semibold text-slate-800">{item.shortName}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-2">{item.displayName}</div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onAddCustomerFromSearch(item);
                          setFocusedPoint({ lat: item.lat, lng: item.lng });
                          setSearchOpen(false);
                          setSearchResults([]);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-semibold"
                      >
                        + Jadi Customer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetWarehouseFromSearch(item);
                          setFocusedPoint({ lat: item.lat, lng: item.lng });
                          setSearchOpen(false);
                          setSearchResults([]);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 text-[11px] font-semibold"
                      >
                        Set Warehouse
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tap-to-place Instruction Banner */}
        {pickMode !== 'none' && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 bg-slate-900 text-white px-3.5 py-2 rounded-xl shadow-lg text-xs">
            <span>
              Ketuk peta untuk menaruh{' '}
              <strong className={pickMode === 'warehouse' ? 'text-amber-300' : 'text-blue-300'}>
                {pickMode === 'warehouse' ? 'Warehouse' : 'Customer Baru'}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onChangePickMode('none')}
              className="px-2 py-0.5 rounded-lg bg-white/15 text-[11px] font-semibold"
            >
              Batal
            </button>
          </div>
        )}
      </div>

      {/* Right Floating Quick Actions */}
      <div className="absolute right-3 top-24 z-20 flex flex-col gap-2">
        <button
          type="button"
          onClick={() =>
            onChangePickMode(pickMode === 'customer' ? 'none' : 'customer')
          }
          title="Tambah Customer di Peta"
          className={`w-10 h-10 rounded-2xl border shadow-md flex items-center justify-center transition active:scale-95 ${
            pickMode === 'customer'
              ? 'bg-blue-700 text-white border-blue-700'
              : 'bg-white/95 text-slate-700 border-slate-200'
          }`}
        >
          <MapPinPlus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() =>
            onChangePickMode(pickMode === 'warehouse' ? 'none' : 'warehouse')
          }
          title="Pindah Lokasi Warehouse"
          className={`w-10 h-10 rounded-2xl border shadow-md flex items-center justify-center transition active:scale-95 ${
            pickMode === 'warehouse'
              ? 'bg-amber-600 text-white border-amber-600'
              : 'bg-white/95 text-amber-700 border-slate-200'
          }`}
        >
          <WarehouseIcon className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleLocateMe}
          title="Lokasi GPS Saya"
          className="w-10 h-10 rounded-2xl bg-white/95 text-slate-700 border border-slate-200 shadow-md flex items-center justify-center transition active:scale-95"
        >
          <Crosshair className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setFitTrigger((n) => n + 1)}
          title="Fokus Semua Titik"
          className="w-10 h-10 rounded-2xl bg-white/95 text-slate-700 border border-slate-200 shadow-md flex items-center justify-center transition active:scale-95"
        >
          <Compass className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleCycleStyle}
          title="Ganti Gaya Peta"
          className="w-10 h-10 rounded-2xl bg-white/95 text-slate-700 border border-slate-200 shadow-md flex items-center justify-center transition active:scale-95"
        >
          <Layers className="w-4 h-4" />
        </button>
      </div>

      {/* Simulation Floating Clock Pill when playing */}
      {(isPlaying || simProgress > 0) && routeResult && (
        <div className="absolute left-3 top-24 z-20 bg-emerald-700 text-white px-3 py-1.5 rounded-full shadow-lg flex items-center gap-2 text-xs font-semibold tabular-nums">
          <Navigation className="w-3.5 h-3.5" />
          <span>Simulasi {simClockText}</span>
          <button
            type="button"
            onClick={() => setSimSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
            className="px-1.5 py-0.5 rounded bg-white/20 text-[10px]"
          >
            {simSpeed}x
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setSimProgress(0);
            }}
            className="text-white/80 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Interactive Route Sheet */}
      <div
        className={`absolute inset-x-0 bottom-0 z-30 bg-white rounded-t-3xl shadow-[0_-8px_30px_rgba(15,23,42,0.12)] border-t border-slate-200/80 transition-all duration-300 flex flex-col ${
          sheetExpanded ? 'h-[62%]' : 'h-auto'
        }`}
      >
        {/* Drag / Toggle Handle */}
        <button
          type="button"
          onClick={() => setSheetExpanded((v) => !v)}
          className="w-full pt-2.5 pb-1.5 flex flex-col items-center gap-1 shrink-0"
        >
          <span className="w-10 h-1 rounded-full bg-slate-300" />
          <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            <span>{sheetExpanded ? 'Tutup Timeline' : 'Lihat Timeline Perjalanan'}</span>
            {sheetExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </div>
        </button>

        {/* Summary Metrics & CTA */}
        <div className="px-4 pb-3.5 shrink-0">
          {routeResult ? (
            <div className="grid grid-cols-3 gap-2 mb-3">
              <div className="bg-slate-50 border border-slate-100 rounded-2xl px-2.5 py-2">
                <div className="text-[10px] font-medium text-slate-500">Total Jarak</div>
                <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                  {formatKm(routeResult.summary.totalDistanceKm)}
                </div>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-100 rounded-2xl px-2.5 py-2">
                <div className="text-[10px] font-medium text-emerald-700">
                  {routeResult.returnToWarehouse ? 'Est. Pulang' : 'Est. Selesai'}
                </div>
                <div className="text-sm font-bold text-emerald-800 tabular-nums mt-0.5">
                  {routeResult.summary.returnTime}
                  {routeResult.summary.returnDayOffset > 0
                    ? ` +${routeResult.summary.returnDayOffset}h`
                    : ''}
                </div>
              </div>
              <div className="bg-blue-50/70 border border-blue-100 rounded-2xl px-2.5 py-2">
                <div className="text-[10px] font-medium text-blue-700">Est. Biaya</div>
                <div className="text-xs font-bold text-blue-900 tabular-nums mt-0.5 truncate">
                  {formatRupiah(routeResult.summary.totalCostRp)}
                </div>
              </div>
            </div>
          ) : (
            <div className="mb-3 px-3 py-2 rounded-2xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600">
              Siap menghitung jalur dari <strong>{warehouse.name}</strong> ke{' '}
              <strong>{activeCount} pelanggan</strong>.
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCalculateRoute}
              disabled={isCalculating || activeCount === 0}
              className="flex-1 py-3 px-4 rounded-2xl bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white text-sm font-bold shadow-md shadow-blue-700/20 flex items-center justify-center gap-2 disabled:opacity-50 transition"
            >
              {isCalculating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menghitung Rute...</span>
                </>
              ) : (
                <>
                  <Route className="w-4 h-4" />
                  <span>
                    {settings.optimizeOrder
                      ? 'Hitung & Optimasi Rute'
                      : 'Hitung Rute (Urutan Manual)'}
                  </span>
                </>
              )}
            </button>

            {routeResult && (
              <button
                type="button"
                onClick={() => {
                  if (simProgress >= 1) setSimProgress(0);
                  setIsPlaying((p) => !p);
                }}
                aria-label={isPlaying ? 'Jeda Simulasi' : 'Putar Simulasi'}
                className={`h-11 px-3.5 rounded-2xl border font-semibold text-xs flex items-center gap-1.5 transition active:scale-95 ${
                  isPlaying
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-100 text-slate-800 border-slate-200'
                }`}
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Jeda' : 'Simulasi'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Expanded Vertical Timeline */}
        {sheetExpanded && (
          <div className="flex-1 overflow-y-auto px-4 pb-4 border-t border-slate-100">
            {!routeResult ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Tekan tombol <strong>Hitung & Optimasi Rute</strong> untuk melihat jadwal perjalanan lengkap.
              </div>
            ) : (
              <div className="py-3 space-y-3">
                {/* Departure Node */}
                <button
                  type="button"
                  onClick={() => setFocusedPoint({ lat: warehouse.lat, lng: warehouse.lng })}
                  className="w-full text-left flex items-start gap-3"
                >
                  <div className="w-7 h-7 rounded-xl bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    WH
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {warehouse.name}
                      </span>
                      <span className="text-xs font-bold text-amber-700 tabular-nums">
                        Berangkat {warehouse.departureTime}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{warehouse.address}</div>
                  </div>
                </button>

                {/* Legs */}
                {routeResult.legs.map((leg) => {
                  const isReturn = leg.toType === 'warehouse';
                  return (
                    <button
                      key={`${leg.sequence}-${leg.toName}`}
                      type="button"
                      onClick={() => setFocusedPoint({ lat: leg.lat, lng: leg.lng })}
                      className="w-full text-left flex items-start gap-3 pl-1"
                    >
                      <div className="flex flex-col items-center shrink-0">
                        <div className="w-0.5 h-3 bg-slate-200 mb-1" />
                        <div
                          className={`w-6 h-6 rounded-full text-white text-[11px] font-bold flex items-center justify-center ${
                            isReturn ? 'bg-emerald-600' : 'bg-blue-700'
                          }`}
                        >
                          {isReturn ? '🏁' : leg.sequence}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0 bg-slate-50 rounded-2xl px-3 py-2 border border-slate-100">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-0.5 tabular-nums">
                          <span>
                            {formatKm(leg.distanceKm)} · {formatDuration(leg.driveDurationMin)}
                          </span>
                          {leg.trafficDelayMin >= 1 && (
                            <span className="text-amber-700 font-medium">
                              +{Math.round(leg.trafficDelayMin)}m macet/buffer
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {isReturn ? `Kembali: ${leg.toName}` : leg.toName}
                          </span>
                          <span className="text-xs font-bold text-blue-700 tabular-nums shrink-0">
                            Tiba {leg.arriveTime}
                          </span>
                        </div>
                        {!isReturn && (
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            Bongkar {leg.serviceTimeMin} mnt → Lanjut {leg.nextDepartTime} · Muatan{' '}
                            {leg.loadKg} kg
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

