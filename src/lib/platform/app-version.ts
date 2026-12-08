import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** The part of the build-time config this reads (`Constants.expoConfig` in a build). */
export interface EmbeddedVersionConfig {
  version?: string;
  android?: { versionCode?: number };
  ios?: { buildNumber?: string };
}

/**
 * "Version 1.0.1 (2)": the version and build number this binary was made from.
 *
 * Read from the config embedded at build time, which in a build is app.json's
 * `version` and `android.versionCode` / `ios.buildNumber` — so it cannot drift
 * from the binary the way the About screen's hand-written "1.0.0 (Build 42)"
 * did (visual audit VI-071).
 */
export function appVersionLabel(
  config: EmbeddedVersionConfig | null | undefined = Constants.expoConfig,
  os: string = Platform.OS,
): string {
  const version = config?.version;
  if (!version) return 'Version not known';

  const build = os === 'ios' ? config?.ios?.buildNumber : config?.android?.versionCode;
  return build === undefined || build === null || `${build}` === '' ? `Version ${version}` : `Version ${version} (${build})`;
}
