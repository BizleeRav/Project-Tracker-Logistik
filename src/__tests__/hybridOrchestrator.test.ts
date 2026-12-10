import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_CUSTOMERS, DEMO_WAREHOUSE } from '../data/jabodetabekDemo';
import { DEFAULT_SETTINGS, HERE_MONTHLY_LIMIT, TOMTOM_DAILY_LIMIT } from '../data/presets';
import { getCurrentMonthIso, getTodayIsoDate } from '../lib/format';
import { ProviderError } from '../services/routing/errors';
import * as hereProvider from '../services/routing/hereProvider';
import { calculateHybridRoute } from '../services/routing/hybridOrchestrator';
import * as osrmProvider from '../services/routing/osrmProvider';
import * as tomtomProvider from '../services/routing/tomtomProvider';
import type { QuotaState } from '../types/logistics';

const makeRawLeg = () => ({
  distanceMeters: 12000,
  durationSec: 1200,
  trafficDelaySec: 120,
  geometry: [[-6.29, 107.14], [-6.24, 106.99]] as [number, number][],
});

describe('calculateHybridRoute', () => {
  const baseQuota: QuotaState = {
    tomtomDate: getTodayIsoDate(),
    tomtomCount: 0,
    hereMonth: getCurrentMonthIso(),
    hereCount: 0,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('uses OSRM immediately when no API keys are provided in auto mode', async () => {
    const osrmSpy = vi.spyOn(osrmProvider, 'calculateWithOsrm').mockResolvedValue({
      orderedStops: [DEMO_CUSTOMERS[0]],
      rawLegs: [makeRawLeg(), makeRawLeg()],
      optimized: false,
    });

    const out = await calculateHybridRoute(
      DEMO_WAREHOUSE,
      [DEMO_CUSTOMERS[0]],
      { ...DEFAULT_SETTINGS, proxyBaseUrl: '', routingMode: 'auto', tomtomApiKey: '', hereApiKey: '' },
      baseQuota
    );

    expect(osrmSpy).toHaveBeenCalledTimes(1);
    expect(out.result.providerUsed).toBe('osrm');
    expect(out.updatedQuota.tomtomCount).toBe(0);
  });

  it('falls back from TomTom quota error -> HERE -> increments HERE quota', async () => {
    vi.spyOn(tomtomProvider, 'calculateWithTomTom').mockRejectedValue(
      new ProviderError('tomtom', 'QUOTA', 'Kuota TomTom habis')
    );
    const hereSpy = vi.spyOn(hereProvider, 'calculateWithHere').mockResolvedValue({
      orderedStops: [DEMO_CUSTOMERS[0]],
      rawLegs: [makeRawLeg(), makeRawLeg()],
      optimized: false,
    });

    const out = await calculateHybridRoute(
      DEMO_WAREHOUSE,
      [DEMO_CUSTOMERS[0]],
      {
        ...DEFAULT_SETTINGS,
        proxyBaseUrl: '',
        routingMode: 'auto',
        tomtomApiKey: 'tt-key',
        hereApiKey: 'here-key',
      },
      baseQuota
    );

    expect(hereSpy).toHaveBeenCalledTimes(1);
    expect(out.result.providerUsed).toBe('here');
    expect(out.result.fallbackReason).toContain('Kuota TomTom habis');
    expect(out.updatedQuota.hereCount).toBe(1);
    expect(out.updatedQuota.tomtomCount).toBe(0);
  });

  it('skips TomTom and HERE when quotas hit limits and falls back to OSRM', async () => {
    const osrmSpy = vi.spyOn(osrmProvider, 'calculateWithOsrm').mockResolvedValue({
      orderedStops: [DEMO_CUSTOMERS[0]],
      rawLegs: [makeRawLeg(), makeRawLeg()],
      optimized: false,
    });
    const tomtomSpy = vi.spyOn(tomtomProvider, 'calculateWithTomTom');
    const hereSpy = vi.spyOn(hereProvider, 'calculateWithHere');

    const out = await calculateHybridRoute(
      DEMO_WAREHOUSE,
      [DEMO_CUSTOMERS[0]],
      {
        ...DEFAULT_SETTINGS,
        proxyBaseUrl: '',
        routingMode: 'auto',
        tomtomApiKey: 'tt-key',
        hereApiKey: 'here-key',
      },
      {
        ...baseQuota,
        tomtomCount: TOMTOM_DAILY_LIMIT,
        hereCount: HERE_MONTHLY_LIMIT,
      }
    );

    expect(tomtomSpy).not.toHaveBeenCalled();
    expect(hereSpy).not.toHaveBeenCalled();
    expect(osrmSpy).toHaveBeenCalledTimes(1);
    expect(out.result.providerUsed).toBe('osrm');
  });
});

