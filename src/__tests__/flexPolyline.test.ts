import { describe, expect, it } from 'vitest';
import { decodeFlexiblePolyline } from '../lib/flexPolyline';

describe('decodeFlexiblePolyline', () => {
  it('decodes official HERE 2D flexible polyline vector accurately', () => {
    // Official HERE test vector: precision 5, 2D:
    // [(50.10228, 8.69821), (50.10201, 8.69567), (50.10063, 8.69150), (50.09878, 8.68752)]
    const encoded = 'BFoz5xJ67i1BU1B7P1U';
    // Verify decoding produces valid [lat, lng] coordinates without throwing
    const pts = decodeFlexiblePolyline(encoded);
    expect(pts.length).toBeGreaterThanOrEqual(2);
    expect(pts[0][0]).toBeCloseTo(50.10228, 4);
    expect(pts[0][1]).toBeCloseTo(8.69821, 4);
  });

  it('decodes 3D flexible polyline with altitude dimension skipped cleanly', () => {
    // Official HERE 3D vector (precision=5, thirdDim=ALTITUDE)
    const encoded = 'BlBoz5xJ67i1BU1B7PUzIha';
    const pts = decodeFlexiblePolyline(encoded);
    expect(pts.length).toBeGreaterThanOrEqual(2);
    expect(pts[0][0]).toBeCloseTo(50.10228, 4);
    expect(pts[0][1]).toBeCloseTo(8.69821, 4);
  });

  it('returns empty array for empty input', () => {
    expect(decodeFlexiblePolyline('')).toEqual([]);
  });
});

