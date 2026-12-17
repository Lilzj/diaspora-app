/**
 * Tailwind, as NativeWind reads it.
 *
 * Every value comes from src/design-system/tokens.ts through
 * `theme.generated.json`, which `npm run tokens:sync` writes and
 * `theme-sync.test.ts` holds to tokens.ts. Change a token there, not here.
 *
 * Colours that follow the scheme are CSS variables (see global.css); the fixed
 * palettes are plain values. Spacing, radius and the named text sizes are the
 * token scale in px, so nothing falls back to NativeWind's 14 px rem, which put
 * `h-9` below `h-8` and `text-xs` at 10.5 px (visual audit VI-017, VI-018).
 */
const { platformSelect } = require('nativewind/theme');
const generated = require('./src/design-system/theme.generated.json');

/** @type {import('tailwindcss').Config} */
module.exports = {
  // NativeWind v4 follows the device appearance on its own (Appearance API on
  // native, prefers-color-scheme on web) and exposes `colorScheme.set()` for a
  // manual override. The Tailwind-for-web 'class' strategy does not apply here,
  // and setting it stopped `dark:` resolving at all.
  darkMode: 'media',
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: generated.colors,
      fontSize: generated.fontSize,
      spacing: generated.spacing,
      borderRadius: generated.borderRadius,
      boxShadow: generated.boxShadow,
      elevation: generated.elevation,
      // The platform's own fonts (owner decision OD-6): nothing to load, and no
      // `font-primary`. Monospace differs by platform.
      fontFamily: { mono: platformSelect(generated.fontFamily.mono) },
    },
  },
  plugins: [],
};
