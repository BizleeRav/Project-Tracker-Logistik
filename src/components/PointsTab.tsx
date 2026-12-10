import {
  ArrowDown,
  ArrowUp,
  Clock,
  Download,
  Edit3,
  FolderOpen,
  MapPin,
  Package,
  Plus,
  Save,
  Trash2,
  Upload,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { generateTemplateCsv, parseCustomersCsv } from '../lib/csv';
import type {
  AppSettings,
  CustomerStop,
  SavedScenario,
  Warehouse,
} from '../types/logistics';

interface PointsTabProps {
  warehouse: Warehouse;
  customers: CustomerStop[];
  settings: AppSettings;
  scenarios: SavedScenario[];
  onUpdateWarehouse: (wh: Warehouse) => void;
  onAddCustomer: (stop: Omit<CustomerStop, 'id'>) => void;
  onUpdateCustomer: (stop: CustomerStop) => void;
  onDeleteCustomer: (id: string) => void;
  onMoveCustomer: (id: string, dir: -1 | 1) => void;
  onToggleCustomer: (id: string) => void;
  onImportCustomers: (stops: CustomerStop[]) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSaveScenario: (name: string) => void;
  onLoadScenario: (id: string) => void;
  onDeleteScenario: (id: string) => void;
  onClearCustomers: () => void;
  onPickOnMap: (mode: 'warehouse' | 'customer') => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function PointsTab({
  warehouse,
  customers,
  settings,
  scenarios,
  onUpdateWarehouse,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onMoveCustomer,
  onToggleCustomer,
  onImportCustomers,
  onUpdateSettings,
  onSaveScenario,
  onLoadScenario,
  onDeleteScenario,
  onClearCustomers,
  onPickOnMap,
  onNotify,
}: PointsTabProps) {
  const [editingWh, setEditingWh] = useState(false);
  const [whDraft, setWhDraft] = useState<Warehouse>(warehouse);

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [stopDraft, setStopDraft] = useState({
    name: '',
    address: '',
    lat: '-6.2447',
    lng: '106.9936',
    serviceTimeMin: String(settings.defaultServiceTimeMin),
    loadKg: '300',
  });

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');

  const [scenarioModalOpen, setScenarioModalOpen] = useState(false);
  const [scenarioName, setScenarioName] = useState('');

  const openWhEditor = () => {
    setWhDraft(warehouse);
    setEditingWh(true);
  };

  const saveWhEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(whDraft.lat) || !Number.isFinite(whDraft.lng)) {
      onNotify('error', 'Koordinat Warehouse tidak valid.');
      return;
    }
    onUpdateWarehouse(whDraft);
    setEditingWh(false);
    onNotify('success', 'Data Warehouse diperbarui.');
  };

  const openNewStop = () => {
    setEditingStopId(null);
    setStopDraft({
      name: '',
      address: '',
      lat: String(warehouse.lat),
      lng: String(warehouse.lng),
      serviceTimeMin: String(settings.defaultServiceTimeMin),
      loadKg: '300',
    });
    setCustomerModalOpen(true);
  };

  const openEditStop = (stop: CustomerStop) => {
    setEditingStopId(stop.id);
    setStopDraft({
      name: stop.name,
      address: stop.address,
      lat: String(stop.lat),
      lng: String(stop.lng),
      serviceTimeMin: String(stop.serviceTimeMin),
      loadKg: String(stop.loadKg),
    });
    setCustomerModalOpen(true);
  };

  const handleSaveStop = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(stopDraft.lat.replace(',', '.'));
    const lng = Number(stopDraft.lng.replace(',', '.'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      onNotify('error', 'Koordinat latitude/longitude tidak valid.');
      return;
    }

    const serviceTimeMin = Math.max(0, Math.round(Number(stopDraft.serviceTimeMin) || 0));
    const loadKg = Math.max(0, Math.round(Number(stopDraft.loadKg) || 0));
    const name = stopDraft.name.trim() || `Customer ${customers.length + 1}`;
    const address = stopDraft.address.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

    if (editingStopId) {
      const existing = customers.find((c) => c.id === editingStopId);
      if (existing) {
        onUpdateCustomer({
          ...existing,
          name,
          address,
          lat,
          lng,
          serviceTimeMin,
          loadKg,
        });
        onNotify('success', `Titik "${name}" diperbarui.`);
      }
    } else {
      onAddCustomer({
        name,
        address,
        lat,
        lng,
        serviceTimeMin,
        loadKg,
        enabled: true,
      });
      onNotify('success', `Customer "${name}" ditambahkan.`);
    }
    setCustomerModalOpen(false);
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result ?? ''));
    };
    reader.readAsText(file);
  };

  const handleApplyCsv = () => {
    const { stops, skippedRows } = parseCustomersCsv(csvText, settings.defaultServiceTimeMin);
    if (stops.length === 0) {
      onNotify('error', 'Tidak ada baris koordinat valid yang terbaca dari CSV.');
      return;
    }
    onImportCustomers(stops);
    setCsvModalOpen(false);
    setCsvText('');
    onNotify(
      'success',
      `${stops.length} pelanggan berhasil diimpor${skippedRows > 0 ? ` (${skippedRows} baris dilewati)` : ''}.`
    );
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([generateTemplateCsv()], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template-customer-routely.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const enabledCount = customers.filter((c) => c.enabled).length;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 pb-6">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 py-3 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-extrabold text-slate-900">Titik Distribusi</h1>
          <p className="text-[11px] text-slate-500">
            1 Warehouse · {enabledCount} dari {customers.length} customer aktif
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScenarioModalOpen(true)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Skenario</span>
          </button>
          <button
            type="button"
            onClick={() => setCsvModalOpen(true)}
            className="px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center gap-1"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4 max-w-2xl mx-auto">
        {/* Warehouse Card */}
        <section className="bg-white rounded-3xl border border-amber-200/80 shadow-sm p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <WarehouseIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                  Warehouse Asal
                </span>
                <h2 className="text-sm font-bold text-slate-900 mt-1 truncate">{warehouse.name}</h2>
                <p className="text-xs text-slate-500 line-clamp-2">{warehouse.address}</p>
                <div className="text-[11px] text-slate-400 tabular-nums mt-1">
                  {warehouse.lat.toFixed(5)}, {warehouse.lng.toFixed(5)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={openWhEditor}
              className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 shrink-0"
              aria-label="Edit Warehouse"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>Jam Berangkat</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={warehouse.departureTime}
                onChange={(e) =>
                  onUpdateWarehouse({ ...warehouse, departureTime: e.target.value || '08:00' })
                }
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 tabular-nums"
              />
              <button
                type="button"
                onClick={() => onPickOnMap('warehouse')}
                className="px-2.5 py-1.5 rounded-xl bg-amber-50 text-amber-800 text-xs font-semibold"
              >
                Pilih di Peta
              </button>
            </div>
          </div>
        </section>

        {/* Routing Behavior Toggles */}
        <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-slate-900">Optimasi Urutan Otomatis</div>
              <div className="text-[11px] text-slate-500">
                Urutkan customer agar jarak & waktu paling efisien
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.optimizeOrder}
              onChange={(e) => onUpdateSettings({ optimizeOrder: e.target.checked })}
              className="w-5 h-5 accent-blue-700 rounded"
            />
          </div>
          <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-slate-900">Kembali ke Warehouse (PP)</div>
              <div className="text-[11px] text-slate-500">
                Hitung rute & estimasi jam pulang ke gudang asal
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.returnToWarehouse}
              onChange={(e) => onUpdateSettings({ returnToWarehouse: e.target.checked })}
              className="w-5 h-5 accent-blue-700 rounded"
            />
          </div>
        </section>

        {/* Customer List Header */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Daftar Customer ({customers.length})
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPickOnMap('customer')}
              className="px-3 py-1.5 rounded-xl bg-slate-200/80 text-slate-800 text-xs font-semibold flex items-center gap-1"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Tap Peta</span>
            </button>
            <button
              type="button"
              onClick={openNewStop}
              className="px-3 py-1.5 rounded-xl bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
          </div>
        </div>

        {/* Customer Cards */}
        {customers.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-7 text-center">
            <p className="text-xs text-slate-500 mb-4">
              Belum ada titik pelanggan. Silakan tambah titik tujuan pengirimanmu:
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onPickOnMap('customer')}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Tap di Peta</span>
              </button>
              <button
                type="button"
                onClick={openNewStop}
                className="px-3.5 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Manual</span>
              </button>
              <button
                type="button"
                onClick={() => setCsvModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import CSV</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {customers.map((stop, idx) => (
              <div
                key={stop.id}
                className={`bg-white rounded-2xl border p-3.5 shadow-sm transition ${
                  stop.enabled ? 'border-slate-200/90' : 'border-slate-200/60 opacity-60'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleCustomer(stop.id)}
                    title={stop.enabled ? 'Nonaktifkan titik' : 'Aktifkan titik'}
                    className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                      stop.enabled
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {stop.enabled ? idx + 1 : '×'}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{stop.name}</h3>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMoveCustomer(stop.id, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 disabled:opacity-30"
                          aria-label="Naikkan urutan"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveCustomer(stop.id, 1)}
                          disabled={idx === customers.length - 1}
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 disabled:opacity-30"
                          aria-label="Turunkan urutan"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{stop.address}</p>

                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium tabular-nums">
                        <Clock className="w-3 h-3 text-slate-500" />
                        Bongkar {stop.serviceTimeMin} mnt
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium tabular-nums">
                        <Package className="w-3 h-3 text-slate-500" />
                        {stop.loadKg} kg
                      </span>
                      <div className="ml-auto flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditStop(stop)}
                          className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                          aria-label="Edit customer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCustomer(stop.id)}
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"
                          aria-label="Hapus customer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Warehouse Modal */}
      {editingWh && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={saveWhEditor}
            className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Edit Warehouse</h3>
              <button type="button" onClick={() => setEditingWh(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Nama Warehouse</label>
              <input
                type="text"
                required
                value={whDraft.name}
                onChange={(e) => setWhDraft({ ...whDraft, name: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Alamat</label>
              <input
                type="text"
                value={whDraft.address}
                onChange={(e) => setWhDraft({ ...whDraft, address: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={whDraft.lat}
                  onChange={(e) => setWhDraft({ ...whDraft, lat: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={whDraft.lng}
                  onChange={(e) => setWhDraft({ ...whDraft, lng: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl bg-amber-600 text-white text-xs font-bold"
            >
              Simpan Warehouse
            </button>
          </form>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {customerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSaveStop}
            className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                {editingStopId ? 'Edit Customer' : 'Tambah Customer'}
              </h3>
              <button type="button" onClick={() => setCustomerModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Nama Pelanggan / Toko</label>
              <input
                type="text"
                required
                placeholder="mis. Toko Makmur Bekasi"
                value={stopDraft.name}
                onChange={(e) => setStopDraft({ ...stopDraft, name: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Alamat / Catatan</label>
              <input
                type="text"
                placeholder="Jl. Ahmad Yani, Bekasi"
                value={stopDraft.address}
                onChange={(e) => setStopDraft({ ...stopDraft, address: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Latitude</label>
                <input
                  type="text"
                  required
                  value={stopDraft.lat}
                  onChange={(e) => setStopDraft({ ...stopDraft, lat: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Longitude</label>
                <input
                  type="text"
                  required
                  value={stopDraft.lng}
                  onChange={(e) => setStopDraft({ ...stopDraft, lng: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Bongkar Muat (menit)</label>
                <input
                  type="number"
                  min={0}
                  value={stopDraft.serviceTimeMin}
                  onChange={(e) => setStopDraft({ ...stopDraft, serviceTimeMin: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Muatan (kg)</label>
                <input
                  type="number"
                  min={0}
                  value={stopDraft.loadKg}
                  onChange={(e) => setStopDraft({ ...stopDraft, loadKg: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-xs tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl bg-blue-700 text-white text-xs font-bold"
            >
              Simpan Customer
            </button>
          </form>
        </div>
      )}

      {/* CSV Import Modal */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Import Daftar Customer (CSV)</h3>
              <button type="button" onClick={() => setCsvModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Format kolom: <code>nama, alamat, lat, lng, bongkar_menit, muatan_kg</code>
            </p>
            <div className="flex items-center gap-2">
              <label className="flex-1 py-2 px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold text-center cursor-pointer">
                Pilih File CSV
                <input type="file" accept=".csv,.txt" onChange={handleCsvFile} className="hidden" />
              </label>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="py-2 px-3 rounded-xl bg-blue-50 text-blue-700 text-xs font-semibold flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Template</span>
              </button>
            </div>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Atau tempel isi CSV di sini..."
              className="w-full p-2.5 rounded-xl border border-slate-200 text-[11px] font-mono"
            />
            <button
              type="button"
              onClick={handleApplyCsv}
              className="w-full py-2.5 rounded-2xl bg-blue-700 text-white text-xs font-bold"
            >
              Tambahkan ke Daftar
            </button>
          </div>
        </div>
      )}

      {/* Scenario Modal */}
      {scenarioModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl space-y-3 max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-sm font-extrabold text-slate-900">Kelola Skenario Rute</h3>
              <button type="button" onClick={() => setScenarioModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="flex gap-2 shrink-0">
              <input
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                placeholder="Nama skenario (mis. Pengiriman Bekasi Pagi)"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!scenarioName.trim()) {
                    onNotify('error', 'Masukkan nama skenario terlebih dahulu.');
                    return;
                  }
                  onSaveScenario(scenarioName.trim());
                  setScenarioName('');
                }}
                className="px-3 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold flex items-center gap-1"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pt-1">
              {scenarios.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  Belum ada skenario tersimpan.
                </div>
              ) : (
                scenarios.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/70"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{sc.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {sc.warehouse.name} · {sc.customers.length} customer
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadScenario(sc.id);
                          setScenarioModalOpen(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold"
                      >
                        Muat
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteScenario(sc.id)}
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onClearCustomers();
                setScenarioModalOpen(false);
              }}
              className="w-full py-2.5 rounded-2xl bg-rose-50 text-rose-700 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Kosongkan Daftar Customer</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

