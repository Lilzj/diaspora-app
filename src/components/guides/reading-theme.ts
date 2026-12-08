// The guide reader's reading themes, lifted out of `app/guide/[id].tsx` to keep that screen within its length budget.

import { vars } from 'nativewind';
import { SCHEME_VARS } from '@/design-system/scheme-vars';

export type ReadingTheme = 'sepia' | 'light' | 'dark';

export interface ReadingThemeStyle {
  /** NativeWind variables scoping the theme's scheme to the reader; undefined outside reading mode. */
  vars: ReturnType<typeof vars> | undefined;
  /** Classes for the page, the body text and the title. */
  page: string;
  text: string;
  title: string;
  /**
   * The status bar's icons: dark on the sepia and light pages, light on the dark
   * one. Left to follow the app, they were white on a light page in a dark app.
   */
  statusBar: 'light' | 'dark' | 'auto';
}

/**
 * The reading themes are *explicit* choices and override the app's colour
 * scheme — that is what picking one means.
 *
 * Light has to be spelled out for the same reason sepia and dark are. It used
 * to fall through to `bg-surface-card`, which follows the scheme: a member
 * reading in a dark app who chose "Light" got a dark page, having asked for the
 * opposite. Outside reading mode the tokens are still correct, because there
 * the page is simply part of the app.
 *
 * The page colour alone was not enough, and sepia was not even that: its page
 * was `bg-surface-muted`, which follows the app's scheme, so in a dark app sepia
 * put its fixed dark-brown text on a near-black page — unreadable — and "Light"
 * left everything below the page (cards, chips, borders, the header's buttons)
 * dark (visual audit VI-085, 8 Dec 2026). So in reading mode the reader scopes
 * the chosen scheme to itself: `vars`, on a View around the whole screen, hands
 * every themed class inside it — the page included — the light or dark values,
 * whatever the app is set to. Sepia is the light scheme's muted page (the colour
 * it always had in a light app) with its brown text.
 */
export function readingThemeStyle(isReadingMode: boolean, theme: ReadingTheme): ReadingThemeStyle {
  if (!isReadingMode) {
    return { vars: undefined, page: 'bg-surface-card', text: 'text-content-strong', title: 'text-content-primary', statusBar: 'auto' };
  }

  const scheme = vars(SCHEME_VARS[theme === 'dark' ? 'dark' : 'light']);
  if (theme === 'dark') {
    return { vars: scheme, page: 'bg-[#121212]', text: 'text-neutral-200', title: 'text-white', statusBar: 'light' };
  }
  if (theme === 'sepia') {
    return { vars: scheme, page: 'bg-surface-muted', text: 'text-[#433422]', title: 'text-[#2C1F11]', statusBar: 'dark' };
  }
  return { vars: scheme, page: 'bg-white', text: 'text-[#3A3D4A]', title: 'text-[#0F1117]', statusBar: 'dark' };
}
