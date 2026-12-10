import { DEMO_CUSTOMERS, DEMO_WAREHOUSE } from '../data/jabodetabekDemo';
import { DEFAULT_SETTINGS } from '../data/presets';
import type {
  AppSettings,
  CustomerStop,
  QuotaState,
  SavedScenario,
  Warehouse,
} from '../types/logistics';
import { getCurrentMonthIso, getTodayIsoDate } from './format';

const KEYS = {
  WAREHOUSE: 'routely.warehouse.v1',
  CUSTOMERS: 'routely.customers.v1',
  SETTINGS: 'routely.settings.v1',
  QUOTA: 'routely.quota.v1',
  SCENARIOS: 'routely.scenarios.v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota exceptions
  }
}

export function loadWarehouse(): Warehouse {
  return readJson<Warehouse>(KEYS.WAREHOUSE, DEMO_WAREHOUSE);
}

export function saveWarehouse(wh: Warehouse): void {
  writeJson(KEYS.WAREHOUSE, wh);
}

export function loadCustomers(): CustomerStop[] {
  return readJson<CustomerStop[]>(KEYS.CUSTOMERS, DEMO_CUSTOMERS);
}

export function saveCustomers(stops: CustomerStop[]): void {
  writeJson(KEYS.CUSTOMERS, stops);
}

export function loadSettings(): AppSettings {
  const saved = readJson<Partial<AppSettings>>(KEYS.SETTINGS, {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

export function saveSettings(settings: AppSettings): void {
  writeJson(KEYS.SETTINGS, settings);
}

export function normalizeQuota(quota: QuotaState): QuotaState {
  const today = getTodayIsoDate();
  const month = getCurrentMonthIso();
  return {
    tomtomDate: today,
    tomtomCount: quota.tomtomDate === today ? quota.tomtomCount : 0,
    hereMonth: month,
    hereCount: quota.hereMonth === month ? quota.hereCount : 0,
  };
}

export function loadQuota(): QuotaState {
  const initial: QuotaState = {
    tomtomDate: getTodayIsoDate(),
    tomtomCount: 0,
    hereMonth: getCurrentMonthIso(),
    hereCount: 0,
  };
  return normalizeQuota(readJson<QuotaState>(KEYS.QUOTA, initial));
}

export function saveQuota(quota: QuotaState): void {
  writeJson(KEYS.QUOTA, normalizeQuota(quota));
}

export function loadScenarios(): SavedScenario[] {
  return readJson<SavedScenario[]>(KEYS.SCENARIOS, []);
}

export function saveScenarios(scenarios: SavedScenario[]): void {
  writeJson(KEYS.SCENARIOS, scenarios);
}

