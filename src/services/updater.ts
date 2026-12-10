import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater, type BundleInfo } from '@capgo/capacitor-updater';
import { fetchJson, HttpError } from '../lib/http';
import type { UpdateManifest } from '../types/logistics';
import {
  APP_VERSION,
  GITHUB_LATEST_RELEASE_API,
  NATIVE_APP_VERSION,
  UPDATE_MANIFEST_URL,
} from '../version';

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
}

interface GitHubReleaseResponse {
  tag_name: string;
  body?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string): [number, number, number] => {
    const clean = v.trim().replace(/^v/i, '').split('-')[0];
    const parts = clean.split('.').map((n) => Number.parseInt(n, 10) || 0);
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
  };

  const [aMaj, aMin, aPat] = parse(a);
  const [bMaj, bMin, bPat] = parse(b);

  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPat !== bPat) return aPat > bPat ? 1 : -1;
  return 0;
}

export async function initUpdater(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
    const current = await CapacitorUpdater.current();
    const activeId = current?.bundle?.id;
    const listed = await CapacitorUpdater.list();
    for (const bundle of listed?.bundles ?? []) {
      if (bundle.id !== 'builtin' && bundle.id !== activeId) {
        await CapacitorUpdater.delete({ id: bundle.id }).catch(() => undefined);
      }
    }
  } catch {
    // Non-fatal: avoids blocking startup
  }
}

export async function getActiveVersionInfo(): Promise<{
  version: string;
  nativeVersion: string;
  source: 'ota' | 'builtin' | 'web';
}> {
  if (!Capacitor.isNativePlatform()) {
    return {
      version: APP_VERSION,
      nativeVersion: NATIVE_APP_VERSION,
      source: 'web',
    };
  }

  try {
    const current = await CapacitorUpdater.current();
    const bundleVersion = current?.bundle?.version;
    const isBuiltin = !bundleVersion || bundleVersion === 'builtin' || current?.bundle?.id === 'builtin';
    return {
      version: isBuiltin ? APP_VERSION : bundleVersion,
      nativeVersion: current?.native || NATIVE_APP_VERSION,
      source: isBuiltin ? 'builtin' : 'ota',
    };
  } catch {
    return {
      version: APP_VERSION,
      nativeVersion: NATIVE_APP_VERSION,
      source: 'builtin',
    };
  }
}

export async function fetchUpdateManifest(): Promise<UpdateManifest | null> {
  try {
    const manifest = await fetchJson<UpdateManifest>(
      `${UPDATE_MANIFEST_URL}?t=${Date.now()}`,
      {
        headers: { 'User-Agent': 'RoutelyApp/1.0' },
        timeoutMs: 10000,
      }
    );
    if (manifest && manifest.version) {
      return manifest;
    }
  } catch (err) {
    // If update.json doesn't exist yet (404) or redirect fails, fall back to GitHub Releases API
    if (err instanceof HttpError && err.status !== 404) {
      // Continue to fallback check below
    }
  }

  try {
    const rel = await fetchJson<GitHubReleaseResponse>(GITHUB_LATEST_RELEASE_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'RoutelyApp/1.0',
      },
      timeoutMs: 10000,
    });
    const version = rel.tag_name.replace(/^v/i, '');
    const assets = rel.assets ?? [];
    const otaAsset = assets.find((a) => a.name.endsWith('.zip'));
    const apkAsset = assets.find((a) => a.name.endsWith('.apk'));

    return {
      version,
      otaUrl: otaAsset?.browser_download_url,
      apkUrl: apkAsset?.browser_download_url,
      minNativeVersion: NATIVE_APP_VERSION,
      notes: rel.body || undefined,
      publishedAt: rel.published_at,
    };
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) {
      // Repository has no published releases yet
      return null;
    }
    throw err;
  }
}

export function evaluateUpdate(
  currentVersion: string,
  nativeVersion: string,
  manifest: UpdateManifest
): {
  kind: 'up-to-date' | 'ota' | 'apk';
  manifest: UpdateManifest;
} {
  if (compareSemver(manifest.version, currentVersion) <= 0) {
    return { kind: 'up-to-date', manifest };
  }

  if (
    manifest.minNativeVersion &&
    compareSemver(nativeVersion, manifest.minNativeVersion) < 0
  ) {
    return { kind: 'apk', manifest };
  }

  if (!manifest.otaUrl || !manifest.otaChecksum) {
    return { kind: 'apk', manifest };
  }

  return { kind: 'ota', manifest };
}

export async function checkForUpdate(): Promise<{
  kind: 'no-releases' | 'up-to-date' | 'ota' | 'apk';
  activeVersion: string;
  activeSource: 'ota' | 'builtin' | 'web';
  manifest?: UpdateManifest;
}> {
  const active = await getActiveVersionInfo();
  const manifest = await fetchUpdateManifest();
  if (!manifest) {
    return {
      kind: 'no-releases',
      activeVersion: active.version,
      activeSource: active.source,
    };
  }

  const evaluation = evaluateUpdate(active.version, active.nativeVersion, manifest);
  return {
    kind: evaluation.kind,
    activeVersion: active.version,
    activeSource: active.source,
    manifest: evaluation.manifest,
  };
}

export async function downloadOtaUpdate(
  manifest: UpdateManifest,
  onProgress?: (percent: number) => void
): Promise<BundleInfo> {
  if (!manifest.otaUrl || !manifest.otaChecksum) {
    throw new Error('URL atau checksum paket update OTA tidak tersedia.');
  }
  if (!Capacitor.isNativePlatform()) {
    throw new Error('OTA bundle hanya berlaku di aplikasi Android (.apk).');
  }

  const listener = await CapacitorUpdater.addListener('download', (ev) => {
    onProgress?.(Math.round(ev.percent));
  });

  try {
    const bundle = await CapacitorUpdater.download({
      url: manifest.otaUrl,
      version: manifest.version,
      checksum: manifest.otaChecksum,
    });
    return bundle;
  } finally {
    await listener.remove();
  }
}

export async function applyOtaUpdate(bundle: { id: string }): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await CapacitorUpdater.set({ id: bundle.id });
}

export function openApkDownload(apkUrl: string): void {
  const win = window.open(apkUrl, '_system');
  if (!win) {
    window.location.href = apkUrl;
  }
}

