// ─────────────────────────────────────────────────────────────────────────────
// When an event is: the clock times a form holds, and the two instants the server keeps
//
// A form holds what the clock says where the event is, and the name of that timezone. This app once
// stored an event three hours out by getting from one to the other wrongly, so there is one way
// from a clock time to an instant, `toInstants`. The form that creates an event and the one that
// changes it both use it, on top of `convertToInstant`, which knows about summer time.
// ─────────────────────────────────────────────────────────────────────────────

import { partsInZone, type EventWire } from '@/lib/api/event-wire';
import { convertToInstant } from '@/lib/integrations/calendar';
import { isKnownTimeZone } from '@/lib/platform/event-timezone';

/** When an event is, as a form holds it. */
export interface EventTimes {
  /** `YYYY-MM-DD`, from the date picker. */
  date: string;
  /** The same. Blank for an event that ends on the day it starts, or in the night after. */
  endDate: string;
  /** `18:30`, as typed. */
  time: string;
  endTime: string;
  /** Whose clock it is: `Indian/Mauritius`. */
  timezone: string;
}

export interface EventInstants {
  startsAt: string;
  endsAt: string;
}

const DAY_MINUTES = 24 * 60;
const DAY_MS = DAY_MINUTES * 60_000;

/** Minutes after midnight, from `9:30` or `09:30`. Null for anything that is not a time of day. */
export function minutesOf(time: string): number | null {
  const [, hours, minutes] = /^(\d{1,2}):(\d{2})$/.exec(time.trim()) ?? [];
  return hours !== undefined && Number(hours) < 24 && Number(minutes) < 60
    ? Number(hours) * 60 + Number(minutes)
    : null;
}

/** `09:30`, the one way the server reads a time of day. */
export function clock(minutes: number): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

/** A date as a number of days, so that two can be counted apart. Null for anything but `YYYY-MM-DD`. */
function dayOf(date: string): number | null {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim()) ?? [];
  return year === undefined ? null : Date.UTC(Number(year), Number(month) - 1, Number(day)) / DAY_MS;
}

const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** The day and the minute it starts and ends. Null while one of them cannot be read. */
function read({ date, endDate, time, endTime }: EventTimes) {
  const day = dayOf(date);
  const starts = minutesOf(time);
  const ends = minutesOf(endTime);
  if (day === null || starts === null || ends === null) return null;

  // 22:00 to 01:00 is an ordinary evening, so an end that is earlier on the clock is the next day's.
  return { day, starts, endDay: dayOf(endDate) ?? (ends > starts ? day : day + 1), ends };
}

/** Whether it runs past midnight, with no last day given. */
export const endsNextDay = (when: EventTimes): boolean => {
  const times = read({ ...when, endDate: '' });
  return times !== null && times.endDay > times.day;
};

/** How long the clock runs between the two, in minutes. A series is kept as a start and a length. */
export function minutesLong(when: EventTimes): number | null {
  const times = read(when);
  return times && (times.endDay - times.day) * DAY_MINUTES + times.ends - times.starts;
}

/**
 * The two instants. Null while a date or a time cannot be read.
 *
 * `kept` is what the event has now. An end that says the same on the clock as before is the same
 * instant: once a year a clock says half past one twice, and moving the other end must not choose
 * between them.
 */
export function toInstants(when: EventTimes, kept?: Partial<EventInstants> | null): EventInstants | null {
  const times = read(when);
  if (!times) return null;

  const zone = when.timezone || 'UTC';
  const at = (day: number, minutes: number, held?: string) => {
    const before = held ? partsInZone(held, zone) : null;
    if (held && before?.date === dateOf(day) && before.time === clock(minutes)) {
      return new Date(held).toISOString();
    }
    const [year, month, dayOfMonth] = dateOf(day).split('-').map(Number);
    const wall = { year, month, day: dayOfMonth, hour: Math.floor(minutes / 60), minute: minutes % 60 };
    return convertToInstant(wall, zone).instant.toISOString();
  };

  return {
    startsAt: at(times.day, times.starts, kept?.startsAt),
    endsAt: at(times.endDay, times.ends, kept?.endsAt),
  };
}

/** What is wrong with times that are all filled in. */
export function timesProblem(when: EventTimes): string | null {
  if (dayOf(when.date) === null) return 'Choose a date.';
  if (minutesOf(when.time) === null || minutesOf(when.endTime) === null) {
    return 'Write the times in hours and minutes, like 18:30.';
  }
  const instants = toInstants(when);
  return instants && instants.startsAt < instants.endsAt ? null : 'The end has to be after the start.';
}

/** Times that say the same are written the same: `09:30`, and no last day where it goes without saying. */
export function tidyTimes(when: EventTimes): EventTimes {
  const times = read(when);
  if (!times) return when;
  const isPlain = read({ ...when, endDate: '' })?.endDay === times.endDay;
  return {
    ...when,
    time: clock(times.starts),
    endTime: clock(times.ends),
    endDate: isPlain ? '' : dateOf(times.endDay),
  };
}

/**
 * What the clock says where the event is. Null when this device does not know the timezone: it
 * would show its own time for the event's, and save it as that.
 */
export function timesFrom(schedule: EventWire['schedule']): EventTimes | null {
  const { startsAt = '', endsAt = '', timeZoneId = '' } = schedule ?? {};
  if (!isKnownTimeZone(timeZoneId)) return null;

  const start = partsInZone(startsAt, timeZoneId);
  const end = partsInZone(endsAt, timeZoneId);
  if (!start || !end) return null;

  return tidyTimes({
    date: start.date,
    time: start.time,
    endDate: end.date,
    endTime: end.time,
    timezone: timeZoneId,
  });
}

/** How many days after the first the last one is. Null with no last day given. */
function daysAfter({ date, endDate }: EventTimes): number | null {
  const [first, last] = [dayOf(date), dayOf(endDate)];
  return first === null || last === null ? null : last - first;
}

/**
 * The times with this part of them changed. An event of three days that starts on another day is
 * still one of three days, or moving it a week back would make it one of ten. Once somebody has
 * made it longer or shorter, its last day is one they chose, and stays.
 */
export function changeTimes(when: EventTimes, part: Partial<EventTimes>, asItWas: EventTimes): EventTimes {
  const changed = { ...when, ...part };
  const day = dayOf(part.date ?? '');
  const length = daysAfter(when);
  if (day === null || length === null || length !== daysAfter(asItWas)) return changed;
  return { ...changed, endDate: dateOf(day + length) };
}
