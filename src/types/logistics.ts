export interface LatLng {
  lat: number;
  lng: number;
}

export interface Warehouse {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  departureTime: string; // HH:mm
}

export interface CustomerStop {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  serviceTimeMin: number;
  loadKg: number;
  enabled: boolean;
  notes?: string;
}

export type RoutingMode = 'auto' | 'osrm' | 'tomtom' | 'here';
export type ProviderName = 'osrm' | 'tomtom' | 'here';
export type VehiclePresetId = 'van' | 'box' | 'cde' | 'cdd' | 'wingbox';
export type MapStyleId = 'voyager' | 'osm' | 'satellite';

export interface VehiclePreset {
  id: VehiclePresetId;
  name: string;
  shortName: string;
  description: string;
  capacityKg: number;
  fuelKmPerLiter: number;
  avgSpeedKmh: number;
  isTruck: boolean;
  // Dimensions in cm and weight in kg for HERE Truck Routing
  weightKg: number;
  heightCm: number;
  widthCm: number;
  lengthCm: number;
}

export interface AppSettings {
  routingMode: RoutingMode;
  optimizeOrder: boolean;
  returnToWarehouse: boolean;
  vehiclePreset: VehiclePresetId;
  fuelPricePerLiter: number;
  fuelKmPerLiter: number;
  fixedCostPerTrip: number;
  tollAndParkingRp: number;
  osrmTrafficBufferPct: number;
  defaultServiceTimeMin: number;
  mapStyle: MapStyleId;
  tomtomApiKey: string;
  hereApiKey: string;
  proxyBaseUrl: string;
  autoCheckUpdate: boolean;
}

export interface QuotaState {
  tomtomDate: string; // YYYY-MM-DD
  tomtomCount: number;
  hereMonth: string; // YYYY-MM
  hereCount: number;
}

export interface RawRouteLeg {
  distanceMeters: number;
  durationSec: number;
  trafficDelaySec: number;
  geometry: [number, number][]; // [lat, lng][]
}

export interface RouteLeg {
  sequence: number;
  fromName: string;
  toName: string;
  toType: 'customer' | 'warehouse';
  stopId?: string;
  lat: number;
  lng: number;
  distanceKm: number;
  driveDurationMin: number;
  trafficDelayMin: number;
  departTime: string; // HH:mm
  arriveTime: string; // HH:mm
  arriveDayOffset: number;
  serviceTimeMin: number;
  nextDepartTime: string; // HH:mm
  nextDepartDayOffset: number;
  loadKg: number;
  fuelCostRp: number;
  geometry: [number, number][];
}

export interface RouteSummary {
  totalDistanceKm: number;
  totalDriveMin: number;
  totalTrafficDelayMin: number;
  totalServiceMin: number;
  totalDurationMin: number;
  departureTime: string;
  returnTime: string;
  returnDayOffset: number;
  totalLoadKg: number;
  capacityPct: number;
  fuelLiters: number;
  fuelCostRp: number;
  tollAndParkingRp: number;
  fixedCostRp: number;
  totalCostRp: number;
}

export interface RouteResult {
  id: string;
  computedAt: string;
  providerUsed: ProviderName;
  liveTrafficUsed: boolean;
  truckModeUsed: boolean;
  optimized: boolean;
  returnToWarehouse: boolean;
  fallbackReason?: string;
  orderedStops: CustomerStop[];
  legs: RouteLeg[];
  fullGeometry: [number, number][];
  summary: RouteSummary;
}

export interface SavedScenario {
  id: string;
  name: string;
  savedAt: string;
  warehouse: Warehouse;
  customers: CustomerStop[];
}

export interface GeocodingResult {
  placeId: string;
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
}

export interface UpdateManifest {
  version: string;
  otaUrl?: string;
  otaChecksum?: string;
  apkUrl?: string;
  minNativeVersion: string;
  notes?: string;
  publishedAt?: string;
}

export type UpdateStatusKind =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'no-releases'
  | 'downloading'
  | 'ota-ready'
  | 'apk-available'
  | 'error';

export interface UpdateState {
  status: UpdateStatusKind;
  activeVersion: string;
  activeSource: 'ota' | 'builtin' | 'web';
  manifest?: UpdateManifest;
  progressPct?: number;
  downloadedBundle?: { id: string; version: string };
  message?: string;
}

