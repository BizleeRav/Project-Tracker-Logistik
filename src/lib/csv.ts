import type { CustomerStop, RouteResult, Warehouse } from '../types/logistics';
import { formatDuration, formatKm, formatRupiah } from './format';

export interface CsvImportResult {
  stops: CustomerStop[];
  skippedRows: number;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses customer stops from CSV text (comma or semicolon separated).
 * Expected columns (case-insensitive, flexible names):
 * nama/name, alamat/address, lat/latitude, lng/lon/longitude, bongkar/service_min, muatan/load_kg
 */
export function parseCustomersCsv(
  csvText: string,
  defaultServiceMin = 15
): CsvImportResult {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { stops: [], skippedRows: 0 };
  }

  const headerLine = lines[0];
  const delimiter = headerLine.includes(';') && !headerLine.includes(',') ? ';' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9_]/g, '')
  );

  const findCol = (candidates: string[]): number =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const nameIdx = findCol(['nama', 'name', 'pelanggan', 'customer', 'toko']);
  const addrIdx = findCol(['alamat', 'address', 'lokasi']);
  const latIdx = findCol(['lat', 'latitude']);
  const lngIdx = findCol(['lng', 'lon', 'longitude']);
  const svcIdx = findCol(['bongkar', 'service', 'durasi']);
  const loadIdx = findCol(['muatan', 'load', 'berat', 'kg']);

  const hasHeader = latIdx !== -1 && lngIdx !== -1;
  const startRow = hasHeader ? 1 : 0;

  const stops: CustomerStop[] = [];
  let skippedRows = 0;

  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const latRaw = hasHeader ? cols[latIdx] : cols[2];
    const lngRaw = hasHeader ? cols[lngIdx] : cols[3];

    const lat = Number(String(latRaw ?? '').replace(',', '.'));
    const lng = Number(String(lngRaw ?? '').replace(',', '.'));

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      skippedRows++;
      continue;
    }

    const name =
      (hasHeader && nameIdx !== -1 ? cols[nameIdx] : cols[0]) ||
      `Customer ${stops.length + 1}`;
    const address =
      (hasHeader && addrIdx !== -1 ? cols[addrIdx] : cols[1]) ||
      `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

    const svcRaw = hasHeader && svcIdx !== -1 ? Number(cols[svcIdx]) : Number(cols[4]);
    const loadRaw = hasHeader && loadIdx !== -1 ? Number(cols[loadIdx]) : Number(cols[5]);

    stops.push({
      id: `cust-csv-${Date.now()}-${i}`,
      name: name.trim(),
      address: address.trim(),
      lat,
      lng,
      serviceTimeMin: Number.isFinite(svcRaw) && svcRaw >= 0 ? Math.round(svcRaw) : defaultServiceMin,
      loadKg: Number.isFinite(loadRaw) && loadRaw >= 0 ? Math.round(loadRaw) : 250,
      enabled: true,
    });
  }

  return { stops, skippedRows };
}

export function generateTemplateCsv(): string {
  return [
    'nama,alamat,lat,lng,bongkar_menit,muatan_kg',
    '"Toko Maju Bekasi","Jl. Ahmad Yani, Bekasi Barat",-6.2447,106.9936,15,450',
    '"Gudang Ritel Cakung","Jl. Raya Bekasi KM 22, Cakung",-6.1856,106.9428,20,600',
    '"Sentra Niaga Sunter","Jl. Danau Sunter Utara, Jakarta Utara",-6.1436,106.8781,15,500',
  ].join('\n');
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportRouteCsv(result: RouteResult, warehouse: Warehouse): string {
  const header = [
    'Urutan',
    'Dari',
    'Ke',
    'Tipe Tujuan',
    'Jarak (km)',
    'Durasi Jalan (mnt)',
    'Delay/Buffer (mnt)',
    'Jam Berangkat',
    'Estimasi Tiba (ETA)',
    'Bongkar Muat (mnt)',
    'Jam Lanjut',
    'Muatan (kg)',
    'Est. BBM (Rp)',
  ];

  const rows = result.legs.map((leg) => [
    leg.sequence,
    leg.fromName,
    leg.toName,
    leg.toType === 'warehouse' ? 'Kembali ke Warehouse' : 'Customer',
    leg.distanceKm.toFixed(2),
    Math.round(leg.driveDurationMin),
    Math.round(leg.trafficDelayMin),
    leg.departTime,
    leg.arriveDayOffset > 0 ? `${leg.arriveTime} (+${leg.arriveDayOffset}h)` : leg.arriveTime,
    leg.serviceTimeMin,
    leg.toType === 'warehouse' ? 'Selesai' : leg.nextDepartTime,
    leg.loadKg,
    Math.round(leg.fuelCostRp),
  ]);

  const footer = [
    [],
    ['Warehouse', warehouse.name],
    ['Engine Rute', result.providerUsed.toUpperCase()],
    ['Total Jarak (km)', result.summary.totalDistanceKm.toFixed(2)],
    ['Total Durasi (mnt)', Math.round(result.summary.totalDurationMin)],
    ['Jam Pulang', result.summary.returnTime],
    ['Total Biaya Operasional (Rp)', Math.round(result.summary.totalCostRp)],
  ];

  return [header, ...rows, ...footer]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');
}

export function formatWhatsAppSummary(result: RouteResult, warehouse: Warehouse): string {
  const engineLabel =
    result.providerUsed === 'tomtom'
      ? 'TomTom Live Traffic'
      : result.providerUsed === 'here'
        ? 'HERE Truck Routing'
        : 'OSRM';

  const lines: string[] = [
    `*JADWAL DISTRIBUSI ROUTELY*`,
    `Warehouse: *${warehouse.name}*`,
    `Berangkat: *${result.summary.departureTime}* | Pulang: *${result.summary.returnTime}*`,
    `Total Jarak: *${formatKm(result.summary.totalDistanceKm)}* | Durasi: *${formatDuration(result.summary.totalDurationMin)}*`,
    `Estimasi Biaya: *${formatRupiah(result.summary.totalCostRp)}*`,
    `Engine: ${engineLabel}`,
    ``,
    `*Urutan Kunjungan:*`,
  ];

  result.legs.forEach((leg) => {
    const dayTag = leg.arriveDayOffset > 0 ? ` (+${leg.arriveDayOffset}h)` : '';
    if (leg.toType === 'warehouse') {
      lines.push(
        `🏁 Kembali ke *${leg.toName}* — Tiba *${leg.arriveTime}${dayTag}* (${formatKm(leg.distanceKm)}, ${formatDuration(leg.driveDurationMin)})`
      );
    } else {
      lines.push(
        `${leg.sequence}. *${leg.toName}* — Tiba *${leg.arriveTime}${dayTag}* | Bongkar ${leg.serviceTimeMin} mnt → Lanjut ${leg.nextDepartTime} (${formatKm(leg.distanceKm)}, ${leg.loadKg} kg)`
      );
    }
  });

  return lines.join('\n');
}

