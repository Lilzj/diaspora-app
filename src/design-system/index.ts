/**
 * Diaspora Platform — Design System Index
 *
 * Single import point for all design system exports.
 *
 * Usage:
 *   import { useTheme, ThemeProvider, lightTokens } from '@/design-system';
 */

export { useThemeTokens, useSchemeColours } from './ThemeContext';
export { lightTokens, darkTokens, typography, spacing, radius, shadow, iconSize, opacity, zIndex, motion, fontFamily, fontWeight } from './tokens';
// Fixed colours, the same in either scheme, for the places a class cannot reach
// (an icon's `color`, an SVG fill). Scheme colours come from `useTheme()`.
export { palettes, statusColours, fixedColours, schemeColours } from './tokens';
export type { Tokens, ColorScheme } from './tokens';

export { ThemeProvider, useTheme, applyThemePreference, THEME_PREFERENCE_KEY } from './ThemeContext';
export type { ThemePreference } from './ThemeContext';
