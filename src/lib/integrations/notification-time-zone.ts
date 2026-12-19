// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — the phone's time zone, for the times inside notifications
//
// ── The defect (19 Dec 2026) ─────────────────────────────────────────────────
//
// The server writes the times inside a notification itself: "Your viewing is
// confirmed for Sat 20 Dec · 14:00, your local time". It writes them in the
// member's notification zone, `communication.timeZoneId`, and nothing ever set
// that zone. Sign-up sends none and no screen offers one, so every member read
// UTC. All six members in production live in Mauritius, four hours ahead, so a
// 14:00 viewing was announced for 10:00. Quiet hours and digests count in the
// same zone, so "22:00 to 07:00" held pushes from 02:00 to 11:00 on the phone.
//
// ── The fix ──────────────────────────────────────────────────────────────────
//
// The phone knows the zone its clock shows, and that is the clock a member
// reads a notification against. So the app sends it, on every signed-in start
// and every return to the foreground (a member who flies to Lagos has a new
// clock), the way push registration does. `PUT /notifications/preferences` is
// partial: `{ timeZoneId }` touches nothing else, and the settings screen never
// sends a zone, so a switch saved there cannot put UTC back.
//
// It calls nothing when the zone is the one already confirmed for this member,
// and it reads before it writes, because every write records a change on the
// server and one per start would be noise.
// ─────────────────────────────────────────────────────────────────────────────

import { isAxiosError } from 'axios';
import { fetchNotificationPreferences, updateNotificationPreferences } from '@/lib/api/notifications-api';
import { isKnownTimeZone } from '@/lib/platform/event-timezone';

/** What one sync did. */
export type TimeZoneSyncOutcome =
  /** The server already had the phone's zone. */
  | 'unchanged'
  /** The server took the phone's zone. */
  | 'sent'
  /** The phone named no zone the server could use. Nothing was sent. */
  | 'no-zone'
  /** The server refused the zone. Not offered again until the zone or the member changes. */
  | 'refused'
  /** No answer, or a failure that is not a refusal. Tried again on the next return. */
  | 'retry';

interface LocalizationModule {
  getCalendars: () => readonly { timeZone: string | null }[];
}

/** Answers that mean "not this zone", as opposed to "not now". */
const REFUSALS = new Set([400, 403, 404, 422]);

/**
 * An IANA name ("Indian/Mauritius", "America/Argentina/Salta", "Etc/GMT-4") or
 * UTC; never a bare offset. The shape only: `isKnownTimeZone` decides the rest.
 */
const IANA_NAME = /^(?:UTC|[A-Za-z]+\/[A-Za-z0-9_+/-]+)$/;

let confirmed: { userId: string; zone: string } | null = null;
let refused: { userId: string; zone: string } | null = null;
let inFlight: { userId: string; done: Promise<TimeZoneSyncOutcome> } | null = null;

/**
 * The zone the phone's clock is set to, or null when it names none the server
 * keeps.
 *
 * `expo-localization` first, through the optional require `platform/clock.ts`
 * uses, so a build without the native module falls back instead of failing.
 * Then Hermes's `Intl`. A bare offset ("GMT+1", which Android allows for a
 * custom zone) is not sent: it has no daylight saving, and the server keeps
 * IANA names. Read fresh on every call; the package's documentation says to
 * read it again on each return to the foreground. On iOS it holds for as long
 * as the app runs, so a change there arrives with the next start.
 */
export function phoneTimeZone(): string | null {
  for (const read of [fromLocalization, fromIntl]) {
    const zone = read()?.trim();
    if (zone && IANA_NAME.test(zone) && isKnownTimeZone(zone)) return zone;
  }
  return null;
}

/**
 * Puts the phone's zone on the member's notification preferences, if it is not
 * there already. Never throws: a failure is an outcome, and the next return to
 * the foreground tries again.
 *
 * One sync per member at a time. A second call for the same member shares the
 * first; a call for another member (a sign-in on a shared phone) waits for it.
 */
export function syncNotificationTimeZone(userId: string): Promise<TimeZoneSyncOutcome> {
  if (inFlight?.userId === userId) return inFlight.done;

  const previous = inFlight?.done ?? Promise.resolve();
  const done = previous.then(
    () => sync(userId),
    () => sync(userId)
  );
  const entry = { userId, done };
  inFlight = entry;
  void done.finally(() => {
    if (inFlight === entry) inFlight = null;
  });
  return done;
}

async function sync(userId: string): Promise<TimeZoneSyncOutcome> {
  const zone = phoneTimeZone();
  if (!zone) return 'no-zone';
  if (confirmed?.userId === userId && confirmed.zone === zone) return 'unchanged';
  if (refused?.userId === userId && refused.zone === zone) return 'refused';

  let current: string | undefined;
  try {
    current = (await fetchNotificationPreferences()).communication?.timeZoneId;
  } catch {
    return 'retry';
  }

  if (current === zone) {
    confirmed = { userId, zone };
    return 'unchanged';
  }

  try {
    await updateNotificationPreferences({ timeZoneId: zone });
    confirmed = { userId, zone };
    return 'sent';
  } catch (cause) {
    const status = isAxiosError(cause) ? cause.response?.status : undefined;
    if (status !== undefined && REFUSALS.has(status)) {
      refused = { userId, zone };
      return 'refused';
    }
    // Unanswered is not no: the zone may have landed. The next return reads
    // before it writes, so it finds out rather than assuming.
    return 'retry';
  }
}

function fromLocalization(): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const localization = require('expo-localization') as LocalizationModule;
    return localization.getCalendars()[0]?.timeZone ?? null;
  } catch {
    return null;
  }
}

function fromIntl(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** For tests: forgets what was confirmed and refused. */
export function __resetNotificationTimeZoneSync(): void {
  confirmed = null;
  refused = null;
  inFlight = null;
}
