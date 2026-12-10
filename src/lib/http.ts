import { Capacitor, CapacitorHttp } from '@capacitor/core';

export class HttpError extends Error {
  status: number;
  bodyText: string;

  constructor(status: number, message: string, bodyText = '') {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.bodyText = bodyText;
  }
}

export interface FetchJsonOptions {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
}

/**
 * Unified JSON HTTP helper. Uses CapacitorHttp on native Android to bypass WebView CORS
 * restrictions and attach compliant headers, and standard fetch on web browsers.
 */
export async function fetchJson<T>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const { method = 'GET', headers = {}, body, timeoutMs = 15000 } = options;

  if (Capacitor.isNativePlatform()) {
    const response = await CapacitorHttp.request({
      url,
      method,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'RoutelyApp/1.0',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      data: body,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });

    if (response.status < 200 || response.status >= 300) {
      const bodyStr =
        typeof response.data === 'string' ? response.data : JSON.stringify(response.data ?? '');
      throw new HttpError(response.status, `HTTP ${response.status}`, bodyStr);
    }

    if (typeof response.data === 'string') {
      return JSON.parse(response.data) as T;
    }
    return response.data as T;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'RoutelyApp/1.0',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new HttpError(res.status, `HTTP ${res.status}`, text);
    }

    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

