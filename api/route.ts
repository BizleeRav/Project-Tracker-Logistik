/**
 * Optional Vercel Serverless Proxy for Team Deployment (max ~10 users).
 * Stores TomTom & HERE API keys safely in server environment variables.
 */
import type { AppSettings, CustomerStop, Warehouse } from '../src/types/logistics';
import { calculateWithHere } from '../src/services/routing/hereProvider';
import { calculateWithOsrm } from '../src/services/routing/osrmProvider';
import { buildRouteResult } from '../src/services/routing/scheduleCalculator';
import { calculateWithTomTom } from '../src/services/routing/tomtomProvider';
import { VEHICLE_PRESETS } from '../src/data/presets';

interface ProxyRequestBody {
  warehouse: Warehouse;
  stops: CustomerStop[];
  settings: AppSettings;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = (req.body ?? {}) as ProxyRequestBody;
  const { warehouse, stops, settings } = body;
  if (!warehouse || !Array.isArray(stops) || stops.length === 0 || !settings) {
    return res.status(400).json({ error: 'Invalid route payload' });
  }

  const tomtomKey = process.env.TOMTOM_API_KEY || '';
  const hereKey = process.env.HERE_API_KEY || '';
  const preset = VEHICLE_PRESETS[settings.vehiclePreset] ?? VEHICLE_PRESETS.cde;
  const notes: string[] = [];

  const order =
    settings.routingMode === 'osrm'
      ? (['osrm'] as const)
      : settings.routingMode === 'here'
        ? (['here', 'tomtom', 'osrm'] as const)
        : (['tomtom', 'here', 'osrm'] as const);

  for (const provider of order) {
    try {
      if (provider === 'tomtom' && tomtomKey) {
        const out = await calculateWithTomTom(warehouse, stops, settings, tomtomKey);
        return res.status(200).json(
          buildRouteResult({
            warehouse,
            orderedStops: out.orderedStops,
            rawLegs: out.rawLegs,
            settings,
            providerUsed: 'tomtom',
            liveTrafficUsed: true,
            truckModeUsed: preset.isTruck,
            optimized: out.optimized,
            fallbackReason: notes.length ? notes.join(' ') : undefined,
          })
        );
      }

      if (provider === 'here' && hereKey) {
        const out = await calculateWithHere(warehouse, stops, settings, hereKey);
        return res.status(200).json(
          buildRouteResult({
            warehouse,
            orderedStops: out.orderedStops,
            rawLegs: out.rawLegs,
            settings,
            providerUsed: 'here',
            liveTrafficUsed: true,
            truckModeUsed: preset.isTruck,
            optimized: out.optimized,
            fallbackReason: notes.length ? notes.join(' ') : undefined,
          })
        );
      }

      if (provider === 'osrm') {
        const out = await calculateWithOsrm(warehouse, stops, settings);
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
      notes.push(err instanceof Error ? err.message : `${provider} failed`);
    }
  }

  return res.status(502).json({ error: notes.join(' | ') || 'Routing failed' });
}

