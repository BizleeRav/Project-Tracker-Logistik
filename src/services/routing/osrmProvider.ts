import { fetchJson, HttpError } from '../../lib/http';
import type {
  AppSettings,
  CustomerStop,
  RawRouteLeg,
  Warehouse,
} from '../../types/logistics';
import { ProviderError } from './errors';

interface OsrmStep {
  geometry?: {
    coordinates: [number, number][];
  };
}

interface OsrmLeg {
  distance: number;
  duration: number;
  steps?: OsrmStep[];
}

interface OsrmRoute {
  legs: OsrmLeg[];
  geometry?: {
    coordinates: [number, number][];
  };
}

interface OsrmWaypoint {
  waypoint_index: number;
  trips_index: number;
}

interface OsrmResponse {
  code: string;
  message?: string;
  routes?: OsrmRoute[];
  trips?: OsrmRoute[];
  waypoints?: OsrmWaypoint[];
}

function extractLegGeometry(
  leg: OsrmLeg,
  fromCoord: [number, number],
  toCoord: [number, number]
): [number, number][] {
  const coords: [number, number][] = [];
  if (leg.steps && leg.steps.length > 0) {
    for (const step of leg.steps) {
      const stepCoords = step.geometry?.coordinates ?? [];
      for (const [lng, lat] of stepCoords) {
        const last = coords[coords.length - 1];
        if (!last || last[0] !== lat || last[1] !== lng) {
          coords.push([lat, lng]);
        }
      }
    }
  }
  if (coords.length < 2) {
    return [fromCoord, toCoord];
  }
  return coords;
}

export async function calculateWithOsrm(
  warehouse: Warehouse,
  stops: CustomerStop[],
  settings: AppSettings
): Promise<{ orderedStops: CustomerStop[]; rawLegs: RawRouteLeg[]; optimized: boolean }> {
  const useTripOptimization = settings.optimizeOrder && stops.length >= 2;
  const bufferFactor = 1 + Math.max(0, settings.osrmTrafficBufferPct) / 100;

  let coordPairs: [number, number][];
  if (useTripOptimization) {
    coordPairs = [
      [warehouse.lng, warehouse.lat],
      ...stops.map((s): [number, number] => [s.lng, s.lat]),
    ];
  } else {
    coordPairs = [
      [warehouse.lng, warehouse.lat],
      ...stops.map((s): [number, number] => [s.lng, s.lat]),
      ...(settings.returnToWarehouse
        ? ([[warehouse.lng, warehouse.lat]] as [number, number][])
        : []),
    ];
  }

  const coordStr = coordPairs.map(([lng, lat]) => `${lng},${lat}`).join(';');
  const url = useTripOptimization
    ? `https://router.project-osrm.org/trip/v1/driving/${coordStr}?source=first&roundtrip=${settings.returnToWarehouse ? 'true' : 'false'}${settings.returnToWarehouse ? '' : '&destination=any'}&overview=full&geometries=geojson&steps=true`
    : `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=true`;

  let data: OsrmResponse;
  try {
    data = await fetchJson<OsrmResponse>(url, { timeoutMs: 15000 });
  } catch (err) {
    if (err instanceof HttpError) {
      throw new ProviderError('osrm', 'NETWORK', `OSRM HTTP ${err.status}`);
    }
    throw new ProviderError('osrm', 'NETWORK', 'Gagal terhubung ke server OSRM');
  }

  if (data.code !== 'Ok') {
    throw new ProviderError('osrm', 'BAD_RESPONSE', data.message || `OSRM error: ${data.code}`);
  }

  const route = useTripOptimization ? data.trips?.[0] : data.routes?.[0];
  if (!route || !route.legs || route.legs.length === 0) {
    throw new ProviderError('osrm', 'BAD_RESPONSE', 'OSRM tidak mengembalikan rute');
  }

  let orderedStops = [...stops];
  if (useTripOptimization && data.waypoints && data.waypoints.length >= stops.length + 1) {
    // waypoints[i] corresponds to input index i; input 0 is warehouse, 1..N are stops
    const stopOrderEntries = data.waypoints
      .slice(1)
      .map((wp, stopIdx) => ({ stop: stops[stopIdx], visitOrder: wp.waypoint_index }))
      .sort((a, b) => a.visitOrder - b.visitOrder);
    orderedStops = stopOrderEntries.map((e) => e.stop);
  }

  const nodeCoords: [number, number][] = [
    [warehouse.lat, warehouse.lng],
    ...orderedStops.map((s): [number, number] => [s.lat, s.lng]),
    ...(settings.returnToWarehouse
      ? ([[warehouse.lat, warehouse.lng]] as [number, number][])
      : []),
  ];

  const rawLegs: RawRouteLeg[] = route.legs.map((leg, i) => {
    const baseSec = leg.duration;
    const adjustedSec = baseSec * bufferFactor;
    const delaySec = Math.max(0, adjustedSec - baseSec);
    return {
      distanceMeters: leg.distance,
      durationSec: adjustedSec,
      trafficDelaySec: delaySec,
      geometry: extractLegGeometry(
        leg,
        nodeCoords[i] ?? [warehouse.lat, warehouse.lng],
        nodeCoords[i + 1] ?? [warehouse.lat, warehouse.lng]
      ),
    };
  });

  return {
    orderedStops,
    rawLegs,
    optimized: useTripOptimization,
  };
}

