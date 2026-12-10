import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../data/presets';
import { buildRouteResult } from '../services/routing/scheduleCalculator';
import type { CustomerStop, RawRouteLeg, Warehouse } from '../types/logistics';

const mockWarehouse: Warehouse = {
  id: 'wh-1',
  name: 'Warehouse Cikarang',
  address: 'Jababeka',
  lat: -6.2986,
  lng: 107.1456,
  departureTime: '08:00',
};

const mockStops: CustomerStop[] = [
  {
    id: 'c1',
    name: 'Customer A',
    address: 'Bekasi',
    lat: -6.2447,
    lng: 106.9936,
    serviceTimeMin: 15,
    loadKg: 1000,
    enabled: true,
  },
  {
    id: 'c2',
    name: 'Customer B',
    address: 'Cakung',
    lat: -6.1856,
    lng: 106.9428,
    serviceTimeMin: 20,
    loadKg: 1500,
    enabled: true,
  },
];

describe('buildRouteResult', () => {
  it('computes ETA, unloading duration, return time, capacity, and Rupiah cost breakdown', () => {
    const rawLegs: RawRouteLeg[] = [
      { distanceMeters: 18000, durationSec: 1800, trafficDelaySec: 300, geometry: [[-6.29, 107.14], [-6.24, 106.99]] },
      { distanceMeters: 9000, durationSec: 1200, trafficDelaySec: 0, geometry: [[-6.24, 106.99], [-6.18, 106.94]] },
      { distanceMeters: 27000, durationSec: 2400, trafficDelaySec: 0, geometry: [[-6.18, 106.94], [-6.29, 107.14]] },
    ];

    const res = buildRouteResult({
      warehouse: mockWarehouse,
      orderedStops: mockStops,
      rawLegs,
      settings: {
        ...DEFAULT_SETTINGS,
        fuelKmPerLiter: 9,
        fuelPricePerLiter: 10000,
        tollAndParkingRp: 50000,
        fixedCostPerTrip: 100000,
        returnToWarehouse: true,
      },
      providerUsed: 'osrm',
      liveTrafficUsed: false,
      truckModeUsed: false,
      optimized: true,
    });

    // Total distance = 18 + 9 + 27 = 54 km
    expect(res.summary.totalDistanceKm).toBeCloseTo(54, 2);
    // Leg 1: depart 08:00 + 30m -> arrive 08:30, service 15m -> next 08:45
    expect(res.legs[0].departTime).toBe('08:00');
    expect(res.legs[0].arriveTime).toBe('08:30');
    expect(res.legs[0].nextDepartTime).toBe('08:45');
    // Leg 2: depart 08:45 + 20m -> arrive 09:05, service 20m -> next 09:25
    expect(res.legs[1].arriveTime).toBe('09:05');
    expect(res.legs[1].nextDepartTime).toBe('09:25');
    // Return leg: depart 09:25 + 40m -> return 10:05
    expect(res.legs[2].toType).toBe('warehouse');
    expect(res.summary.returnTime).toBe('10:05');
    // Fuel: 54 / 9 = 6 L * 10000 = 60000 + 50000 + 100000 = 210000
    expect(res.summary.fuelLiters).toBeCloseTo(6, 2);
    expect(res.summary.totalCostRp).toBeCloseTo(210000, 0);
    // Load: 2500 / 2500 CDE capacity = 100%
    expect(res.summary.capacityPct).toBeCloseTo(100, 1);
  });

  it('handles midnight rollover cleanly', () => {
    const lateWh: Warehouse = { ...mockWarehouse, departureTime: '23:30' };
    const rawLegs: RawRouteLeg[] = [
      { distanceMeters: 10000, durationSec: 3600, trafficDelaySec: 0, geometry: [] },
    ];
    const res = buildRouteResult({
      warehouse: lateWh,
      orderedStops: [mockStops[0]],
      rawLegs,
      settings: { ...DEFAULT_SETTINGS, returnToWarehouse: false },
      providerUsed: 'osrm',
      liveTrafficUsed: false,
      truckModeUsed: false,
      optimized: false,
    });

    expect(res.legs[0].arriveTime).toBe('00:30');
    expect(res.legs[0].arriveDayOffset).toBe(1);
    expect(res.summary.returnTime).toBe('00:45');
    expect(res.summary.returnDayOffset).toBe(1);
  });
});

