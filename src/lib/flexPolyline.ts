/**
 * Decoder for HERE Flexible Polyline encoding format.
 * Produces [latitude, longitude][] pairs compatible with Leaflet.
 */

const DECODING_TABLE = [
  62, -1, -1, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, -1, -1, -1, -1, -1, -1, -1,
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
  22, 23, 24, 25, -1, -1, -1, -1, 63, -1, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35,
  36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51,
];

const FORMAT_VERSION = 1;

function decodeChar(char: string): number {
  const code = char.charCodeAt(0);
  if (code < 45 || code > 122) {
    throw new Error(`Invalid character in flexible polyline: ${char}`);
  }
  const val = DECODING_TABLE[code - 45];
  if (val < 0) {
    throw new Error(`Invalid character in flexible polyline: ${char}`);
  }
  return val;
}

function toSigned(val: number): number {
  let res = val;
  if (res & 1) {
    res = ~res;
  }
  return res >> 1;
}

function decodeUnsignedValues(encoded: string): number[] {
  let result = 0;
  let shift = 0;
  const values: number[] = [];

  for (let i = 0; i < encoded.length; i++) {
    const value = decodeChar(encoded[i]);
    result |= (value & 0x1f) << shift;
    if ((value & 0x20) === 0) {
      values.push(result);
      result = 0;
      shift = 0;
    } else {
      shift += 5;
    }
  }

  if (shift > 0) {
    throw new Error('Invalid flexible polyline encoding (truncated value)');
  }

  return values;
}

export function decodeFlexiblePolyline(encoded: string): [number, number][] {
  if (!encoded) return [];

  const decoder = decodeUnsignedValues(encoded);
  if (decoder.length < 2) {
    throw new Error('Invalid flexible polyline header');
  }

  const version = decoder[0];
  if (version !== FORMAT_VERSION) {
    throw new Error(`Unsupported flexible polyline version: ${version}`);
  }

  const header = decoder[1];
  const precision = header & 0x0f;
  const thirdDim = (header >> 4) & 0x07;
  const hasThirdDim = thirdDim !== 0;

  const factorDegree = Math.pow(10, precision);
  let lastLat = 0;
  let lastLng = 0;

  const coordinates: [number, number][] = [];
  let idx = 2;

  while (idx < decoder.length) {
    const deltaLat = toSigned(decoder[idx++]);
    if (idx >= decoder.length) break;
    const deltaLng = toSigned(decoder[idx++]);

    lastLat += deltaLat;
    lastLng += deltaLng;

    if (hasThirdDim && idx < decoder.length) {
      idx++; // skip 3rd dimension (elevation/etc.)
    }

    coordinates.push([
      Number((lastLat / factorDegree).toFixed(precision)),
      Number((lastLng / factorDegree).toFixed(precision)),
    ]);
  }

  return coordinates;
}

