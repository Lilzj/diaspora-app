/**
 * The guide reader's pages read in every app scheme (visual audit VI-085, re-checked in Wave 4d).
 *
 * Sepia once put its dark-brown words on the dark app's near-black page, and
 * "Light" left the reader half dark. The reader now scopes the scheme a theme
 * chose to itself (`reading-theme.ts`), so a theme's page and words are the
 * same whatever the app is set to. This resolves each theme's classes to the
 * colours they draw and holds them at 4.5:1 or more, the title and the body.
 */
import { schemeColours } from '@/design-system';
import { contrast } from '@/lib/__tests__/support/contrast';
import { readingThemeStyle, type ReadingTheme } from '@/components/guides/reading-theme';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const path = require('path') as { join: (...parts: string[]) => string };
const TAILWIND = require(path.join(process.cwd(), 'tailwind.config.js')) as {
  theme: { extend: { colors: Record<string, Record<string, string> | string> } };
};

type Scheme = 'light' | 'dark';

/** The colour a `bg-…` or `text-…` class draws, in a scheme: arbitrary, white, a scheme token, a palette step. */
function colourOf(className: string, scheme: Scheme): string {
  const name = className.replace(/^(?:bg|text)-/, '');
  const arbitrary = /^\[(#[0-9A-Fa-f]{6})\]$/.exec(name);
  if (arbitrary) return arbitrary[1];
  if (name === 'white') return '#FFFFFF';
  const token = (schemeColours[scheme] as Record<string, string>)[name];
  if (token) return token;
  const step = /^([a-z]+)-(\d+)$/.exec(name);
  const palette = step ? TAILWIND.theme.extend.colors[step[1]] : undefined;
  if (step && palette && typeof palette === 'object' && palette[step[2]]) return palette[step[2]];
  throw new Error(`No colour for ${className}`);
}

describe('the reading themes', () => {
  it.each(['sepia', 'light', 'dark'] as ReadingTheme[])('%s reads at 4.5:1 or more, in any app scheme', (theme) => {
    const style = readingThemeStyle(true, theme);
    // The theme's own scheme, scoped to the reader: the app's does not reach it.
    expect(style.vars).toBeDefined();
    const scheme: Scheme = theme === 'dark' ? 'dark' : 'light';
    const page = colourOf(style.page, scheme);
    expect(contrast(colourOf(style.text, scheme), page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colourOf(style.title, scheme), page)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['light', 'dark'] as Scheme[])('outside reading mode, the page follows the %s scheme and reads', (scheme) => {
    const style = readingThemeStyle(false, 'sepia');
    expect(style.vars).toBeUndefined();
    const page = colourOf(style.page, scheme);
    expect(contrast(colourOf(style.text, scheme), page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colourOf(style.title, scheme), page)).toBeGreaterThanOrEqual(4.5);
  });
});
