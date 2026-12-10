import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useCallback, useEffect, useState } from 'react';
import { BottomNav, type TabId } from './components/BottomNav';
import { MapTab } from './components/MapTab';
import { PointsTab } from './components/PointsTab';
import { ScheduleTab } from './components/ScheduleTab';
import { SettingsTab } from './components/SettingsTab';
import { Toast, type ToastMessage } from './components/Toast';
import { UpdateBanner } from './components/UpdateBanner';
import { DEMO_CUSTOMERS, DEMO_WAREHOUSE } from './data/jabodetabekDemo';
import {
  loadCustomers,
  loadQuota,
  loadScenarios,
  loadSettings,
  loadWarehouse,
  normalizeQuota,
  saveCustomers,
  saveQuota,
  saveScenarios,
  saveSettings,
  saveWarehouse,
} from './lib/storage';
import { reverseGeocode } from './services/geocoding';
import { calculateHybridRoute } from './services/routing/hybridOrchestrator';
import {
  applyOtaUpdate,
  checkForUpdate,
  downloadOtaUpdate,
  getActiveVersionInfo,
  initUpdater,
  openApkDownload,
} from './services/updater';
import type {
  AppSettings,
  CustomerStop,
  GeocodingResult,
  LatLng,
  MapStyleId,
  QuotaState,
  RouteResult,
  SavedScenario,
  UpdateState,
  Warehouse,
} from './types/logistics';
import { APP_VERSION } from './version';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('map');
  const [warehouse, setWarehouse] = useState<Warehouse>(() => loadWarehouse());
  const [customers, setCustomers] = useState<CustomerStop[]>(() => loadCustomers());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [quota, setQuota] = useState<QuotaState>(() => loadQuota());
  const [scenarios, setScenarios] = useState<SavedScenario[]>(() => loadScenarios());

  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [pickMode, setPickMode] = useState<'none' | 'warehouse' | 'customer'>('none');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    activeVersion: APP_VERSION,
    activeSource: Capacitor.isNativePlatform() ? 'builtin' : 'web',
  });

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);
    }
    initUpdater().then(() =>
      getActiveVersionInfo().then((info) => {
        setUpdateState((prev) => ({
          ...prev,
          activeVersion: info.version,
          activeSource: info.source,
        }));
      })
    );
  }, []);

  const runUpdateCheck = useCallback(
    async (silent: boolean) => {
      setUpdateState((prev) => ({
        ...prev,
        status: 'checking',
        message: 'Memeriksa pembaruan di GitHub...',
      }));
      try {
        const res = await checkForUpdate();
        if (res.kind === 'no-releases') {
          setUpdateState({
            status: 'no-releases',
            activeVersion: res.activeVersion,
            activeSource: res.activeSource,
            message: 'Belum ada rilis terbit di GitHub.',
          });
          if (!silent) {
            notify('info', 'Belum ada rilis update di GitHub.');
          }
          return;
        }

        if (res.kind === 'up-to-date') {
          setUpdateState({
            status: 'up-to-date',
            activeVersion: res.activeVersion,
            activeSource: res.activeSource,
            manifest: res.manifest,
            message: `Sudah menggunakan versi terbaru (v${res.activeVersion}).`,
          });
          if (!silent) {
            notify('success', `Routely v${res.activeVersion} sudah paling baru.`);
          }
          return;
        }

        if (res.kind === 'apk' && res.manifest) {
          setBannerDismissed(false);
          setUpdateState({
            status: 'apk-available',
            activeVersion: res.activeVersion,
            activeSource: res.activeSource,
            manifest: res.manifest,
            message: `Versi baru v${res.manifest.version} membutuhkan unduh APK.`,
          });
          if (!silent) {
            notify('info', `Update APK v${res.manifest.version} tersedia!`);
          }
          return;
        }

        if (res.kind === 'ota' && res.manifest) {
          setBannerDismissed(false);
          if (!Capacitor.isNativePlatform()) {
            setUpdateState({
              status: 'apk-available',
              activeVersion: res.activeVersion,
              activeSource: res.activeSource,
              manifest: res.manifest,
              message: `Versi v${res.manifest.version} tersedia di GitHub Releases.`,
            });
            return;
          }

          setUpdateState({
            status: 'downloading',
            activeVersion: res.activeVersion,
            activeSource: res.activeSource,
            manifest: res.manifest,
            progressPct: 0,
            message: `Mengunduh update OTA v${res.manifest.version}...`,
          });

          try {
            const bundle = await downloadOtaUpdate(res.manifest, (pct) => {
              setUpdateState((prev) => ({
                ...prev,
                progressPct: pct,
              }));
            });

            setUpdateState({
              status: 'ota-ready',
              activeVersion: res.activeVersion,
              activeSource: res.activeSource,
              manifest: res.manifest,
              downloadedBundle: { id: bundle.id, version: bundle.version },
              message: `Update v${res.manifest.version} siap diterapkan.`,
            });
            if (!silent) {
              notify('success', `Update v${res.manifest.version} selesai diunduh dan siap diterapkan!`);
            }
          } catch (otaErr) {
            if (res.manifest.apkUrl) {
              setUpdateState({
                status: 'apk-available',
                activeVersion: res.activeVersion,
                activeSource: res.activeSource,
                manifest: res.manifest,
                message: `Update v${res.manifest.version} tersedia via unduh APK.`,
              });
              if (!silent) {
                notify('info', `Update v${res.manifest.version} tersedia (unduh APK).`);
              }
            } else {
              throw otaErr;
            }
          }
        }
      } catch (err) {
        const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
        setUpdateState((prev) => ({
          ...prev,
          status: 'error',
          message: `Gagal memeriksa update${detail}.`,
        }));
        if (!silent) {
          notify('error', `Gagal memeriksa update${detail}.`);
        }
      }
    },
    [notify]
  );

  useEffect(() => {
    if (!settings.autoCheckUpdate) return;
    const timer = setTimeout(() => {
      runUpdateCheck(true);
    }, 2500);
    return () => clearTimeout(timer);
    // Run once on startup when autoCheckUpdate is enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => saveWarehouse(warehouse), [warehouse]);
  useEffect(() => saveCustomers(customers), [customers]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => saveQuota(quota), [quota]);
  useEffect(() => saveScenarios(scenarios), [scenarios]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCalculateRoute = useCallback(async () => {
    setIsCalculating(true);
    try {
      const { result, updatedQuota } = await calculateHybridRoute(
        warehouse,
        customers,
        settings,
        quota
      );
      setRouteResult(result);
      setQuota(updatedQuota);

      const engineLabel =
        result.providerUsed === 'tomtom'
          ? 'TomTom Live Traffic'
          : result.providerUsed === 'here'
            ? 'HERE Truck'
            : 'OSRM';

      notify(
        'success',
        `Rute siap via ${engineLabel} · ${result.summary.totalDistanceKm.toFixed(1)} km`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Gagal menghitung rute. Coba lagi.'
      );
    } finally {
      setIsCalculating(false);
    }
  }, [warehouse, customers, settings, quota, notify]);

  const handleMapPick = useCallback(
    async (coords: LatLng) => {
      const mode = pickMode;
      setPickMode('none');
      const addrLabel = await reverseGeocode(coords.lat, coords.lng);

      if (mode === 'warehouse') {
        setWarehouse((prev) => ({
          ...prev,
          lat: coords.lat,
          lng: coords.lng,
          address: addrLabel,
        }));
        setRouteResult(null);
        notify('success', `Lokasi Warehouse dipindah ke ${addrLabel}`);
      } else if (mode === 'customer') {
        const newStop: CustomerStop = {
          id: `cust-${Date.now()}`,
          name: `Customer ${customers.length + 1}`,
          address: addrLabel,
          lat: coords.lat,
          lng: coords.lng,
          serviceTimeMin: settings.defaultServiceTimeMin,
          loadKg: 300,
          enabled: true,
        };
        setCustomers((prev) => [...prev, newStop]);
        setRouteResult(null);
        notify('success', `${newStop.name} ditambahkan (${addrLabel})`);
      }
    },
    [pickMode, customers.length, settings.defaultServiceTimeMin, notify]
  );

  const handleAddCustomerFromSearch = useCallback(
    (item: GeocodingResult) => {
      const newStop: CustomerStop = {
        id: `cust-${Date.now()}`,
        name: item.shortName,
        address: item.displayName,
        lat: item.lat,
        lng: item.lng,
        serviceTimeMin: settings.defaultServiceTimeMin,
        loadKg: 300,
        enabled: true,
      };
      setCustomers((prev) => [...prev, newStop]);
      setRouteResult(null);
      notify('success', `Customer "${item.shortName}" ditambahkan`);
    },
    [settings.defaultServiceTimeMin, notify]
  );

  const handleSetWarehouseFromSearch = useCallback(
    (item: GeocodingResult) => {
      setWarehouse((prev) => ({
        ...prev,
        name: item.shortName,
        address: item.displayName,
        lat: item.lat,
        lng: item.lng,
      }));
      setRouteResult(null);
      notify('success', `Warehouse diset ke ${item.shortName}`);
    },
    [notify]
  );

  const handleMoveCustomer = useCallback((id: string, dir: -1 | 1) => {
    setCustomers((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    setRouteResult(null);
  }, []);

  const handleSaveScenario = useCallback(
    (name: string) => {
      const sc: SavedScenario = {
        id: `sc-${Date.now()}`,
        name,
        savedAt: new Date().toISOString(),
        warehouse,
        customers,
      };
      setScenarios((prev) => [sc, ...prev]);
      notify('success', `Skenario "${name}" disimpan.`);
    },
    [warehouse, customers, notify]
  );

  const handleLoadScenario = useCallback(
    (id: string) => {
      const found = scenarios.find((s) => s.id === id);
      if (!found) return;
      setWarehouse(found.warehouse);
      setCustomers(found.customers);
      setRouteResult(null);
      notify('success', `Skenario "${found.name}" dimuat.`);
    },
    [scenarios, notify]
  );

  const handleResetDemo = useCallback(() => {
    setWarehouse(DEMO_WAREHOUSE);
    setCustomers(DEMO_CUSTOMERS);
    setRouteResult(null);
    notify('info', 'Data direset ke contoh distribusi Jabodetabek.');
  }, [notify]);

  const activeStopCount = customers.filter((c) => c.enabled).length;

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-slate-50">
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {activeTab === 'map' && (
          <MapTab
            warehouse={warehouse}
            customers={customers}
            routeResult={routeResult}
            settings={settings}
            isCalculating={isCalculating}
            pickMode={pickMode}
            onChangePickMode={setPickMode}
            onCalculateRoute={handleCalculateRoute}
            onMapPick={handleMapPick}
            onAddCustomerFromSearch={handleAddCustomerFromSearch}
            onSetWarehouseFromSearch={handleSetWarehouseFromSearch}
            onCycleMapStyle={(next: MapStyleId) => handleUpdateSettings({ mapStyle: next })}
            onOpenSettings={() => setActiveTab('settings')}
            onNotify={notify}
          />
        )}

        {activeTab === 'points' && (
          <PointsTab
            warehouse={warehouse}
            customers={customers}
            settings={settings}
            scenarios={scenarios}
            onUpdateWarehouse={(wh) => {
              setWarehouse(wh);
              setRouteResult(null);
            }}
            onAddCustomer={(stop) => {
              setCustomers((prev) => [...prev, { ...stop, id: `cust-${Date.now()}` }]);
              setRouteResult(null);
            }}
            onUpdateCustomer={(stop) => {
              setCustomers((prev) => prev.map((c) => (c.id === stop.id ? stop : c)));
              setRouteResult(null);
            }}
            onDeleteCustomer={(id) => {
              setCustomers((prev) => prev.filter((c) => c.id !== id));
              setRouteResult(null);
            }}
            onMoveCustomer={handleMoveCustomer}
            onToggleCustomer={(id) => {
              setCustomers((prev) =>
                prev.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c))
              );
              setRouteResult(null);
            }}
            onImportCustomers={(stops) => {
              setCustomers((prev) => [...prev, ...stops]);
              setRouteResult(null);
            }}
            onUpdateSettings={handleUpdateSettings}
            onSaveScenario={handleSaveScenario}
            onLoadScenario={handleLoadScenario}
            onDeleteScenario={(id) =>
              setScenarios((prev) => prev.filter((s) => s.id !== id))
            }
            onResetDemo={handleResetDemo}
            onPickOnMap={(mode) => {
              setPickMode(mode);
              setActiveTab('map');
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleTab
            warehouse={warehouse}
            routeResult={routeResult}
            settings={settings}
            onCalculateRoute={async () => {
              await handleCalculateRoute();
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            settings={settings}
            quota={quota}
            updateState={updateState}
            onUpdateSettings={handleUpdateSettings}
            onResetQuota={() => {
              setQuota(normalizeQuota({ ...quota, tomtomCount: 0, hereCount: 0 }));
              notify('info', 'Counter pemakaian kuota direset ke 0.');
            }}
            onCheckUpdate={() => runUpdateCheck(false)}
            onApplyOta={() => {
              if (updateState.downloadedBundle) {
                applyOtaUpdate(updateState.downloadedBundle);
              }
            }}
            onDownloadApk={() => {
              if (updateState.manifest?.apkUrl) {
                openApkDownload(updateState.manifest.apkUrl);
              } else {
                notify('error', 'Link file APK belum tersedia di rilis ini.');
              }
            }}
          />
        )}
      </main>

      <UpdateBanner
        updateState={updateState}
        dismissed={bannerDismissed}
        onDismiss={() => setBannerDismissed(true)}
        onApplyOta={() => {
          if (updateState.downloadedBundle) {
            applyOtaUpdate(updateState.downloadedBundle);
          }
        }}
        onDownloadApk={() => {
          if (updateState.manifest?.apkUrl) {
            openApkDownload(updateState.manifest.apkUrl);
          }
        }}
      />

      <BottomNav
        activeTab={activeTab}
        onSelect={setActiveTab}
        activeStopCount={activeStopCount}
        hasRoute={Boolean(routeResult)}
      />

      <Toast toast={toast} />
    </div>
  );
}

export default App;

