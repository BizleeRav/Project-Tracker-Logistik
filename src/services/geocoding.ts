import { fetchJson } from '../lib/http';
import type { GeocodingResult } from '../types/logistics';

interface NominatimSearchItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
}

interface NominatimReverseItem {
  display_name?: string;
  name?: string;
}

const NOMINATIM_HEADERS = {
  'User-Agent': 'RoutelyLogisticsApp/1.0',
  'Accept-Language': 'id,en',
};

export async function searchAddress(query: string): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const params = new URLSearchParams({
    format: 'json',
    addressdetails: '1',
    countrycodes: 'id',
    limit: '6',
    q: trimmed,
  });

  const data = await fetchJson<NominatimSearchItem[]>(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    { headers: NOMINATIM_HEADERS, timeoutMs: 10000 }
  );

  return data.map((item) => {
    const parts = item.display_name.split(',').map((s) => s.trim());
    const shortName = item.name?.trim() || parts[0] || trimmed;
    return {
      placeId: String(item.place_id),
      displayName: item.display_name,
      shortName,
      lat: Number(item.lat),
      lng: Number(item.lon),
    };
  });
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const params = new URLSearchParams({
      format: 'json',
      lat: String(lat),
      lon: String(lng),
      zoom: '17',
    });
    const res = await fetchJson<NominatimReverseItem>(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      { headers: NOMINATIM_HEADERS, timeoutMs: 8000 }
    );
    if (res.display_name) {
      return res.display_name.split(',').slice(0, 3).map((s) => s.trim()).join(', ');
    }
  } catch {
    // Fallback to raw coordinate string when offline or throttled
  }
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

