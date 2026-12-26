// ─────────────────────────────────────────────────────────────────────────────
// Editing a repeating event: what the form starts from, and what it sends
//
// `PUT /community-life/events/series/{id}` takes only what changed, and a field left out stays as it
// is. For some fields that is not enough. The running server was seen to do each of these on
// 22 Dec 2026:
//
//   - **The summary and the description are one value.** A summary sent alone deletes the
//     description. A description sent alone is refused.
//   - **The venue and the contact details are replaced whole.** What the form does not show goes back
//     as it was read, or it is lost.
//   - **A town counts only with its country,** and the region stays unless it is sent too. A series
//     moved to Leeds with its address alone was filed in Leeds, Greater London.
//   - **A limit on places can be changed and not removed.** Null means "leave it", and nought is
//     refused.
//
// The time is a clock time, a length and a time zone, and the server works out each date's instants.
// A one-off event's come from `lib/community/event-times.ts`, the only place that works them out.
// Nothing here converts one, which is what the one-off event's form is kept from doing.
//
// One date of a series is edited with the same fields: `event-date-edit.ts` puts it in this shape.
// ─────────────────────────────────────────────────────────────────────────────

import { coordinatesOf } from '../platform/place-coordinates';
import type { TownChoice } from '../platform/town-search';
import {
  CONTACT_KEYS,
  contactFrom,
  HTTP_URL,
  MAX_SUMMARY,
  MIN_TITLE,
  parseCapacityText,
  readContact,
} from './community-life-api';
import type { SeriesWire, UpdateEventSeriesRequest } from './community-programme-api';
import { partsInZone } from './event-wire';

const VENUE_LINES = ['name', 'addressLine1', 'addressLine2', 'landmark', 'postalCode'] as const;

/** The server's code for a save written against a version that is no longer the last. */
export const CHANGED_SINCE = 'community-life.revision.conflict';

/** What the form is filled in from: a series, or one of its dates in the same shape. */
export interface EditSource
  extends Pick<
    SeriesWire,
    | 'title'
    | 'summary'
    | 'description'
    | 'startTime'
    | 'durationMinutes'
    | 'timeZoneId'
    | 'attendanceMode'
    | 'venue'
    | 'capacity'
  > {
  location: Partial<SeriesWire['location']>;
  contact: unknown;
}

export interface SeriesEditForm {
  title: string;
  summary: string;
  description: string;
  /** Clock times where the event is, as typed. */
  starts: string;
  ends: string;
  venue: Record<(typeof VENUE_LINES)[number], string>;
  town: TownChoice;
  /** The app's word. On the server it is the region, or the neighbourhood where there is one. */
  area: string;
  /** As typed. Empty is no limit. */
  capacity: string;
  contact: Record<(typeof CONTACT_KEYS)[number], string>;
}

/** What a save sends, less which dates it is for. */
export type SeriesChanges = Omit<UpdateEventSeriesRequest, 'scope' | 'occurrenceId' | 'baseRevision'>;

const DAY = 24 * 60;

/** Minutes after midnight, from `9:30` or `09:30`. Null for anything that is not a time of day. */
function minutesOf(time: string): number | null {
  const [, hours, minutes] = /^(\d{1,2}):(\d{2})$/.exec(time.trim()) ?? [];
  return hours !== undefined && Number(hours) < 24 && Number(minutes) < 60
    ? Number(hours) * 60 + Number(minutes)
    : null;
}

function clock(minutes: number): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

/** When each date starts, from the server's `19:00:00`. */
const startOf = (wire: EditSource) => minutesOf(wire.startTime.slice(0, 5)) ?? 0;

/** The start as typed, in the server's `HH:mm`. Null while it is not a time of day. */
export function startTyped(form: SeriesEditForm): string | null {
  const starts = minutesOf(form.starts);
  return starts === null ? null : clock(starts);
}

export function seriesEditFormFrom(wire: EditSource): SeriesEditForm {
  const { phone, whatsApp, email, website } = readContact(wire.contact);

  return {
    title: wire.title,
    summary: wire.summary,
    description: wire.description ?? '',
    starts: clock(startOf(wire)),
    ends: clock(startOf(wire) + wire.durationMinutes),
    venue: {
      name: wire.venue.name ?? '',
      addressLine1: wire.venue.addressLine1 ?? '',
      addressLine2: wire.venue.addressLine2 ?? '',
      landmark: wire.venue.landmark ?? '',
      postalCode: wire.venue.postalCode ?? '',
    },
    town: { cityName: wire.location.cityName ?? '', ...coordinatesOf(wire.venue) },
    area: wire.location.neighborhoodName ?? wire.location.regionName ?? '',
    capacity: wire.capacity?.toString() ?? '',
    contact: { phone, whatsApp, email, website },
  };
}

/**
 * How long each date lasts, in minutes, by the times as typed. An end earlier in the day than the
 * start is the next morning. One that already lasted for days still ends on the day it did.
 */
function lengthOf(wire: EditSource, form: SeriesEditForm): number | null {
  const starts = minutesOf(form.starts);
  const ends = minutesOf(form.ends);
  if (starts === null || ends === null) return null;

  if (wire.durationMinutes >= DAY) {
    const lastDay = Math.floor((startOf(wire) + wire.durationMinutes) / DAY);
    return lastDay * DAY + ends - starts;
  }
  return ends > starts ? ends - starts : ends - starts + DAY;
}

/** On which day each date ends, where that is not the day it starts. */
export function seriesEndNote(wire: EditSource, form: SeriesEditForm): string | null {
  const days = Math.floor(((minutesOf(form.starts) ?? 0) + (lengthOf(wire, form) ?? 0)) / DAY);
  if (days === 0) return null;
  return days === 1 ? 'It ends the next day.' : `It ends ${days} days later.`;
}

const differs = (before: string, after: string) => before.trim() !== after.trim();

/** Only what changed, with whatever has to go beside it. */
export function toSeriesChanges(wire: EditSource, form: SeriesEditForm): SeriesChanges {
  const before = seriesEditFormFrom(wire);
  const changes: SeriesChanges = {};

  if (differs(before.title, form.title)) changes.title = form.title.trim();
  if (differs(before.summary, form.summary) || differs(before.description, form.description)) {
    changes.summary = form.summary.trim();
    changes.description = form.description.trim();
  }

  const starts = startTyped(form);
  if (starts !== null && starts !== before.starts) changes.startTime = starts;
  const length = lengthOf(wire, form);
  if (length !== null && length !== wire.durationMinutes) changes.durationMinutes = length;

  const pin = coordinatesOf(form.town);
  const isElsewhere = pin.latitude !== before.town.latitude || pin.longitude !== before.town.longitude;
  if (isElsewhere || VENUE_LINES.some((line) => differs(before.venue[line], form.venue[line]))) {
    changes.venue = {
      ...wire.venue,
      ...pin,
      ...Object.fromEntries(VENUE_LINES.map((line) => [line, form.venue[line].trim() || null])),
    };
  }
  if (differs(before.town.cityName, form.town.cityName) || differs(before.area, form.area)) {
    changes.countryCode = wire.location.countryCode;
    changes.cityName = form.town.cityName.trim();
    changes.regionName = form.area.trim();
  }

  const places = parseCapacityText(form.capacity);
  if (places !== null && places !== wire.capacity) changes.capacity = places;

  if (CONTACT_KEYS.some((key) => differs(before.contact[key], form.contact[key]))) {
    changes.contact = contactFrom(form.contact, readContact(wire.contact).contactName);
  }

  return changes;
}

/** The required fields still empty, named as the form labels them. */
export function seriesEditMissing(wire: EditSource, form: SeriesEditForm): string[] {
  const { name, addressLine1, landmark } = form.venue;
  // Any one of the three tells people where to go, and the server asks for no more.
  const isSomewhere = wire.attendanceMode === 'Online' || Boolean((name + addressLine1 + landmark).trim());

  return [
    !form.title.trim() && 'Title',
    !form.summary.trim() && 'Summary',
    !form.starts.trim() && 'Starts',
    !form.ends.trim() && 'Ends',
    !isSomewhere && 'Address',
  ].filter((label): label is string => Boolean(label));
}

/** A value the server would refuse, of a series and of one date alike. */
export function editProblem(wire: EditSource, form: SeriesEditForm): string | null {
  const email = form.contact.email.trim();
  const website = form.contact.website.trim();

  if (form.title.trim().length < MIN_TITLE) return `The title needs at least ${MIN_TITLE} characters.`;
  if (form.summary.trim().length > MAX_SUMMARY) return `The summary can be at most ${MAX_SUMMARY} characters.`;
  if (minutesOf(form.starts) === null || minutesOf(form.ends) === null) {
    return 'Write the times in hours and minutes, like 18:30.';
  }
  if (!form.capacity.trim() && wire.capacity) return 'A limit on places can be changed here, but not removed.';
  if (form.capacity.trim() && parseCapacityText(form.capacity) === null) {
    return 'Places must be a whole number above zero.';
  }
  if (email && !/^[^@].*@.*[^@]$/.test(email)) return 'The email address does not look right.';
  if (website && !HTTP_URL.test(website)) return 'The website must start with https://';
  return null;
}

/** What is wrong with the form for a series, said before it is saved. */
export function seriesEditProblem(wire: SeriesWire, form: SeriesEditForm, now = new Date()): string | null {
  const starts = startTyped(form);

  // The server moves today's date with the others, and once it has passed no later edit moves it
  // back: a date already held is never touched.
  if (starts !== clock(startOf(wire)) && hasPassed(starts, wire.nextOccurrence?.localDate, wire.timeZoneId, now)) {
    return `The next date is today, and ${starts} has already passed. Change the time once it is over.`;
  }
  return editProblem(wire, form);
}

/** Whether a day is today and a time of it has gone, where the event is. */
export function hasPassed(time: string | null, day: string | undefined, timeZoneId: string, now: Date): boolean {
  const there = partsInZone(now.toISOString(), timeZoneId);
  return time !== null && there !== null && there.date === day && time <= there.time;
}

/** Whether a change is one that people are told about: a new time or a new place, and not new words. */
export function isMove({ startTime, durationMinutes, venue, cityName }: SeriesChanges): boolean {
  return [startTime, durationMinutes, venue, cityName].some((change) => change !== undefined);
}

/** What saving does to the dates and to the people going, asked before it is done. */
export function seriesEditQuestion(wire: SeriesWire, changes: SeriesChanges): string {
  return [
    'Dates already held or called off stay as they are, and so does one you changed with “Just this date”.',
    // Also one changed on the event's own form, and those before a change to “This date and later”.
    'All the rest will match the series.',
    // The server tells nobody about new words, and nobody is going to a draft.
    isMove(changes) && wire.status !== 'Draft' && 'Everybody going is told that it has changed.',
  ]
    .filter(Boolean)
    .join(' ');
}
