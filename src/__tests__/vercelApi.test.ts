import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import healthHandler from '../../api/health';
import routeHandler from '../../api/route';
import { DEMO_CUSTOMERS, DEMO_WAREHOUSE } from '../data/jabodetabekDemo';
import { DEFAULT_SETTINGS } from '../data/presets';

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
  const prevTomTomAlias = process.env.TomTom;
  const prevHere = process.env.HERE_API_KEY;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.TOMTOM_API_KEY = '';
    process.env.TomTom = 'secret-tomtom-key';
    process.env.HERE_API_KEY = '';
  });

  afterEach(() => {
    process.env.TOMTOM_API_KEY = prevTomTom;
    process.env.TomTom = prevTomTomAlias;
    process.env.HERE_API_KEY = prevHere;
  });

  it('health endpoint detects TomTom alias without exposing secrets', () => {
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

  it('route endpoint uses TomTom alias via fetch when configured', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        routes: [
          {
            legs: [
              {
                summary: {
                  lengthInMeters: 25000,
                  travelTimeInSeconds: 2400,
                  trafficDelayInSeconds: 300,
                },
                points: [
                  { latitude: -6.2986, longitude: 107.1456 },
                  { latitude: -6.2447, longitude: 106.9936 },
                ],
              },
              {
                summary: {
                  lengthInMeters: 25000,
                  travelTimeInSeconds: 2400,
                  trafficDelayInSeconds: 300,
                },
                points: [
                  { latitude: -6.2447, longitude: 106.9936 },
                  { latitude: -6.2986, longitude: 107.1456 },
                ],
              },
            ],
          },
        ],
      }),
    } as Response);

    const res = createMockRes();
    await routeHandler(
      {
        method: 'POST',
        body: {
          warehouse: DEMO_WAREHOUSE,
          stops: [DEMO_CUSTOMERS[0]],
          settings: { ...DEFAULT_SETTINGS, routingMode: 'auto' },
        },
      },
      res
    );

    expect(res.statusCode).toBe(200);
    expect((res.body as any).providerUsed).toBe('tomtom');
    expect((res.body as any).liveTrafficUsed).toBe(true);
    expect((res.body as any).summary.totalDistanceKm).toBeCloseTo(50, 1);
  });

  it('route endpoint parses stringified JSON body and routes via OSRM', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        code: 'Ok',
        routes: [
          {
            legs: [
              {
                distance: 15000,
                duration: 1200,
                steps: [
                  {
                    geometry: {
                      coordinates: [
                        [107.1456, -6.2986],
                        [106.9936, -6.2447],
                      ],
                    },
                  },
                ],
              },
              {
                distance: 15000,
                duration: 1200,
                steps: [
                  {
                    geometry: {
                      coordinates: [
                        [106.9936, -6.2447],
                        [107.1456, -6.2986],
                      ],
                    },
                  },
                ],
              },
            ],
          },
        ],
      }),
    } as Response);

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
