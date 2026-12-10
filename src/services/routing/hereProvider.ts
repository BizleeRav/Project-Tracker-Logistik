import { VEHICLE_PRESETS } from '../../data/presets';
import { decodeFlexiblePolyline } from '../../lib/flexPolyline';
import { fetchJson, HttpError } from '../../lib/http';
import type {
  AppSettings,
  CustomerStop,
  RawRouteLeg,
  Warehouse,
} from '../../types/logistics';
import { ProviderError } from './errors';
import { optimizeStopOrder } from './optimizer';

interface HereSection {
  polyline: string;
  summary: {
    duration: number;
    baseDuration?: number;
    length: number;
  };
}

interface HereResponse {
  routes?: Array<{
    sections: HereSection[];
  }>;
}

export async function calculateWithHere(
  warehouse: Warehouse,
  stops: CustomerStop[],
  settings: AppSettings,
  apiKeyOverride?: string
): Promise<{ orderedStops: CustomerStop[]; rawLegs: RawRouteLeg[]; optimized: boolean }> {
  const apiKey = (apiKeyOverride ?? settings.hereApiKey).trim();
  if (!apiKey) {
    throw new ProviderError('here', 'AUTH', 'API Key HERE belum diisi');
  }

  const preset = VEHICLE_PRESETS[settings.vehiclePreset] ?? VEHICLE_PRESETS.cde;
  const shouldOptimize = settings.optimizeOrder && stops.length >= 2;
  const orderedStops = shouldOptimize
    ? optimizeStopOrder(warehouse, stops, settings.returnToWarehouse)
    : [...stops];

  const params = new URLSearchParams();
  params.set('apiKey', apiKey);
  params.set('transportMode', preset.isTruck ? 'truck' : 'car');
  params.set('origin', `${warehouse.lat},${warehouse.lng}`);

  if (settings.returnToWarehouse) {
    orderedStops.forEach((s) => params.append('via', `${s.lat},${s.lng}`));
    params.set('destination', `${warehouse.lat},${warehouse.lng}`);
  } else {
    const lastStop = orderedStops[orderedStops.length - 1];
    orderedStops.slice(0, -1).forEach((s) => params.append('via', `${s.lat},${s.lng}`));
    params.set('destination', `${lastStop.lat},${lastStop.lng}`);
  }

  params.set('return', 'polyline,summary');
  params.set('departureTime', 'any');

  if (preset.isTruck) {
    params.set('truck[grossWeight]', String(preset.weightKg));
    params.set('truck[height]', String(preset.heightCm));
    params.set('truck[width]', String(preset.widthCm));
    params.set('truck[length]', String(preset.lengthCm));
  }

  const url = `https://router.hereapi.com/v8/routes?${params.toString()}`;

  let data: HereResponse;
  try {
    data = await fetchJson<HereResponse>(url, { timeoutMs: 15000 });
  } catch (err) {
    if (err instanceof HttpError) {
      if (err.status === 429) {
        throw new ProviderError('here', 'QUOTA', 'Kuota bulanan HERE tercapai (HTTP 429)');
      }
      if (err.status === 401 || err.status === 403) {
        throw new ProviderError('here', 'AUTH', 'API Key HERE tidak valid atau limit habis');
      }
      throw new ProviderError('here', 'NETWORK', `HERE HTTP ${err.status}`);
    }
    throw new ProviderError('here', 'NETWORK', 'Gagal terhubung ke HERE Routing');
  }

  const route = data.routes?.[0];
  if (!route || !route.sections || route.sections.length === 0) {
    throw new ProviderError('here', 'BAD_RESPONSE', 'HERE tidak mengembalikan rute');
  }

  const rawLegs: RawRouteLeg[] = route.sections.map((sec) => {
    const baseDuration = sec.summary.baseDuration ?? sec.summary.duration;
    return {
      distanceMeters: sec.summary.length,
      durationSec: sec.summary.duration,
      trafficDelaySec: Math.max(0, sec.summary.duration - baseDuration),
      geometry: decodeFlexiblePolyline(sec.polyline),
    };
  });

  return {
    orderedStops,
    rawLegs,
    optimized: shouldOptimize,
  };
}

