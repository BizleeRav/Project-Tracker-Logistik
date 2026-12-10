import { describe, expect, it } from 'vitest';
import { compareSemver, evaluateUpdate } from '../services/updater';
import type { UpdateManifest } from '../types/logistics';

describe('updater semver & evaluation', () => {
  it('compares semantic versions accurately', () => {
    expect(compareSemver('1.0.1', '1.0.0')).toBe(1);
    expect(compareSemver('v1.2.0', '1.1.9')).toBe(1);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.0.2')).toBe(-1);
  });

  it('returns up-to-date when remote version matches or is older', () => {
    const manifest: UpdateManifest = {
      version: '1.0.0',
      otaUrl: 'https://example.com/ota.zip',
      otaChecksum: 'a'.repeat(64),
      apkUrl: 'https://example.com/app.apk',
      minNativeVersion: '1.0.0',
    };
    expect(evaluateUpdate('1.0.0', '1.0.0', manifest).kind).toBe('up-to-date');
  });

  it('returns ota when remote version is newer, otaChecksum exists, and native version satisfies minNativeVersion', () => {
    const manifest: UpdateManifest = {
      version: '1.0.3',
      otaUrl: 'https://example.com/ota.zip',
      otaChecksum: 'b'.repeat(64),
      apkUrl: 'https://example.com/app.apk',
      minNativeVersion: '1.0.2',
    };
    expect(evaluateUpdate('1.0.2', '1.0.2', manifest).kind).toBe('ota');
  });

  it('returns apk when minNativeVersion exceeds installed native version, otaUrl missing, or otaChecksum missing', () => {
    const nativeBump: UpdateManifest = {
      version: '1.1.0',
      otaUrl: 'https://example.com/ota.zip',
      otaChecksum: 'c'.repeat(64),
      apkUrl: 'https://example.com/app.apk',
      minNativeVersion: '1.1.0',
    };
    expect(evaluateUpdate('1.0.5', '1.0.0', nativeBump).kind).toBe('apk');

    const noOta: UpdateManifest = {
      version: '1.0.2',
      apkUrl: 'https://example.com/app.apk',
      minNativeVersion: '1.0.0',
    };
    expect(evaluateUpdate('1.0.0', '1.0.0', noOta).kind).toBe('apk');

    const noChecksum: UpdateManifest = {
      version: '1.0.2',
      otaUrl: 'https://example.com/ota.zip',
      apkUrl: 'https://example.com/app.apk',
      minNativeVersion: '1.0.0',
    };
    expect(evaluateUpdate('1.0.0', '1.0.0', noChecksum).kind).toBe('apk');
  });
});
