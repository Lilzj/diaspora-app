// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — the status bar reads on the splash screen
//
// The light splash drew the clock and the status icons white on white, so they
// vanished for the whole splash (Wave 5 finding 63, 17 Dec, release build). CI
// never runs `expo prebuild`, so these tests stand in for the generated theme.
// The why is in `plugins/with-splash-status-bar.js`.
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'fs';
import os from 'os';
import path from 'path';

declare const __dirname: string;

/** The repository root, from `src/config/__tests__`. */
const ROOT = path.join(__dirname, '..', '..', '..');
const PLUGIN = './plugins/with-splash-status-bar';

type StyleItem = { $: { name: string }; _: string };
type Styles = { resources: { style?: { $: { name: string; parent?: string }; item?: StyleItem[] }[] } };

// The plugin is plain CommonJS outside `src`, as the other config plugins are.
/* eslint-disable @typescript-eslint/no-require-imports */
const plugin: {
  setSplashStatusBar(styles: Styles): Styles;
  applySplashStatusBar(resDir: string): Promise<void>;
  boolXml(value: boolean): string;
  LIGHT_STATUS_BAR: Record<'values' | 'values-night', boolean>;
  BOOL: string;
  FILE: string;
} = require(path.join(ROOT, PLUGIN));
const appJson: {
  expo: {
    plugins?: (string | [string, Record<string, unknown>])[];
  };
} = require(path.join(ROOT, 'app.json'));
/* eslint-enable @typescript-eslint/no-require-imports */

/** `values/styles.xml` as `expo prebuild` generates it on SDK 59 (17 Dec 2026). */
const GENERATED_STYLES = `<resources xmlns:tools="http://schemas.android.com/tools">
  <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
    <item name="android:editTextBackground">@drawable/rn_edit_text_material</item>
    <item name="colorPrimary">@color/colorPrimary</item>
    <item name="android:statusBarColor">@android:color/transparent</item>
    <item name="android:navigationBarColor">@android:color/transparent</item>
  </style>
  <style name="Theme.App.SplashScreen" parent="Theme.SplashScreen">
    <item name="windowSplashScreenBackground">@color/splashscreen_background</item>
    <item name="windowSplashScreenAnimatedIcon">@drawable/splashscreen_logo</item>
    <item name="postSplashScreenTheme">@style/AppTheme</item>
    <item name="android:windowSplashScreenBehavior">icon_preferred</item>
  </style>
</resources>`;

const splashTheme = (styles: Styles) => styles.resources.style?.find((s) => s.$.name === 'Theme.App.SplashScreen');
const statusBarItems = (styles: Styles) =>
  (splashTheme(styles)?.item ?? []).filter((item) => item.$.name === 'android:windowLightStatusBar');

/** A splash theme as the plugin receives it, parsed. */
function parsedStyles(): Styles {
  return {
    resources: {
      style: [
        { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [] },
        {
          $: { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' },
          item: [{ $: { name: 'windowSplashScreenBackground' }, _: '@color/splashscreen_background' }],
        },
      ],
    },
  };
}

/** WCAG relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

describe('the status bar on the splash screen', () => {
  it('is set on every prebuild: the plugin is listed in app.json', () => {
    expect(appJson.expo.plugins).toContain(PLUGIN);
  });

  it("gives the launch theme the status bar's boolean once, and keeps what was there", () => {
    const once = plugin.setSplashStatusBar(parsedStyles());
    expect(statusBarItems(once)).toEqual([{ $: { name: 'android:windowLightStatusBar' }, _: `@bool/${plugin.BOOL}` }]);
    expect(splashTheme(once)?.item?.[0]).toEqual({ $: { name: 'windowSplashScreenBackground' }, _: '@color/splashscreen_background' });
    // A second prebuild over the same file adds nothing.
    expect(statusBarItems(plugin.setSplashStatusBar(once))).toHaveLength(1);
  });

  it('fails the prebuild rather than skip, when there is no launch theme to change', () => {
    expect(() => plugin.setSplashStatusBar({ resources: { style: [] } })).toThrow(/Theme\.App\.SplashScreen/);
  });

  it('chooses the icons from the splash background, in each mode', () => {
    // Dark icons on a light background, white icons on a dark one: if a splash
    // colour changes in app.json, the boolean has to follow it.
    const splash = appJson.expo.plugins?.find(
      (entry): entry is [string, Record<string, unknown>] => Array.isArray(entry) && entry[0] === 'expo-splash-screen',
    )?.[1] as { backgroundColor: string; dark: { backgroundColor: string } };
    expect(luminance(splash.backgroundColor) > 0.5).toBe(plugin.LIGHT_STATUS_BAR.values);
    expect(luminance(splash.dark.backgroundColor) > 0.5).toBe(plugin.LIGHT_STATUS_BAR['values-night']);
    expect(plugin.LIGHT_STATUS_BAR).toEqual({ values: true, 'values-night': false });
  });

  it('writes the generated theme and the boolean in both modes', async () => {
    const res = fs.mkdtempSync(path.join(os.tmpdir(), 'splash-status-bar-'));
    try {
      fs.mkdirSync(path.join(res, 'values'));
      fs.writeFileSync(path.join(res, 'values', 'styles.xml'), GENERATED_STYLES);

      await plugin.applySplashStatusBar(res);

      const styles = fs.readFileSync(path.join(res, 'values', 'styles.xml'), 'utf8');
      const theme = styles.slice(styles.indexOf('<style name="Theme.App.SplashScreen"'));
      expect(theme).toContain(`<item name="android:windowLightStatusBar">@bool/${plugin.BOOL}</item>`);
      // The rest of the generated file is kept.
      expect(styles).toContain('<item name="postSplashScreenTheme">@style/AppTheme</item>');
      expect(styles).toContain('<item name="android:statusBarColor">@android:color/transparent</item>');
      expect(fs.readFileSync(path.join(res, 'values', plugin.FILE), 'utf8')).toContain(`<bool name="${plugin.BOOL}">true</bool>`);
      expect(fs.readFileSync(path.join(res, 'values-night', plugin.FILE), 'utf8')).toContain(`<bool name="${plugin.BOOL}">false</bool>`);
    } finally {
      fs.rmSync(res, { recursive: true, force: true });
    }
  });
});
