import { describe, expect, it } from 'vitest';
import { generateTemplateCsv, parseCustomersCsv } from '../lib/csv';

describe('CSV customer import & template', () => {
  it('parses generated template CSV cleanly', () => {
    const csv = generateTemplateCsv();
    const res = parseCustomersCsv(csv, 15);
    expect(res.skippedRows).toBe(0);
    expect(res.stops).toHaveLength(3);
    expect(res.stops[0].name).toBe('Toko Maju Bekasi');
    expect(res.stops[0].lat).toBeCloseTo(-6.2447, 4);
    expect(res.stops[1].serviceTimeMin).toBe(20);
  });

  it('supports semicolon delimiter and skips invalid rows', () => {
    const raw = [
      'nama;alamat;lat;lng;bongkar;muatan',
      'Toko A;Bekasi;-6.25;106.99;12;400',
      'Row Rusak;Bekasi;invalid;106.99;10;100',
    ].join('\n');

    const res = parseCustomersCsv(raw, 15);
    expect(res.stops).toHaveLength(1);
    expect(res.skippedRows).toBe(1);
    expect(res.stops[0].serviceTimeMin).toBe(12);
    expect(res.stops[0].loadKg).toBe(400);
  });
});

