/**
 * The colour-scheme variables of `global.css`, as values.
 *
 * Every themed class (`bg-surface-card`, `text-content-primary`, `border-subtle`
 * …) resolves through a CSS variable, and `global.css` swaps those variables
 * between the two schemes. Passing one of these sets to NativeWind's `vars()`
 * on a View scopes that scheme to the View and everything inside it,
 * whatever the app's own scheme is.
 *
 * The guide reader needs that: its reading themes are explicit choices that
 * override the app's scheme, and with only the page and title switched the rest
 * of the reader still followed the app — sepia went dark-brown on near-black,
 * and "light" in a dark app was half dark (visual audit VI-085).
 *
 * These are copies of `global.css`. `__tests__/scheme-vars.test.ts` reads the
 * stylesheet and fails if the two ever differ.
 */
export type SchemeName = 'light' | 'dark';

export const SCHEME_VARS: Record<SchemeName, Record<string, string>> = {
  light: {
    '--color-surface-background': '248 249 252',
    '--color-surface-card': '255 255 255',
    '--color-surface-muted': '243 244 248',
    '--color-surface-elevated': '255 255 255',
    '--color-surface-inverse': '15 17 23',
    '--color-content-primary': '15 17 23',
    '--color-content-strong': '39 42 53',
    '--color-content-secondary': '58 61 74',
    '--color-content-tertiary': '75 82 104',
    '--color-content-muted': '107 114 128',
    '--color-content-faint': '155 163 184',
    '--color-content-inverse': '255 255 255',
    '--color-faint': '243 244 248',
    '--color-subtle': '229 231 239',
    '--color-line': '200 204 216',
    '--color-success': '21 128 61',
    '--color-warning': '180 83 9',
    '--color-error': '185 28 28',
    '--color-info': '29 78 216',
  },
  dark: {
    '--color-surface-background': '15 17 23',
    '--color-surface-card': '26 29 38',
    '--color-surface-muted': '26 29 38',
    '--color-surface-elevated': '34 38 58',
    '--color-surface-inverse': '245 246 250',
    '--color-content-primary': '245 246 250',
    '--color-content-strong': '208 211 223',
    '--color-content-secondary': '208 211 223',
    '--color-content-tertiary': '176 181 204',
    '--color-content-muted': '138 143 168',
    '--color-content-faint': '138 143 168',
    '--color-content-inverse': '15 17 23',
    '--color-faint': '34 38 58',
    '--color-subtle': '42 46 64',
    '--color-line': '42 46 64',
    '--color-success': '74 222 128',
    '--color-warning': '252 211 77',
    '--color-error': '248 113 113',
    '--color-info': '96 165 250',
  },
};
