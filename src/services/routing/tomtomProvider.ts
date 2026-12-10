import { VEHICLE_PRESETS } from '../../data/presets';
import { fetchJson, HttpError } from '../../lib/http';
import type {
  AppSettings,
  CustomerStop,
  RawRouteLeg,
  Warehouse,
} from '../../types/logistics';
import { ProviderError } from './errors';

interface TomTomPoint {
  latitude: number;
  longitude: number;
}

interface TomTomLeg {
  summary: {
    lengthInMeters: number;
    travelTimeInSeconds: number;
    trafficDelayInSeconds?: number;
  };
  points: TomTomPoint[];
}

interface TomTomOptimizedWaypoint {
  providedIndex: number;
  optimizedIndex: number;
}

interface TomTomResponse {
  routes?: Array<{
    legs: TomTomLeg[];
  }>;
  optimizedWaypoints?: TomTomOptimizedWaypoint[];
}

export async function calculateWithTomTom(
  warehouse: Warehouse,
  stops: CustomerStop[],
  settings: AppSettings,
  apiKeyOverride?: string
): Promise<{ orderedStops: CustomerStop[]; rawLegs: RawRouteLeg[]; optimized: boolean }> {
  const apiKey = (apiKeyOverride ?? settings.tomtomApiKey).trim();
  if (!apiKey) {
    throw new ProviderError('tomtom', 'AUTH', 'API Key TomTom belum diisi');
  }

  const preset = VEHICLE_PRESETS[settings.vehiclePreset] ?? VEHICLE_PRESETS.cde;
  const computeBestOrder = settings.optimizeOrder && stops.length >= 2;

  const coordsList: string[] = [
    `${warehouse.lat},${warehouse.lng}`,
    ...stops.map((s) => `${s.lat},${s.lng}`),
    ...(settings.returnToWarehouse ? [`${warehouse.lat},${warehouse.lng}`] : []),
  ];

  const params = new URLSearchParams({
    key: apiKey,
    traffic: 'true',
    routeType: 'fastest',
    travelMode: preset.isTruck ? 'truck' : 'car',
    departAt: 'now',
  });

  if (computeBestOrder) {
    params.set('computeBestOrder', 'true');
  }

  if (preset.isTruck) {
    params.set('vehicleWeight', String(preset.weightKg));
    params.set('vehicleHeight', String((preset.heightCm / 100).toFixed(2)));
    params.set('vehicleWidth', String((preset.widthCm / 100).toFixed(2)));
    params.set('vehicleLength', String((preset.lengthCm / 100).toFixed(2)));
  }

  const url = `https://api.tomtom.com/routing/1/calculateRoute/${coordsList.join(':')}/json?${params.toString()}`;

  let data: TomTomResponse;
  try {
    data = await fetchJson<TomTomResponse>(url, { timeoutMs: 15000 });
  } catch (err) {
    if (err instanceof HttpError) {
      if (err.status === 429) {
        throw new ProviderError('tomtom', 'QUOTA', 'Kuota TomTom tercapai (HTTP 429)');
      }
      if (err.status === 401 || err.status === 403) {
        throw new ProviderError('tomtom', 'AUTH', 'API Key TomTom tidak valid atau limit habis');
      }
      throw new ProviderError('tomtom', 'NETWORK', `TomTom HTTP ${err.status}`);
    }
    throw new ProviderError('tomtom', 'NETWORK', 'Gagal terhubung ke TomTom');
  }

  const route = data.routes?.[0];
  if (!route || !route.legs || route.legs.length === 0) {
    throw new ProviderError('tomtom', 'BAD_RESPONSE', 'TomTom tidak mengembalikan rute');
  }

  let orderedStops = [...stops];
  if (computeBestOrder && data.optimizedWaypoints && data.optimizedWaypoints.length > 0) {
    // TomTom optimizedWaypoints uses 0-based index among intermediate waypoints (providedIndex -> optimizedIndex)
    const reordered = new Array<CustomerStop>(stops.length);
    let valid = true;
    for (const wp of data.optimizedWaypoints) {
      if (stops[wp.providedIndex] && wp.optimizedIndex >= 0 && wp.optimizedIndex < stops.length) {
        reordered[wp.optimizedIndex] = stops[wp.providedIndex];
      } else {
        valid = false;
      }
    }
    if (valid && reordered.every(Boolean)) {
      orderedStops = reordered;
    }
  }

  const rawLegs: RawRouteLeg[] = route.legs.map((leg) => ({
    distanceMeters: leg.summary.lengthInMeters,
    durationSec: leg.summary.travelTimeInSeconds,
    trafficDelaySec: leg.summary.trafficDelayInSeconds ?? 0,
    geometry: leg.points.map((p): [number, number] => [p.latitude, p.longitude]),
  }));

  return {
    orderedStops,
    rawLegs,
    optimized: computeBestOrder,
  };
}

