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
 * Generated from `tokens.ts` exactly as `global.css` is, so the two cannot
 * differ; `__tests__/scheme-vars.test.ts` still reads the stylesheet to prove it.
 */
import { cssVariables } from './theme-export';

export type SchemeName = 'light' | 'dark';

export const SCHEME_VARS: Record<SchemeName, Record<string, string>> = {
  light: cssVariables('light'),
  dark: cssVariables('dark'),
};
