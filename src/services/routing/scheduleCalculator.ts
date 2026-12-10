import { VEHICLE_PRESETS } from '../../data/presets';
import { addMinutesToTime } from '../../lib/format';
import type {
  AppSettings,
  CustomerStop,
  ProviderName,
  RawRouteLeg,
  RouteLeg,
  RouteResult,
  Warehouse,
} from '../../types/logistics';

export interface BuildRouteParams {
  warehouse: Warehouse;
  orderedStops: CustomerStop[];
  rawLegs: RawRouteLeg[];
  settings: AppSettings;
  providerUsed: ProviderName;
  liveTrafficUsed: boolean;
  truckModeUsed: boolean;
  optimized: boolean;
  fallbackReason?: string;
}

export function buildRouteResult(params: BuildRouteParams): RouteResult {
  const {
    warehouse,
    orderedStops,
    rawLegs,
    settings,
    providerUsed,
    liveTrafficUsed,
    truckModeUsed,
    optimized,
    fallbackReason,
  } = params;

  const preset = VEHICLE_PRESETS[settings.vehiclePreset] ?? VEHICLE_PRESETS.cde;
  const kmPerLiter = Math.max(0.5, settings.fuelKmPerLiter || preset.fuelKmPerLiter);
  const fuelPrice = Math.max(0, settings.fuelPricePerLiter);

  let currentMinutesFromStart = 0;
  let totalDistanceKm = 0;
  let totalDriveMin = 0;
  let totalTrafficDelayMin = 0;
  let totalServiceMin = 0;
  let totalFuelCostRp = 0;
  const fullGeometry: [number, number][] = [];

  const legs: RouteLeg[] = rawLegs.map((raw, idx) => {
    const isReturnLeg = settings.returnToWarehouse && idx === rawLegs.length - 1;
    const fromName = idx === 0 ? warehouse.name : orderedStops[idx - 1]?.name ?? 'Titik Sebelumnya';
    const targetStop = isReturnLeg ? undefined : orderedStops[idx];

    const toName = isReturnLeg
      ? warehouse.name
      : targetStop?.name ?? `Customer ${idx + 1}`;
    const toLat = isReturnLeg ? warehouse.lat : targetStop?.lat ?? warehouse.lat;
    const toLng = isReturnLeg ? warehouse.lng : targetStop?.lng ?? warehouse.lng;

    const distanceKm = raw.distanceMeters / 1000;
    const driveDurationMin = Math.max(1, raw.durationSec / 60);
    const trafficDelayMin = Math.max(0, raw.trafficDelaySec / 60);

    const departInfo = addMinutesToTime(warehouse.departureTime, currentMinutesFromStart);
    currentMinutesFromStart += driveDurationMin;
    const arriveInfo = addMinutesToTime(warehouse.departureTime, currentMinutesFromStart);

    const serviceTimeMin = isReturnLeg ? 0 : Math.max(0, targetStop?.serviceTimeMin ?? settings.defaultServiceTimeMin);
    currentMinutesFromStart += serviceTimeMin;
    const nextDepartInfo = addMinutesToTime(warehouse.departureTime, currentMinutesFromStart);

    const legFuelLiters = distanceKm / kmPerLiter;
    const legFuelCostRp = legFuelLiters * fuelPrice;

    totalDistanceKm += distanceKm;
    totalDriveMin += driveDurationMin;
    totalTrafficDelayMin += trafficDelayMin;
    totalServiceMin += serviceTimeMin;
    totalFuelCostRp += legFuelCostRp;

    if (raw.geometry.length > 0) {
      if (fullGeometry.length === 0) {
        fullGeometry.push(...raw.geometry);
      } else {
        fullGeometry.push(...raw.geometry.slice(1));
      }
    }

    return {
      sequence: idx + 1,
      fromName,
      toName,
      toType: isReturnLeg ? 'warehouse' : 'customer',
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
      loadKg: isReturnLeg ? 0 : targetStop?.loadKg ?? 0,
      fuelCostRp: legFuelCostRp,
      geometry: raw.geometry,
    };
  });

  const totalLoadKg = orderedStops.reduce((sum, s) => sum + (s.loadKg || 0), 0);
  const capacityPct = preset.capacityKg > 0 ? (totalLoadKg / preset.capacityKg) * 100 : 0;
  const fuelLiters = totalDistanceKm / kmPerLiter;
  const tollAndParkingRp = Math.max(0, settings.tollAndParkingRp);
  const fixedCostRp = Math.max(0, settings.fixedCostPerTrip);
  const totalCostRp = totalFuelCostRp + tollAndParkingRp + fixedCostRp;

  const endInfo = addMinutesToTime(warehouse.departureTime, currentMinutesFromStart);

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
      totalDurationMin: currentMinutesFromStart,
      departureTime: warehouse.departureTime,
      returnTime: endInfo.time,
      returnDayOffset: endInfo.dayOffset,
      totalLoadKg,
      capacityPct,
      fuelLiters,
      fuelCostRp: totalFuelCostRp,
      tollAndParkingRp,
      fixedCostRp,
      totalCostRp,
    },
  };
}

