import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import healthHandler from '../../api/health';
import routeHandler from '../../api/route';
import { DEMO_CUSTOMERS, DEMO_WAREHOUSE } from '../data/jabodetabekDemo';
import { DEFAULT_SETTINGS } from '../data/presets';
import * as osrmProvider from '../services/routing/osrmProvider';

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: unknown = undefined;
  let ended = false;

  const res = {
    setHeader(key: string, val: string) {
      headers[key] = val;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      jsonBody = payload;
      ended = true;
      return res;
    },
    end() {
      ended = true;
      return res;
    },
    get statusCode() {
      return statusCode;
    },
    get body() {
      return jsonBody;
    },
    get headers() {
      return headers;
    },
    get ended() {
      return ended;
    },
  };

  return res;
}

describe('Vercel Serverless API handlers', () => {
  const prevTomTom = process.env.TOMTOM_API_KEY;
  const prevHere = process.env.HERE_API_KEY;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.TOMTOM_API_KEY = 'secret-tomtom-key';
    process.env.HERE_API_KEY = '';
  });

  afterEach(() => {
    process.env.TOMTOM_API_KEY = prevTomTom;
    process.env.HERE_API_KEY = prevHere;
  });

  it('health endpoint reports boolean availability without exposing secrets', () => {
    const res = createMockRes();
    healthHandler({ method: 'GET' }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      app: 'Routely Proxy',
      providers: {
        tomtom: true,
        here: false,
        osrm: true,
      },
    });
    expect(JSON.stringify(res.body)).not.toContain('secret-tomtom-key');
  });

  it('route endpoint handles OPTIONS, rejects GET, and validates payload', async () => {
    const optRes = createMockRes();
    await routeHandler({ method: 'OPTIONS' }, optRes);
    expect(optRes.statusCode).toBe(200);
    expect(optRes.ended).toBe(true);

    const getRes = createMockRes();
    await routeHandler({ method: 'GET' }, getRes);
    expect(getRes.statusCode).toBe(405);

    const badRes = createMockRes();
    await routeHandler({ method: 'POST', body: '{}' }, badRes);
    expect(badRes.statusCode).toBe(400);
  });

  it('route endpoint parses stringified JSON body and returns OSRM route when requested', async () => {
    vi.spyOn(osrmProvider, 'calculateWithOsrm').mockResolvedValue({
      orderedStops: [DEMO_CUSTOMERS[0]],
      rawLegs: [
        {
          distanceMeters: 15000,
          durationSec: 1200,
          trafficDelaySec: 120,
          geometry: [[-6.29, 107.14], [-6.24, 106.99]],
        },
        {
          distanceMeters: 15000,
          durationSec: 1200,
          trafficDelaySec: 120,
          geometry: [[-6.24, 106.99], [-6.29, 107.14]],
        },
      ],
      optimized: false,
    });

    const res = createMockRes();
    await routeHandler(
      {
        method: 'POST',
        body: JSON.stringify({
          warehouse: DEMO_WAREHOUSE,
          stops: [DEMO_CUSTOMERS[0]],
          settings: { ...DEFAULT_SETTINGS, routingMode: 'osrm' },
        }),
      },
      res
    );

    expect(res.statusCode).toBe(200);
    expect((res.body as any).providerUsed).toBe('osrm');
    expect((res.body as any).summary.totalDistanceKm).toBeCloseTo(30, 1);
  });
});

