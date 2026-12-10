import { HERE_MONTHLY_LIMIT, TOMTOM_DAILY_LIMIT, VEHICLE_PRESETS } from '../../data/presets';
import { fetchJson } from '../../lib/http';
import { normalizeQuota } from '../../lib/storage';
import type {
  AppSettings,
  CustomerStop,
  ProviderName,
  QuotaState,
  RouteResult,
  Warehouse,
} from '../../types/logistics';
import { ProviderError } from './errors';
import { calculateWithHere } from './hereProvider';
import { calculateWithOsrm } from './osrmProvider';
import { buildRouteResult } from './scheduleCalculator';
import { calculateWithTomTom } from './tomtomProvider';

export interface OrchestratorOutput {
  result: RouteResult;
  updatedQuota: QuotaState;
}

function getProviderChain(settings: AppSettings, quota: QuotaState): {
  chain: ProviderName[];
  preSkippedReason?: string;
} {
  const hasTomTom = Boolean(settings.tomtomApiKey.trim());
  const hasHere = Boolean(settings.hereApiKey.trim());
  const tomtomAvailable = hasTomTom && quota.tomtomCount < TOMTOM_DAILY_LIMIT;
  const hereAvailable = hasHere && quota.hereCount < HERE_MONTHLY_LIMIT;

  if (settings.routingMode === 'osrm') {
    return { chain: ['osrm'] };
  }

  if (settings.routingMode === 'tomtom') {
    const chain: ProviderName[] = [];
    if (tomtomAvailable) chain.push('tomtom');
    if (hereAvailable) chain.push('here');
    chain.push('osrm');

    let preSkippedReason: string | undefined;
    if (!hasTomTom) {
      preSkippedReason = 'Mode lalu lintas langsung tidak aktif — menggunakan rute standar.';
    } else if (quota.tomtomCount >= TOMTOM_DAILY_LIMIT) {
      preSkippedReason = 'Batas harian lalu lintas langsung tercapai — beralih ke rute standar.';
    }
    return { chain, preSkippedReason };
  }

  if (settings.routingMode === 'here') {
    const chain: ProviderName[] = [];
    if (hereAvailable) chain.push('here');
    if (tomtomAvailable) chain.push('tomtom');
    chain.push('osrm');

    let preSkippedReason: string | undefined;
    if (!hasHere) {
      preSkippedReason = 'Mode truk lanjutan belum aktif — menggunakan rute standar.';
    } else if (quota.hereCount >= HERE_MONTHLY_LIMIT) {
      preSkippedReason = 'Batas kuota mode truk tercapai — beralih ke rute standar.';
    }
    return { chain, preSkippedReason };
  }

  // 'auto' hybrid: TomTom -> HERE -> OSRM
  const chain: ProviderName[] = [];
  if (tomtomAvailable) chain.push('tomtom');
  if (hereAvailable) chain.push('here');
  chain.push('osrm');
  return { chain };
}

export async function calculateHybridRoute(
  warehouse: Warehouse,
  allCustomers: CustomerStop[],
  settings: AppSettings,
  currentQuota: QuotaState
): Promise<OrchestratorOutput> {
  const activeStops = allCustomers.filter((c) => c.enabled);
  if (activeStops.length === 0) {
    throw new Error('Tambahkan atau aktifkan minimal 1 pelanggan terlebih dahulu.');
  }

  const quota = normalizeQuota(currentQuota);
  const preset = VEHICLE_PRESETS[settings.vehiclePreset] ?? VEHICLE_PRESETS.cde;

  const { chain, preSkippedReason } = getProviderChain(settings, quota);
  const failureNotes: string[] = preSkippedReason ? [preSkippedReason] : [];

  // Optional team backend proxy mode (for shared 10-user server deployment)
  const proxyUrl = settings.proxyBaseUrl.trim().replace(/\/+$/, '');
  if (proxyUrl) {
    try {
      const proxyRes = await fetchJson<RouteResult>(`${proxyUrl}/api/route`, {
        method: 'POST',
        body: { warehouse, stops: activeStops, settings },
        timeoutMs: 20000,
      });
      return { result: proxyRes, updatedQuota: quota };
    } catch {
      failureNotes.push(
        'Layanan lalu lintas langsung sedang sibuk — menggunakan estimasi rute standar.'
      );
    }
  }

  for (const provider of chain) {
    try {
      if (provider === 'tomtom') {
        const res = await calculateWithTomTom(warehouse, activeStops, settings);
        const updatedQuota: QuotaState = {
          ...quota,
          tomtomCount: quota.tomtomCount + 1,
        };
        return {
          updatedQuota,
          result: buildRouteResult({
            warehouse,
            orderedStops: res.orderedStops,
            rawLegs: res.rawLegs,
            settings,
            providerUsed: 'tomtom',
            liveTrafficUsed: true,
            truckModeUsed: preset.isTruck,
            optimized: res.optimized,
            fallbackReason: failureNotes.length > 0 ? failureNotes.join(' ') : undefined,
          }),
        };
      }

      if (provider === 'here') {
        const res = await calculateWithHere(warehouse, activeStops, settings);
        const updatedQuota: QuotaState = {
          ...quota,
          hereCount: quota.hereCount + 1,
        };
        return {
          updatedQuota,
          result: buildRouteResult({
            warehouse,
            orderedStops: res.orderedStops,
            rawLegs: res.rawLegs,
            settings,
            providerUsed: 'here',
            liveTrafficUsed: true,
            truckModeUsed: preset.isTruck,
            optimized: res.optimized,
            fallbackReason: failureNotes.length > 0 ? failureNotes.join(' ') : undefined,
          }),
        };
      }

      // 'osrm'
      const res = await calculateWithOsrm(warehouse, activeStops, settings);
      return {
        updatedQuota: quota,
        result: buildRouteResult({
          warehouse,
          orderedStops: res.orderedStops,
          rawLegs: res.rawLegs,
          settings,
          providerUsed: 'osrm',
          liveTrafficUsed: false,
          truckModeUsed: false,
          optimized: res.optimized,
          fallbackReason: failureNotes.length > 0 ? failureNotes.join(' ') : undefined,
        }),
      };
    } catch (err) {
      if (err instanceof ProviderError) {
        failureNotes.push(err.message);
        continue;
      }
      failureNotes.push(err instanceof Error ? err.message : 'Gagal menghitung rute');
    }
  }

  throw new Error(
    failureNotes.join(' | ') || 'Semua mesin rute tidak dapat dijangkau. Periksa koneksi internet.'
  );
}

