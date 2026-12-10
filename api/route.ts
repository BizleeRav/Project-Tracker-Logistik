/**
 * Vercel Serverless Proxy for Team Deployment (max ~10 users).
 * 100% self-contained (zero relative runtime imports) so it runs cleanly under
 * Vercel's Node.js ESM serverless runtime without bundling issues.
 */
import type {
  AppSettings,
  CustomerStop,
  ProviderName,
  RawRouteLeg,
  RouteLeg,
  RouteResult,
  VehiclePresetId,
  Warehouse,
} from '../src/types/logistics';

interface ProxyRequestBody {
  warehouse: Warehouse;
  stops: CustomerStop[];
  settings: AppSettings;
}

interface VehicleSpec {
  capacityKg: number;
  fuelKmPerLiter: number;
  isTruck: boolean;
  weightKg: number;
  heightCm: number;
  widthCm: number;
  lengthCm: number;
}

const VEHICLE_SPECS: Record<VehiclePresetId, VehicleSpec> = {
  van: { capacityKg: 800, fuelKmPerLiter: 12, isTruck: false, weightKg: 2100, heightCm: 190, widthCm: 170, lengthCm: 420 },
  box: { capacityKg: 1500, fuelKmPerLiter: 10.5, isTruck: false, weightKg: 3000, heightCm: 230, widthCm: 180, lengthCm: 460 },
  cde: { capacityKg: 2500, fuelKmPerLiter: 9, isTruck: true, weightKg: 5200, heightCm: 270, widthCm: 200, lengthCm: 580 },
  cdd: { capacityKg: 5000, fuelKmPerLiter: 7, isTruck: true, weightKg: 8250, heightCm: 310, widthCm: 220, lengthCm: 680 },
  wingbox: { capacityKg: 15000, fuelKmPerLiter: 4.5, isTruck: true, weightKg: 24000, heightCm: 380, widthCm: 250, lengthCm: 1150 },
};

class HttpStatusError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function fetchJson<T>(url: string, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'RoutelyProxy/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new HttpStatusError(res.status, `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function parseBody(raw: unknown): ProxyRequestBody | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as ProxyRequestBody;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object') {
    return raw as ProxyRequestBody;
  }
  return null;
}

function addMinutes(baseTime: string, deltaMinutes: number): { time: string; dayOffset: number } {
  const [hStr, mStr] = baseTime.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const start = Number.isNaN(h) || Number.isNaN(m) ? 8 * 60 : h * 60 + m;
  const total = start + Math.round(deltaMinutes);
  const dayOffset = Math.floor(total / 1440);
  const normalized = ((total % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return { time: `${hh}:${mm}`, dayOffset };
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * 6371 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function optimizeStopOrder(
  warehouse: Warehouse,
  stops: CustomerStop[],
  returnToWarehouse: boolean
): CustomerStop[] {
  if (stops.length <= 1) return [...stops];
  const remaining = [...stops];
  const ordered: CustomerStop[] = [];
  let current: { lat: number; lng: number } = warehouse;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(current, remaining[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    current = next;
  }

  const totalDist = (arr: CustomerStop[]) => {
    let total = haversineKm(warehouse, arr[0]);
    for (let i = 0; i < arr.length - 1; i++) total += haversineKm(arr[i], arr[i + 1]);
    if (returnToWarehouse) total += haversineKm(arr[arr.length - 1], warehouse);
    return total;
  };

  let improved = true;
  let best = totalDist(ordered);
  while (improved) {
    improved = false;
    for (let i = 0; i < ordered.length - 1; i++) {
      for (let k = i + 1; k < ordered.length; k++) {
        const cand = [
          ...ordered.slice(0, i),
          ...ordered.slice(i, k + 1).reverse(),
          ...ordered.slice(k + 1),
        ];
        const dist = totalDist(cand);
        if (dist + 1e-6 < best) {
          ordered.splice(0, ordered.length, ...cand);
          best = dist;
          improved = true;
        }
      }
    }
  }
  return ordered;
}

const FLEX_DECODING_TABLE = [
  62, -1, -1, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, -1, -1, -1, -1, -1, -1, -1,
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
  22, 23, 24, 25, -1, -1, -1, -1, 63, -1, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35,
  36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51,
];

function decodeFlexiblePolyline(encoded: string): [number, number][] {
  if (!encoded) return [];
  const values: number[] = [];
  let result = 0;
  let shift = 0;
  for (let i = 0; i < encoded.length; i++) {
    const code = encoded.charCodeAt(i);
    const val = code >= 45 && code <= 122 ? FLEX_DECODING_TABLE[code - 45] : -1;
    if (val < 0) throw new Error('Invalid flexible polyline character');
    result |= (val & 0x1f) << shift;
    if ((val & 0x20) === 0) {
      values.push(result);
      result = 0;
      shift = 0;
    } else {
      shift += 5;
    }
  }
  if (values.length < 2 || values[0] !== 1) return [];
  const header = values[1];
  const precision = header & 0x0f;
  const hasThirdDim = ((header >> 4) & 0x07) !== 0;
  const factor = Math.pow(10, precision);
  let lat = 0;
  let lng = 0;
  const coords: [number, number][] = [];
  let idx = 2;
  const toSigned = (v: number) => (v & 1 ? ~v : v) >> 1;
  while (idx < values.length) {
    lat += toSigned(values[idx++]);
    if (idx >= values.length) break;
    lng += toSigned(values[idx++]);
    if (hasThirdDim && idx < values.length) idx++;
    coords.push([Number((lat / factor).toFixed(precision)), Number((lng / factor).toFixed(precision))]);
  }
  return coords;
}

async function calculateTomTom(
  warehouse: Warehouse,
  stops: CustomerStop[],
  settings: AppSettings,
  apiKey: string
): Promise<{ orderedStops: CustomerStop[]; rawLegs: RawRouteLeg[]; optimized: boolean }> {
  const spec = VEHICLE_SPECS[settings.vehiclePreset] ?? VEHICLE_SPECS.cde;
  const computeBestOrder = settings.optimizeOrder && stops.length >= 2;
  const coordsList = [
    `${warehouse.lat},${warehouse.lng}`,
    ...stops.map((s) => `${s.lat},${s.lng}`),
    ...(settings.returnToWarehouse ? [`${warehouse.lat},${warehouse.lng}`] : []),
  ];
  const params = new URLSearchParams({
    key: apiKey,
    traffic: 'true',
    routeType: 'fastest',
    travelMode: spec.isTruck ? 'truck' : 'car',
    departAt: 'now',
  });
  if (computeBestOrder) params.set('computeBestOrder', 'true');
  if (spec.isTruck) {
    params.set('vehicleWeight', String(spec.weightKg));
    params.set('vehicleHeight', String((spec.heightCm / 100).toFixed(2)));
    params.set('vehicleWidth', String((spec.widthCm / 100).toFixed(2)));
    params.set('vehicleLength', String((spec.lengthCm / 100).toFixed(2)));
  }

  const data = await fetchJson<{
    routes?: Array<{
      legs: Array<{
        summary: { lengthInMeters: number; travelTimeInSeconds: number; trafficDelayInSeconds?: number };
        points: Array<{ latitude: number; longitude: number }>;
      }>;
    }>;
    optimizedWaypoints?: Array<{ providedIndex: number; optimizedIndex: number }>;
  }>(`https://api.tomtom.com/routing/1/calculateRoute/${coordsList.join(':')}/json?${params.toString()}`);

  const route = data.routes?.[0];
  if (!route?.legs?.length) throw new Error('TomTom tidak mengembalikan rute');

  let orderedStops = [...stops];
  if (computeBestOrder && data.optimizedWaypoints?.length) {
    const reordered = new Array<CustomerStop>(stops.length);
    let ok = true;
    for (const wp of data.optimizedWaypoints) {
      if (stops[wp.providedIndex] && wp.optimizedIndex >= 0 && wp.optimizedIndex < stops.length) {
        reordered[wp.optimizedIndex] = stops[wp.providedIndex];
      } else {
        ok = false;
      }
    }
    if (ok && reordered.every(Boolean)) orderedStops = reordered;
  }

  return {
    orderedStops,
    optimized: computeBestOrder,
    rawLegs: route.legs.map((leg) => ({
      distanceMeters: leg.summary.lengthInMeters,
      durationSec: leg.summary.travelTimeInSeconds,
      trafficDelaySec: leg.summary.trafficDelayInSeconds ?? 0,
      geometry: leg.points.map((p): [number, number] => [p.latitude, p.longitude]),
    })),
  };
}

async function calculateHere(
  warehouse: Warehouse,
  stops: CustomerStop[],
  settings: AppSettings,
  apiKey: string
): Promise<{ orderedStops: CustomerStop[]; rawLegs: RawRouteLeg[]; optimized: boolean }> {
  const spec = VEHICLE_SPECS[settings.vehiclePreset] ?? VEHICLE_SPECS.cde;
  const shouldOptimize = settings.optimizeOrder && stops.length >= 2;
  const orderedStops = shouldOptimize
    ? optimizeStopOrder(warehouse, stops, settings.returnToWarehouse)
    : [...stops];

  const params = new URLSearchParams();
  params.set('apiKey', apiKey);
  params.set('transportMode', spec.isTruck ? 'truck' : 'car');
  params.set('origin', `${warehouse.lat},${warehouse.lng}`);
  if (settings.returnToWarehouse) {
    orderedStops.forEach((s) => params.append('via', `${s.lat},${s.lng}`));
    params.set('destination', `${warehouse.lat},${warehouse.lng}`);
  } else {
    orderedStops.slice(0, -1).forEach((s) => params.append('via', `${s.lat},${s.lng}`));
    const last = orderedStops[orderedStops.length - 1];
    params.set('destination', `${last.lat},${last.lng}`);
  }
  params.set('return', 'polyline,summary');
  params.set('departureTime', 'any');
  if (spec.isTruck) {
    params.set('truck[grossWeight]', String(spec.weightKg));
    params.set('truck[height]', String(spec.heightCm));
    params.set('truck[width]', String(spec.widthCm));
    params.set('truck[length]', String(spec.lengthCm));
  }

  const data = await fetchJson<{
    routes?: Array<{
      sections: Array<{ polyline: string; summary: { duration: number; baseDuration?: number; length: number } }>;
    }>;
  }>(`https://router.hereapi.com/v8/routes?${params.toString()}`);

  const route = data.routes?.[0];
  if (!route?.sections?.length) throw new Error('HERE tidak mengembalikan rute');

  return {
    orderedStops,
    optimized: shouldOptimize,
    rawLegs: route.sections.map((sec) => {
      const base = sec.summary.baseDuration ?? sec.summary.duration;
      return {
        distanceMeters: sec.summary.length,
        durationSec: sec.summary.duration,
        trafficDelaySec: Math.max(0, sec.summary.duration - base),
        geometry: decodeFlexiblePolyline(sec.polyline),
      };
    }),
  };
}

async function calculateOsrm(
  warehouse: Warehouse,
  stops: CustomerStop[],
  settings: AppSettings
): Promise<{ orderedStops: CustomerStop[]; rawLegs: RawRouteLeg[]; optimized: boolean }> {
  const useTrip = settings.optimizeOrder && stops.length >= 2;
  const bufferFactor = 1 + Math.max(0, settings.osrmTrafficBufferPct) / 100;
  const coordPairs: [number, number][] = useTrip
    ? [[warehouse.lng, warehouse.lat], ...stops.map((s): [number, number] => [s.lng, s.lat])]
    : [
        [warehouse.lng, warehouse.lat],
        ...stops.map((s): [number, number] => [s.lng, s.lat]),
        ...(settings.returnToWarehouse ? ([[warehouse.lng, warehouse.lat]] as [number, number][]) : []),
      ];

  const coordStr = coordPairs.map(([lng, lat]) => `${lng},${lat}`).join(';');
  const url = useTrip
    ? `https://router.project-osrm.org/trip/v1/driving/${coordStr}?source=first&roundtrip=${settings.returnToWarehouse ? 'true' : 'false'}${settings.returnToWarehouse ? '' : '&destination=any'}&overview=full&geometries=geojson&steps=true`
    : `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=true`;

  const data = await fetchJson<{
    code: string;
    message?: string;
    routes?: Array<{ legs: Array<{ distance: number; duration: number; steps?: Array<{ geometry?: { coordinates: [number, number][] } }> }> }>;
    trips?: Array<{ legs: Array<{ distance: number; duration: number; steps?: Array<{ geometry?: { coordinates: [number, number][] } }> }> }>;
    waypoints?: Array<{ waypoint_index: number }>;
  }>(url);

  if (data.code !== 'Ok') throw new Error(data.message || `OSRM error: ${data.code}`);
  const route = useTrip ? data.trips?.[0] : data.routes?.[0];
  if (!route?.legs?.length) throw new Error('OSRM tidak mengembalikan rute');

  let orderedStops = [...stops];
  if (useTrip && data.waypoints && data.waypoints.length >= stops.length + 1) {
    orderedStops = data.waypoints
      .slice(1)
      .map((wp, idx) => ({ stop: stops[idx], visitOrder: wp.waypoint_index }))
      .sort((a, b) => a.visitOrder - b.visitOrder)
      .map((e) => e.stop);
  }

  const nodeCoords: [number, number][] = [
    [warehouse.lat, warehouse.lng],
    ...orderedStops.map((s): [number, number] => [s.lat, s.lng]),
    ...(settings.returnToWarehouse ? ([[warehouse.lat, warehouse.lng]] as [number, number][]) : []),
  ];

  return {
    orderedStops,
    optimized: useTrip,
    rawLegs: route.legs.map((leg, i) => {
      const baseSec = leg.duration;
      const adjustedSec = baseSec * bufferFactor;
      const coords: [number, number][] = [];
      for (const step of leg.steps ?? []) {
        for (const [lng, lat] of step.geometry?.coordinates ?? []) {
          const last = coords[coords.length - 1];
          if (!last || last[0] !== lat || last[1] !== lng) coords.push([lat, lng]);
        }
      }
      return {
        distanceMeters: leg.distance,
        durationSec: adjustedSec,
        trafficDelaySec: Math.max(0, adjustedSec - baseSec),
        geometry: coords.length >= 2 ? coords : [nodeCoords[i] ?? [warehouse.lat, warehouse.lng], nodeCoords[i + 1] ?? [warehouse.lat, warehouse.lng]],
      };
    }),
  };
}

function buildRouteResult(params: {
  warehouse: Warehouse;
  orderedStops: CustomerStop[];
  rawLegs: RawRouteLeg[];
  settings: AppSettings;
  providerUsed: ProviderName;
  liveTrafficUsed: boolean;
  truckModeUsed: boolean;
  optimized: boolean;
  fallbackReason?: string;
}): RouteResult {
  const { warehouse, orderedStops, rawLegs, settings, providerUsed, liveTrafficUsed, truckModeUsed, optimized, fallbackReason } = params;
  const spec = VEHICLE_SPECS[settings.vehiclePreset] ?? VEHICLE_SPECS.cde;
  const kmPerLiter = Math.max(0.5, settings.fuelKmPerLiter || spec.fuelKmPerLiter);
  const fuelPrice = Math.max(0, settings.fuelPricePerLiter);

  let currentMin = 0;
  let totalDistanceKm = 0;
  let totalDriveMin = 0;
  let totalTrafficDelayMin = 0;
  let totalServiceMin = 0;
  let totalFuelCostRp = 0;
  const fullGeometry: [number, number][] = [];

  const legs: RouteLeg[] = rawLegs.map((raw, idx) => {
    const isReturn = settings.returnToWarehouse && idx === rawLegs.length - 1;
    const fromName = idx === 0 ? warehouse.name : orderedStops[idx - 1]?.name ?? 'Titik Sebelumnya';
    const targetStop = isReturn ? undefined : orderedStops[idx];
    const toName = isReturn ? warehouse.name : targetStop?.name ?? `Customer ${idx + 1}`;
    const toLat = isReturn ? warehouse.lat : targetStop?.lat ?? warehouse.lat;
    const toLng = isReturn ? warehouse.lng : targetStop?.lng ?? warehouse.lng;

    const distanceKm = raw.distanceMeters / 1000;
    const driveDurationMin = Math.max(1, raw.durationSec / 60);
    const trafficDelayMin = Math.max(0, raw.trafficDelaySec / 60);

    const departInfo = addMinutes(warehouse.departureTime, currentMin);
    currentMin += driveDurationMin;
    const arriveInfo = addMinutes(warehouse.departureTime, currentMin);
    const serviceTimeMin = isReturn ? 0 : Math.max(0, targetStop?.serviceTimeMin ?? settings.defaultServiceTimeMin);
    currentMin += serviceTimeMin;
    const nextDepartInfo = addMinutes(warehouse.departureTime, currentMin);

    const legFuelCostRp = (distanceKm / kmPerLiter) * fuelPrice;
    totalDistanceKm += distanceKm;
    totalDriveMin += driveDurationMin;
    totalTrafficDelayMin += trafficDelayMin;
    totalServiceMin += serviceTimeMin;
    totalFuelCostRp += legFuelCostRp;

    if (raw.geometry.length > 0) {
      if (fullGeometry.length === 0) fullGeometry.push(...raw.geometry);
      else fullGeometry.push(...raw.geometry.slice(1));
    }

    return {
      sequence: idx + 1,
      fromName,
      toName,
      toType: isReturn ? 'warehouse' : 'customer',
      stopId: targetStop?.id,
      lat: toLat,
      lng: toLng,
      distanceKm,
      driveDurationMin,
      trafficDelayMin,
      departTime: departInfo.time,
      arriveTime: arriveInfo.time,
      arriveDayOffset: arriveInfo.dayOffset,
      serviceTimeMin,
      nextDepartTime: nextDepartInfo.time,
      nextDepartDayOffset: nextDepartInfo.dayOffset,
      loadKg: isReturn ? 0 : targetStop?.loadKg ?? 0,
      fuelCostRp: legFuelCostRp,
      geometry: raw.geometry,
    };
  });

  const totalLoadKg = orderedStops.reduce((sum, s) => sum + (s.loadKg || 0), 0);
  const capacityPct = spec.capacityKg > 0 ? (totalLoadKg / spec.capacityKg) * 100 : 0;
  const fuelLiters = totalDistanceKm / kmPerLiter;
  const tollAndParkingRp = Math.max(0, settings.tollAndParkingRp);
  const fixedCostRp = Math.max(0, settings.fixedCostPerTrip);
  const endInfo = addMinutes(warehouse.departureTime, currentMin);

  return {
    id: `route-${Date.now()}`,
    computedAt: new Date().toISOString(),
    providerUsed,
    liveTrafficUsed,
    truckModeUsed,
    optimized,
    returnToWarehouse: settings.returnToWarehouse,
    fallbackReason,
    orderedStops,
    legs,
    fullGeometry,
    summary: {
      totalDistanceKm,
      totalDriveMin,
      totalTrafficDelayMin,
      totalServiceMin,
      totalDurationMin: currentMin,
      departureTime: warehouse.departureTime,
      returnTime: endInfo.time,
      returnDayOffset: endInfo.dayOffset,
      totalLoadKg,
      capacityPct,
      fuelLiters,
      fuelCostRp: totalFuelCostRp,
      tollAndParkingRp,
      fixedCostRp,
      totalCostRp: totalFuelCostRp + tollAndParkingRp + fixedCostRp,
    },
  };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = parseBody(req.body);
  if (!body || !body.warehouse || !Array.isArray(body.stops) || body.stops.length === 0 || !body.settings) {
    return res.status(400).json({ error: 'Payload rute tidak lengkap.' });
  }

  const { warehouse, stops, settings } = body;
  const tomtomKey = (process.env.TOMTOM_API_KEY || process.env.TomTom || '').trim();
  const hereKey = (process.env.HERE_API_KEY || process.env.HERE || '').trim();
  const spec = VEHICLE_SPECS[settings.vehiclePreset] ?? VEHICLE_SPECS.cde;
  const notes: string[] = [];

  const order: readonly ProviderName[] =
    settings.routingMode === 'osrm'
      ? ['osrm']
      : settings.routingMode === 'here'
        ? ['here', 'tomtom', 'osrm']
        : ['tomtom', 'here', 'osrm'];

  for (const provider of order) {
    try {
      if (provider === 'tomtom') {
        if (!tomtomKey) {
          if (settings.routingMode === 'tomtom') {
            notes.push('API Key TomTom belum diset di server Vercel — dialihkan.');
          }
          continue;
        }
        const out = await calculateTomTom(warehouse, stops, settings, tomtomKey);
        return res.status(200).json(
          buildRouteResult({
            warehouse,
            orderedStops: out.orderedStops,
            rawLegs: out.rawLegs,
            settings,
            providerUsed: 'tomtom',
            liveTrafficUsed: true,
            truckModeUsed: spec.isTruck,
            optimized: out.optimized,
            fallbackReason: notes.length ? notes.join(' ') : undefined,
          })
        );
      }

      if (provider === 'here') {
        if (!hereKey) {
          if (settings.routingMode === 'here') {
            notes.push('API Key HERE belum diset di server Vercel — dialihkan.');
          }
          continue;
        }
        const out = await calculateHere(warehouse, stops, settings, hereKey);
        return res.status(200).json(
          buildRouteResult({
            warehouse,
            orderedStops: out.orderedStops,
            rawLegs: out.rawLegs,
            settings,
            providerUsed: 'here',
            liveTrafficUsed: true,
            truckModeUsed: spec.isTruck,
            optimized: out.optimized,
            fallbackReason: notes.length ? notes.join(' ') : undefined,
          })
        );
      }

      if (provider === 'osrm') {
        const out = await calculateOsrm(warehouse, stops, settings);
        return res.status(200).json(
          buildRouteResult({
            warehouse,
            orderedStops: out.orderedStops,
            rawLegs: out.rawLegs,
            settings,
            providerUsed: 'osrm',
            liveTrafficUsed: false,
            truckModeUsed: false,
            optimized: out.optimized,
            fallbackReason: notes.length ? notes.join(' ') : undefined,
          })
        );
      }
    } catch (err) {
      notes.push(err instanceof Error ? err.message : `${provider} gagal`);
    }
  }

  return res.status(502).json({ error: notes.join(' | ') || 'Semua mesin rute gagal.' });
}
