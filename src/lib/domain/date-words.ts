/**
 * Dates in words: one house style for every screen (owner, 18 Dec 2026).
 *
 *   16 Dec                        a date this year
 *   16 Dec 2025                   a date in another year
 *   Wed 23 Dec · 18:00            something a member plans around
 *   18:00, or 6:00 pm             whichever clock the phone is set to
 *   23–25 Dec                     a range
 *   Just now · 3 hours ago        recent activity, and the date after a week
 *   Wednesday 23 December 2026    what a screen reader says
 *
 * Day first, a short month, and the year only when it is not this one. Never a
 * numeric date and never an ISO one on screen: "03/04/2026" is 3 April to most
 * of the world and March 4 to an American, and members read across exactly
 * that border.
 *
 * ── Why the words are built here, not by `Intl` ─────────────────────────────
 *
 * The app is in English only, so the phone's language would put "23 déc." in an
 * English screen. A fixed 'en-GB' is not fixed text either: newer locale data
 * spells September "Sept", older Android versions "Sep", and the phone decides
 * which. The names below are the only ones drawn, on every phone and in Jest.
 * `Intl` does one job here: reading an instant's day and time in a named zone.
 *
 * ── What a value means ──────────────────────────────────────────────────────
 *
 * A calendar date ("2026-12-23") is a day, and no time zone moves it. Pass it as
 * it came: made into a `Date` first it is midnight UTC, and the day before for
 * everybody west of Greenwich. Two pages wrote that day until 24 Dec 2026.
 *
 * Anything else (an ISO instant, epoch milliseconds, a Date) is read on the
 * phone's clock, or in `timeZone` when given: an event's own zone, or 'UTC' for a
 * day the server sends as midnight UTC. A clock time ("18:00") is a time of day.
 *
 * Nothing readable gives ''. "Today" comes from `Date.now()`, so a test that
 * fixes `Date.now` fixes the year rule and the relative words with it.
 */
import { countNoun } from '@/lib/domain/value-words';
import { phoneUses24HourClock } from '@/lib/platform/clock';

export type DateInput = string | number | Date | null | undefined;

export interface DateWordsOptions {
  /** "Wed 23 Dec": for an event, a viewing or a deadline. */
  weekday?: boolean;
  /** Read an instant in this zone rather than on the phone's clock. */
  timeZone?: string;
  /** Today, for the year rule. Screens leave it; `Date.now()` is the default. */
  now?: Date;
  /** `false` leaves the year out where something beside the date already says it, as a chart's range does for its axis. */
  year?: boolean;
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** Three letters, September included. */
const short = (name: string): string => name.slice(0, 3);

interface DateParts {
  year: number;
  /** 0 is January. */
  month: number;
  day: number;
  /** 0 is Sunday. */
  weekday: number;
  /** Null for a calendar date, which has no time of day. */
  hour: number | null;
  minute: number | null;
}

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
// Seconds, when the server sends them, are read past and never drawn. `\d\d`, not `\d{2}`: the
// security lint reads a counted repeat inside an optional group as unsafe.
const CLOCK_TIME = /^(\d{1,2}):(\d{2})(?::\d\d)?$/;

function calendarDate(text: string): DateParts | null {
  const match = CALENDAR_DATE.exec(text);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const check = new Date(Date.UTC(year, month, day));
  // `Date.UTC(2026, 1, 31)` quietly becomes 3 March. A day that did not survive is not a day.
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month || check.getUTCDate() !== day) return null;
  return { year, month, day, weekday: check.getUTCDay(), hour: null, minute: null };
}

function localParts(instant: Date): DateParts {
  return {
    year: instant.getFullYear(),
    month: instant.getMonth(),
    day: instant.getDate(),
    weekday: instant.getDay(),
    hour: instant.getHours(),
    minute: instant.getMinutes(),
  };
}

function zonedParts(instant: Date, timeZone: string): DateParts {
  if (timeZone === 'UTC') {
    return {
      year: instant.getUTCFullYear(),
      month: instant.getUTCMonth(),
      day: instant.getUTCDate(),
      weekday: instant.getUTCDay(),
      hour: instant.getUTCHours(),
      minute: instant.getUTCMinutes(),
    };
  }
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    }).formatToParts(instant);
    const read = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
    const [year, month, day, minute] = [read('year'), read('month') - 1, read('day'), read('minute')];
    // Some implementations say 24 for midnight under `hour12: false`; the day is already the new one.
    const hour = read('hour') % 24;
    if ([year, month, day, hour, minute].some(Number.isNaN)) return localParts(instant);
    return { year, month, day, weekday: new Date(Date.UTC(year, month, day)).getUTCDay(), hour, minute };
  } catch {
    // A zone this phone does not know: its own clock is a better answer than none.
    return localParts(instant);
  }
}

function partsOf(value: DateInput, timeZone?: string): DateParts | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return null;
    // Shaped like a day, it is a day or nothing: `new Date('2026-02-31')` would answer 3 March.
    if (CALENDAR_DATE.test(text)) return calendarDate(text);
  }
  const instant = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  return timeZone ? zonedParts(instant, timeZone) : localParts(instant);
}

function today(options: { timeZone?: string; now?: Date }): DateParts {
  const now = options.now ?? new Date(Date.now());
  return options.timeZone ? zonedParts(now, options.timeZone) : localParts(now);
}

function dayAndMonth(parts: DateParts, weekday?: boolean): string {
  const date = `${parts.day} ${short(MONTH_NAMES[parts.month])}`;
  return weekday ? `${short(WEEKDAY_NAMES[parts.weekday])} ${date}` : date;
}

function yearIfNotThisOne(parts: DateParts, options: DateWordsOptions): string {
  return options.year === false || parts.year === today(options).year ? '' : ` ${parts.year}`;
}

function clockWords(hour: number, minute: number): string {
  const minutes = String(minute).padStart(2, '0');
  if (phoneUses24HourClock()) return `${String(hour).padStart(2, '0')}:${minutes}`;
  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'am' : 'pm'}`;
}

/** "16 Dec", "16 Dec 2025", or "Wed 23 Dec" with `weekday`. */
export function dateWords(value: DateInput, options: DateWordsOptions = {}): string {
  const parts = partsOf(value, options.timeZone);
  if (!parts) return '';
  return dayAndMonth(parts, options.weekday) + yearIfNotThisOne(parts, options);
}

/** "18:00", or "6:00 pm" on a phone set to the 12-hour clock. Takes an instant or a clock time ("18:00"). */
export function timeWords(value: DateInput, options: { timeZone?: string } = {}): string {
  if (typeof value === 'string') {
    const clock = CLOCK_TIME.exec(value.trim());
    if (clock) {
      const [hour, minute] = [Number(clock[1]), Number(clock[2])];
      return hour > 23 || minute > 59 ? '' : clockWords(hour, minute);
    }
  }
  const parts = partsOf(value, options.timeZone);
  if (!parts || parts.hour === null || parts.minute === null) return '';
  return clockWords(parts.hour, parts.minute);
}

/** "16 Dec · 18:00", or "Wed 23 Dec · 18:00" with `weekday`. A calendar date has no time, so it is the date alone. */
export function dateTimeWords(value: DateInput, options: DateWordsOptions = {}): string {
  const parts = partsOf(value, options.timeZone);
  if (!parts) return '';
  const date = dayAndMonth(parts, options.weekday) + yearIfNotThisOne(parts, options);
  return parts.hour === null || parts.minute === null ? date : `${date} · ${clockWords(parts.hour, parts.minute)}`;
}

/**
 * "23–25 Dec", "30 Nov – 2 Dec", "30 Dec 2026 – 2 Jan 2027". A range within one
 * day, or missing an end, is the one day, drawn as `dateWords` draws it: with
 * its weekday when `weekday` is asked for. Two days never take weekdays.
 */
export function dateRangeWords(start: DateInput, end: DateInput, options: DateWordsOptions = {}): string {
  const from = partsOf(start, options.timeZone);
  const to = partsOf(end, options.timeZone);
  if (!from || !to) return dateWords(from ? start : end, options);

  const month = (parts: DateParts) => short(MONTH_NAMES[parts.month]);
  if (from.year !== to.year) return `${from.day} ${month(from)} ${from.year} – ${to.day} ${month(to)} ${to.year}`;

  const year = from.year === today(options).year ? '' : ` ${from.year}`;
  if (from.month !== to.month) return `${from.day} ${month(from)} – ${to.day} ${month(to)}${year}`;
  if (from.day !== to.day) return `${from.day}–${to.day} ${month(from)}${year}`;
  return dateWords(start, options);
}

/** "Wed", or "Wednesday" with `long`. */
export function weekdayWords(value: DateInput, options: { long?: boolean; timeZone?: string } = {}): string {
  const parts = partsOf(value, options.timeZone);
  if (!parts) return '';
  const name = WEEKDAY_NAMES[parts.weekday];
  return options.long ? name : short(name);
}

/** "Dec", or "December" with `long`: a chart's axis, a calendar's column. */
export function monthWords(value: DateInput, options: { long?: boolean; timeZone?: string } = {}): string {
  const parts = partsOf(value, options.timeZone);
  if (!parts) return '';
  const name = MONTH_NAMES[parts.month];
  return options.long ? name : short(name);
}

/** "Dec 2026", or "December 2026" with `long`. A month as a whole, so the year is always said. */
export function monthYearWords(value: DateInput, options: { long?: boolean; timeZone?: string } = {}): string {
  const parts = partsOf(value, options.timeZone);
  if (!parts) return '';
  const name = MONTH_NAMES[parts.month];
  return `${options.long ? name : short(name)} ${parts.year}`;
}

/**
 * "Wednesday 23 December 2026" with `weekday`, else "23 December 2026": what a
 * screen reader says. In full, because readers say abbreviations unpredictably,
 * and with the year always, because a listener cannot glance back at it.
 */
export function spokenDate(value: DateInput, options: { weekday?: boolean; timeZone?: string } = {}): string {
  const parts = partsOf(value, options.timeZone);
  if (!parts) return '';
  const date = `${parts.day} ${MONTH_NAMES[parts.month]} ${parts.year}`;
  return options.weekday ? `${WEEKDAY_NAMES[parts.weekday]} ${date}` : date;
}

/** Whole calendar days from `from` to `to` on the phone's clock: 1 is tomorrow, -1 yesterday. */
function calendarDaysBetween(from: DateParts, to: DateParts): number {
  // UTC on both sides, so a day that crosses a clock change still counts as one.
  return Math.round(
    (Date.UTC(to.year, to.month, to.day) - Date.UTC(from.year, from.month, from.day)) / 86_400_000
  );
}

/**
 * How long ago, or how long until: "Just now", "2 mins ago", "3 hours ago",
 * "Yesterday", "3 days ago", and the date once a count stops being useful,
 * because "63 days ago" is a number nobody converts in their head.
 *
 * **A future date is not "Just now"** (it used to be, in every deadline and
 * expiry the app has, and an earning held for thirty days said "Clears Just
 * now"). Ahead of now reads as a wait, in lower case because every caller
 * writes it into a sentence: "in 2 mins", "in 3 hours", "tomorrow",
 * "in 3 days", "on 16 Dec".
 *
 * Days are calendar days: "Yesterday" is the day before today, not any time
 * 24 to 48 hours ago. A calendar date ("2026-12-16") has no time, so it says
 * "Today", "Yesterday", "tomorrow" or counts days.
 *
 * The past starts a sentence, so it is "Just now" and "Yesterday". A caller that
 * writes it into one ("last reported just now") passes `inSentence`.
 *
 * `inDays` counts an instant in calendar days too, as a calendar date is counted:
 * "Today", "Yesterday", "3 days ago", then the date. It is for freshness the
 * platform does not know to the hour: "3h ago" on a guide's visa fee claims a
 * precision nobody has.
 */
export function relativeWords(
  value: DateInput,
  options: { now?: Date; inSentence?: boolean; inDays?: boolean } = {}
): string {
  const words = pastOrFuture(value, options);
  return options.inSentence && /^(?:Just now|Yesterday|Today)$/.test(words) ? words.toLowerCase() : words;
}

function pastOrFuture(value: DateInput, options: { now?: Date; inDays?: boolean }): string {
  const then = partsOf(value);
  if (!then) return '';
  const nowDate = options.now ?? new Date(Date.now());
  const now = localParts(nowDate);
  const days = calendarDaysBetween(now, then);

  if (then.hour === null || options.inDays) {
    if (days === 0) return 'Today';
    if (days === -1) return 'Yesterday';
    if (days === 1) return 'tomorrow';
    if (days < 0 && days > -7) return `${-days} ${countNoun(-days, 'day')} ago`;
    if (days > 0 && days < 7) return `in ${days} ${countNoun(days, 'day')}`;
    return days > 0 ? `on ${dateWords(value, options)}` : dateWords(value, options);
  }

  const instant = value instanceof Date ? value : new Date(value as string | number);
  const seconds = Math.floor((nowDate.getTime() - instant.getTime()) / 1000);

  if (seconds < 0) {
    const ahead = -seconds;
    if (ahead < 45) return 'in a moment';
    if (ahead < 90) return 'in 1 min';
    const minutes = Math.floor(ahead / 60);
    if (minutes < 60) return `in ${minutes} ${countNoun(minutes, 'min')}`;
    const hours = Math.floor(minutes / 60);
    // `days === 0` past 24 hours is the 25-hour day the clocks go back on.
    if (hours < 24 || days === 0) return `in ${hours} ${countNoun(hours, 'hour')}`;
    if (days === 1) return 'tomorrow';
    if (days < 7) return `in ${days} ${countNoun(days, 'day')}`;
    return `on ${dateWords(value, options)}`;
  }

  if (seconds < 45) return 'Just now';
  if (seconds < 90) return '1 min ago';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} ${countNoun(minutes, 'min')} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24 || days === 0) return `${hours} ${countNoun(hours, 'hour')} ago`;
  if (days === -1) return 'Yesterday';
  if (days > -7) return `${-days} ${countNoun(-days, 'day')} ago`;
  return dateWords(value, options);
}
