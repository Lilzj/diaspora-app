// ─────────────────────────────────────────────────────────────────────────────
// Editing one date of a repeating event, or that date and every later one
//
// The fields are the series' own (`event-series-edit.ts`), filled in from the date. A date is an
// event too, and the event's own route answers everything the form needs.
//
// `PUT /community-life/events/series/{id}` takes both, by its `scope`. Read in the server's code, and
// seen on a temporary database on 24 Dec 2026:
//
//   - **A new time beside anything else is refused when the date's version goes with it.** The server
//     checks the version for the first change, which moves it on, and again for the time. Without a
//     version the same save goes through, and nothing notices what somebody else changed. So the date
//     is read again just before every save, and its version is sent wherever the server can check it.
//   - **A length sent alone is counted from the start the series has.** A date moved to 20:00 went
//     back to 19:00.
//   - **"This date and later" changes the series, and skips every date once changed on its own.** The
//     date it is counted from is skipped too, and the answer does not say so. Its version does: the
//     server moves it on with every change.
//   - It checks the version of the series then, and not the date's.
// ─────────────────────────────────────────────────────────────────────────────

import { FinancialError } from '../transport/financial-errors';
import { fetchEventForEdit, parseCapacityText } from './community-life-api';
import {
  fetchSeriesWire,
  updateEventSeries,
  type SeriesWire,
  type UpdateEventSeriesRequest,
} from './community-programme-api';
import {
  CHANGED_SINCE,
  editProblem,
  hasPassed,
  isMove,
  seriesEditFormFrom,
  startTyped,
  type EditSource,
  type SeriesChanges,
  type SeriesEditForm,
} from './event-series-edit';
import { partsInZone, type EventWire } from './event-wire';

/** One date, as the form was filled in from it. */
export interface OpenedDate {
  event: EventWire;
  series: SeriesWire;
  /** The date in the shape of a series, which is what the form reads. */
  source: EditSource;
  /** The day it is on, where it is: `2027-03-02`. */
  day: string;
}

/** Which dates a change is for. */
export type DateScope = Exclude<UpdateEventSeriesRequest['scope'], 'EntireSeries'>;

export function toOpenedDate(event: EventWire, series: SeriesWire): OpenedDate {
  const { startsAt = '', endsAt = '', timeZoneId = series.timeZoneId } = event.schedule ?? {};
  const start = partsInZone(startsAt, timeZoneId);

  return {
    event,
    series,
    day: start?.date ?? '',
    source: {
      title: event.title ?? '',
      summary: event.summary ?? '',
      description: event.description,
      startTime: start?.time ?? '',
      durationMinutes: Math.round((Date.parse(endsAt) - Date.parse(startsAt)) / 60_000),
      timeZoneId,
      attendanceMode: event.attendanceMode ?? series.attendanceMode,
      location: event.location ?? {},
      venue: event.venue ?? {},
      capacity: placesOf(event).maximum,
      contact: event.contact,
    },
  };
}

const placesOf = (event: EventWire) => (event.capacity ?? {}) as { maximum?: number | null; goingCount?: number };

/** The date and its series, untranslated. Null for an event that happens once, which has its own form. */
export async function fetchDateForEdit(id: string): Promise<OpenedDate | null> {
  const event = await fetchEventForEdit(id);
  return event.seriesId ? toOpenedDate(event, await fetchSeriesWire(event.seriesId)) : null;
}

/** Why a date cannot be changed. Null while it can. */
export function dateEditLock({ event }: OpenedDate, now = new Date()): string | null {
  if (event.occurrenceStatus === 'Cancelled') return 'This date was called off, so it cannot be changed.';
  // Asked this way round: a start that cannot be read has not been shown to be still to come.
  const isStillToCome = new Date(event.schedule?.startsAt ?? '') > now;
  return isStillToCome ? null : 'This date has already begun, so it cannot be changed.';
}

/** What is wrong with the form for a date, said before it is saved. */
export function dateEditProblem(
  { event, source, day }: OpenedDate,
  form: SeriesEditForm,
  now = new Date()
): string | null {
  const starts = startTyped(form);
  if (hasPassed(starts, day, source.timeZoneId, now)) {
    return `This date is today, and ${starts} has already passed.`;
  }

  // The server refuses this for one date. With the later ones it leaves the limit out and says nothing.
  const places = parseCapacityText(form.capacity);
  const { goingCount = 0 } = placesOf(event);
  if (places !== null && places !== source.capacity && places < goingCount) {
    return `${goingCount} people are already going, so it needs at least ${goingCount} places.`;
  }
  return editProblem(source, form);
}

const ON_ITS_OWN = 'Later changes to the series will leave it as it is.';

/**
 * Why a change can be for this date alone. Null where the later ones can be changed with it.
 *
 * "This date and later" writes what the series says over every date it changes. It is offered where
 * this one still says the same, or what is different about it would be lost.
 */
function onlyThisDate({ event, series, source }: OpenedDate): string | null {
  if (series.status === 'Completed' || series.status === 'Cancelled') {
    return 'The series has finished or was called off, so only this date can be changed.';
  }

  const shown = (of: EditSource) => JSON.stringify([of.attendanceMode, seriesEditFormFrom(of)]);
  return event.originalStartsAt || shown(source) !== shown(series)
    ? `This date already differs from the rest of the series, so it can only be changed on its own. ${ON_ITS_OWN}`
    : null;
}

/** Which dates a change is for, asked before it is saved, with what each answer does. */
export function dateEditQuestion(opened: OpenedDate, changes: SeriesChanges) {
  const { event, series } = opened;
  const reason = onlyThisDate(opened);
  const told = whoIsTold(event, changes);

  if (reason !== null) {
    return { canChangeLater: false, title: 'Change just this date?', message: `${reason}\n\n${told}` };
  }

  // The server writes the series over these too, the next time somebody edits it.
  const hasEarlier = series.nextOccurrence?.occurrenceId !== event.eventId;
  const later = [
    '“This date and later” changes the series, and every date from this one on will match it.',
    hasEarlier && 'Earlier dates stay as they are until the series is next edited.',
    'Dates called off or changed with “Just this date” stay as they are.',
    changes.capacity !== undefined && 'A date with more people going than the new limit keeps its old one.',
  ];

  return {
    canChangeLater: true,
    title: 'Which dates is this for?',
    // Who is told comes first: on a small phone the rest has to be scrolled to.
    message: [
      told,
      `“Just this date” changes this one alone. ${ON_ITS_OWN}`,
      later.filter(Boolean).join(' '),
    ].join('\n\n'),
  };
}

function whoIsTold(event: EventWire, changes: SeriesChanges): string {
  if (!isMove(changes)) return 'Nobody is told, because the time and the place stay the same.';
  return event.status === 'Draft'
    ? 'Nobody is told, because it is not published yet.'
    : 'Everybody going is told that it has changed.';
}

/** The save as the server needs it: see the top of this file. */
export function toDateRequest(
  { event, series, source }: OpenedDate,
  changes: SeriesChanges,
  scope: DateScope
): UpdateEventSeriesRequest {
  const request = { scope, occurrenceId: event.eventId, ...changes };
  if (scope === 'ThisAndFuture') return { ...request, baseRevision: series.revision };

  const { startTime, durationMinutes, ...rest } = changes;
  if (startTime === undefined && durationMinutes === undefined) {
    return { ...request, baseRevision: event.revision };
  }

  const timed = { ...request, startTime: startTime ?? source.startTime };
  return Object.keys(rest).length === 0 ? { ...timed, baseRevision: event.revision } : timed;
}

/** Saves a change to a date, and says whether the date itself was left out of it. */
export async function updateDate({
  opened,
  changes,
  scope,
}: {
  opened: OpenedDate;
  changes: SeriesChanges;
  scope: DateScope;
}): Promise<{ isLeftOut: boolean }> {
  const { event, series } = opened;
  const latestRevision = async () => (await fetchEventForEdit(event.eventId ?? '')).revision;

  if ((await latestRevision()) !== event.revision) {
    // What the server answers when it is the one to notice.
    throw new FinancialError({
      kind: 'conflict',
      code: CHANGED_SINCE,
      message: 'Somebody else changed this while you were editing.',
      isRetryable: false,
      isTerminal: false,
      isIndeterminate: false,
    });
  }

  await updateEventSeries(series.seriesId, toDateRequest(opened, changes, scope));
  if (scope === 'ThisOccurrence') return { isLeftOut: false };

  // It is saved, whatever becomes of this reading.
  const after = await latestRevision().catch(() => undefined);
  return { isLeftOut: after === event.revision };
}
