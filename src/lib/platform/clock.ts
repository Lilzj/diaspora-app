/**
 * The one date setting Diaspora takes from the phone: the 12- or 24-hour clock
 * (owner, 18 Dec 2026). Everything else about a date is the house style in
 * `lib/domain/date-words.ts`.
 *
 * ── Why the clock and nothing else ───────────────────────────────────────────
 *
 * A member chose it in the phone's settings, and an event's time is where a
 * misread costs them the event. Nobody chose the order of day and month, and
 * with the month in words no order can be misread.
 *
 * ── How it is read ───────────────────────────────────────────────────────────
 *
 * `expo-localization` (installed 18 Dec 2026), through an optional require, the
 * way `maps/providers/device-location.ts` loads `expo-location`: a build without
 * the native module reads the 24-hour clock instead of failing every screen
 * that shows a time. Android lets a member change the setting while the app
 * runs, so it is read again whenever the app comes back to the foreground, which
 * is what the package's own documentation says to do.
 *
 * Unknown means the 24-hour clock: everyone reads "18:00" correctly.
 */
import { AppState } from 'react-native';

interface LocalizationModule {
  getCalendars: () => readonly { uses24hourClock: boolean | null }[];
}

let cached: boolean | null = null;
let listening = false;

/** True when the phone shows "18:00" rather than "6:00 pm". */
export function phoneUses24HourClock(): boolean {
  if (!listening) {
    listening = true;
    AppState.addEventListener('change', (state) => {
      if (state === 'active') cached = null;
    });
  }
  if (cached === null) cached = readClockSetting();
  return cached;
}

function readClockSetting(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const localization = require('expo-localization') as LocalizationModule;
    return localization.getCalendars()[0]?.uses24hourClock ?? true;
  } catch {
    return true;
  }
}
