// ─────────────────────────────────────────────────────────────────────────────
// What the About screen says this build is
//
// It used to say "Version 1.0.0 (Build 42)" whatever was installed; the build
// in the visual audit (8 Dec 2026) was 1.0.1, version code 2 (VI-071). The
// label is now read from the config embedded at build time.
// ─────────────────────────────────────────────────────────────────────────────

import { appVersionLabel } from '@/lib/platform/app-version';

describe('appVersionLabel', () => {
  it('gives the version and the Android version code', () => {
    expect(appVersionLabel({ version: '1.0.1', android: { versionCode: 2 } }, 'android')).toBe('Version 1.0.1 (2)');
  });

  it('gives the iOS build number on iOS', () => {
    expect(appVersionLabel({ version: '1.0.1', ios: { buildNumber: '7' }, android: { versionCode: 2 } }, 'ios')).toBe(
      'Version 1.0.1 (7)',
    );
  });

  it('leaves the build out when the config has none', () => {
    expect(appVersionLabel({ version: '1.0.1' }, 'android')).toBe('Version 1.0.1');
  });

  it('says so when there is no config rather than inventing a number', () => {
    expect(appVersionLabel(null, 'android')).toBe('Version not known');
  });
});
