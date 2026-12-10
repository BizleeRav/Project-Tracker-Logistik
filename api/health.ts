/**
 * Health & provider readiness endpoint for the Routely Vercel Proxy.
 * Never exposes secret API keys; only reports boolean availability.
 */
export default function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  return res.status(200).json({
    ok: true,
    app: 'Routely Proxy',
    providers: {
      tomtom: Boolean((process.env.TOMTOM_API_KEY || process.env.TomTom || '').trim()),
      here: Boolean((process.env.HERE_API_KEY || '').trim()),
      osrm: true,
    },
  });
}

