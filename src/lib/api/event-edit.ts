// ─────────────────────────────────────────────────────────────────────────────
// Changing an event: what the form starts from, and what it sends
//
// The server has a route for the date, one for the place, one for the words and one for the number
// of places. Three things about them decide the shape of this file:
//
//   - **Every change raises the revision of the event,** and one that was written against an older
//     revision is refused. So the requests go out one after the other, each against the revision
//     that the one before it left.
//   - **One PATCH with the title and the category in it refuses itself.** It checks the revision
//     again for its second half, and the first half has raised it. Each goes by itself.
//   - **The date, the place and the contact details are replaced whole.** What the form does not
//     show goes back as it was read, or it is lost.
//
// All of them can be sent twice. An event that already says so stays as it is.
// ─────────────────────────────────────────────────────────────────────────────

import { entryCostFrom, entryCostProblem, entryCostToSend, type EntryCost } from '@/lib/community/entry-cost';
import { isSomewhere, placeFrom, toRelocation, type EventPlace } from '@/lib/community/event-place';
import { timesFrom, timesProblem, tidyTimes, toInstants, type EventTimes } from '@/lib/community/event-times';
import {
  attachEventMedia,
  CONTACT_KEYS,
  contactFrom,
  detachEventMedia,
  HTTP_URL,
  MAX_SUMMARY,
  MIN_TITLE,
  parseCapacityText,
  planPhotoChanges,
  readContact,
  relocateEvent,
  rescheduleEvent,
  setEventCapacity,
  toWriteError,
  updateEvent,
  type RescheduleEventRequest,
  type UpdateEventFields,
} from './community-life-api';
import type { EventWire } from './event-wire';

export interface EventEditForm {
  /** On the clock of the place it is in. Null when this device does not know its timezone. */
  when: EventTimes | null;
  /** Null for an event that is online. */
  place: EventPlace | null;
  title: string;
  summary: string;
  description: string;
  cost: EntryCost;
  contact: Record<(typeof CONTACT_KEYS)[number], string>;
  categoryKey: string;
  /** As typed. Empty is "no limit". */
  capacity: string;
}

/** Each of these is one thing to whoever fills in the form: it is changed, saved and named as one. */
export type EventPart = keyof EventEditForm;

/** Uploaded already, and put on the event when it is saved. */
export interface AddedPhoto {
  mediaId: string;
  /** The device's copy. The platform's rendition may still be processing. */
  localUri: string;
}

/** What was done to the pictures of the event, by their ids. */
export interface EventPhotos {
  removed: readonly string[];
  added: readonly AddedPhoto[];
}

const EVERY_PART: readonly EventPart[] = [
  'when',
  'place',
  'title',
  'summary',
  'description',
  'cost',
  'contact',
  'categoryKey',
  'capacity',
];

/** Of a date of a series. It has a form of its own for the rest. */
const PARTS_OF_A_DATE: readonly EventPart[] = ['cost', 'categoryKey'];

/** The series it is one date of. Null for an event that is held once. */
export const seriesOf = ({ seriesId }: EventWire): string | null => (typeof seriesId === 'string' ? seriesId : null);

/** What this form changes of an event. */
export const partsOf = (event: EventWire): readonly EventPart[] => (seriesOf(event) ? PARTS_OF_A_DATE : EVERY_PART);

/** `EventCapacityResponse`. No maximum is no limit. */
interface CapacityWire {
  maximum?: number | null;
  goingCount?: number;
  interestedCount?: number;
  waitlistCount?: number;
}

const capacityOf = (event: EventWire) => (event.capacity ?? {}) as CapacityWire;

export function eventEditFormFrom(event: EventWire): EventEditForm {
  const { phone, whatsApp, email, website } = readContact(event.contact);
  return {
    when: timesFrom(event.schedule),
    place: placeFrom(event),
    title: event.title ?? '',
    summary: event.summary ?? '',
    description: event.description ?? '',
    cost: entryCostFrom(event),
    contact: { phone, whatsApp, email, website },
    categoryKey: event.categoryKey ?? '',
    capacity: capacityOf(event).maximum?.toString() ?? '',
  };
}

// ── What is changed ──────────────────────────────────────────────────────────

/** Without what makes no difference: spaces around it, and lines that are empty. */
function plain(value: unknown): unknown {
  if (typeof value === 'string') return value.trim();
  if (typeof value !== 'object' || value === null) return value ?? '';
  return Object.entries(value)
    .map(([key, one]) => [key, plain(one)])
    .filter(([, one]) => one !== '');
}

/** A price that was typed and then switched off says nothing, and nor does the currency of none. */
const asCounted = ({ isFree, price, currency }: EntryCost) =>
  isFree ? 'free' : { price, currency: price.trim() && currency };

const said = (form: EventEditForm, part: EventPart) =>
  JSON.stringify(
    plain(
      part === 'when' && form.when ? tidyTimes(form.when) : part === 'cost' ? asCounted(form.cost) : form[part]
    )
  );

const isSame = (one: EventEditForm, other: EventEditForm, part: EventPart) => said(one, part) === said(other, part);

/** What the form says otherwise than the event does. */
export const changedParts = (event: EventWire, form: EventEditForm, asItIs = eventEditFormFrom(event)): EventPart[] =>
  partsOf(event).filter((part) => !isSame(form, asItIs, part));

/** What is still to be done to the pictures. An earlier save may have put some of them on already. */
function photosLeft(event: EventWire, { removed, added }: EventPhotos) {
  const isOnIt = ({ mediaId }: AddedPhoto) => (event.media ?? []).some((photo) => photo.mediaId === mediaId);
  const { detach, attach } = planPhotoChanges(
    event.media,
    removed,
    added.filter((photo) => !isOnIt(photo)).map(({ mediaId }) => mediaId)
  );
  return { detach, attach, isSome: detach.length + attach.length > 0 };
}

export const hasPhotosLeft = (event: EventWire, photos: EventPhotos): boolean => photosLeft(event, photos).isSome;

/**
 * What somebody else has changed since the form was filled in from `before`.
 *
 * What this form has sent itself is not somebody else's, even if no answer came: that is `sent`.
 */
export function changedByOthers(before: EventWire, now: EventWire, form: EventEditForm, sent: EventEditForm | null) {
  const [was, is] = [eventEditFormFrom(before), eventEditFormFrom(now)];
  const theirs = partsOf(now).filter(
    (part) => !isSame(is, was, part) && !isSame(is, form, part) && !(sent && isSame(is, sent, part))
  );
  // Where nothing was typed the form shows theirs. So it does for what the event no longer has.
  const taken = theirs.filter((part) => is[part] === null || isSame(form, was, part));
  return {
    taken,
    /** What was typed stays, and would take the place of theirs. */
    kept: theirs.filter((part) => !taken.includes(part)),
    /** The form takes these. */
    theirs: Object.fromEntries(taken.map((part) => [part, is[part]])) as Partial<EventEditForm>,
  };
}

// ── What is wrong with it ────────────────────────────────────────────────────

/** The required fields still empty, named as the form labels them. */
export function eventEditMissing(form: EventEditForm, changed: readonly EventPart[]): string[] {
  const { when, place } = form;
  return [
    !form.title.trim() && 'Title',
    !form.summary.trim() && 'Summary',
    when && !when.time.trim() && 'Start time',
    when && !when.endTime.trim() && 'End time',
    // One that never said where can still be given another title.
    place && changed.includes('place') && !isSomewhere(place) && 'Address line',
    !form.categoryKey && 'Category',
  ].filter((label): label is string => Boolean(label));
}

/** A value the server would refuse, said before the form is saved. */
export function eventEditProblem(form: EventEditForm, changed: readonly EventPart[]): string | null {
  const website = form.contact.website.trim();

  if (form.title.trim().length < MIN_TITLE) return `The title needs at least ${MIN_TITLE} characters.`;
  if (form.summary.trim().length > MAX_SUMMARY) return `The summary can be at most ${MAX_SUMMARY} characters.`;
  const problem = form.when && changed.includes('when') ? timesProblem(form.when) : null;
  if (problem) return problem;
  if (form.capacity.trim() && parseCapacityText(form.capacity) === null) {
    return 'Places must be a whole number above zero, or empty for no limit.';
  }
  if (website && !HTTP_URL.test(website)) return 'The website must start with https://';
  return entryCostProblem(form.cost);
}

// ── What is sent ─────────────────────────────────────────────────────────────

/** The day and the times, with the deadline for signing up and the time the doors open moved along. */
function toSchedule(when: EventTimes, { schedule }: EventWire): RescheduleEventRequest | null {
  const instants = toInstants(when, schedule);
  if (!instants) return null;

  const shift = Date.parse(instants.startsAt) - Date.parse(schedule?.startsAt ?? instants.startsAt);
  const moved = (instant: string) => new Date(Date.parse(instant) + shift).toISOString();
  const { registrationDeadline, checkInOpensAt } = schedule ?? {};
  // Nobody can sign up for an event that is over, and the server takes no such deadline.
  const deadline = registrationDeadline && [moved(registrationDeadline), instants.endsAt].sort()[0];

  return {
    ...instants,
    timeZoneId: when.timezone,
    ...(deadline ? { registrationDeadline: deadline } : {}),
    ...(checkInOpensAt ? { checkInOpensAt: moved(checkInOpensAt) } : {}),
  };
}

/** One request, and what it changes. */
export interface EventChange {
  parts: readonly (EventPart | 'photos')[];
  send: (baseRevision?: number) => Promise<EventWire>;
}

/**
 * What has to be sent for the event to say what the form says. The date and the place come first:
 * they are what people are told about.
 */
export function changesTo(event: EventWire, eventId: string, form: EventEditForm, photos: EventPhotos): EventChange[] {
  const changed = changedParts(event, form);
  const changes: EventChange[] = [];
  const add = (parts: EventChange['parts'], send: EventChange['send']) => changes.push({ parts, send });

  const schedule = changed.includes('when') && form.when ? toSchedule(form.when, event) : null;
  if (schedule) add(['when'], (baseRevision) => rescheduleEvent(eventId, { ...schedule, baseRevision }));

  if (changed.includes('place') && form.place) {
    const place = toRelocation(form.place, event);
    add(['place'], (baseRevision) => relocateEvent(eventId, { ...place, baseRevision }));
  }

  const words = {
    title: { title: form.title.trim() },
    summary: { summary: form.summary.trim() },
    // An emptied one goes as "", which the server keeps as none.
    description: { description: form.description.trim() },
    cost: entryCostToSend(form.cost),
    contact: { contact: contactFrom(form.contact, readContact(event.contact).contactName) },
  } satisfies Partial<Record<EventPart, UpdateEventFields>>;
  const changedWords = changed.filter((part): part is keyof typeof words => part in words);
  if (changedWords.length > 0) {
    const request: UpdateEventFields = Object.assign({}, ...changedWords.map((part) => words[part]));
    add(changedWords, (baseRevision) => updateEvent(eventId, { ...request, baseRevision }));
  }

  if (changed.includes('categoryKey')) {
    add(['categoryKey'], (baseRevision) => updateEvent(eventId, { categoryKey: form.categoryKey, baseRevision }));
  }
  if (changed.includes('capacity')) {
    // Null is no limit. It is no nought, and a PATCH takes it for "leave it".
    add(['capacity'], (baseRevision) => setEventCapacity(eventId, parseCapacityText(form.capacity), baseRevision));
  }

  const { detach, attach, isSome } = photosLeft(event, photos);
  if (isSome) {
    add(['photos'], async () => {
      let answer = event;
      for (const mediaId of detach) answer = await detachEventMedia(eventId, mediaId);
      for (const { mediaId, role } of attach) answer = await attachEventMedia(eventId, mediaId, role);
      return answer;
    });
  }

  return changes;
}

export interface Sent {
  /** What the event says now, as far as it was answered. */
  event: EventWire;
  saved: EventChange['parts'];
  /** What is still to be sent. Empty when all of it was saved. */
  left: EventChange['parts'];
  /** What was thrown, and whether that means that nobody can say. */
  cause?: unknown;
  isUnanswered: boolean;
}

/** Sends one after the other, and stops at the first that does not go through. */
export async function sendChanges(changes: readonly EventChange[], event: EventWire): Promise<Sent> {
  const partsIn = (some: readonly EventChange[]) => some.flatMap(({ parts }) => parts);
  let now = event;

  for (const [index, { send }] of changes.entries()) {
    try {
      now = await send(typeof now.revision === 'number' ? now.revision : undefined);
    } catch (cause) {
      return {
        event: now,
        saved: partsIn(changes.slice(0, index)),
        left: partsIn(changes.slice(index)),
        cause,
        isUnanswered: toWriteError(cause).isIndeterminate,
      };
    }
  }
  return { event: now, saved: partsIn(changes), left: [], isUnanswered: false };
}

// ── Who hears of it ──────────────────────────────────────────────────────────

/** `EventAudience.Limit`: the most people the server tells of one change, the first to answer first. */
export const MAX_TOLD = 500;

/**
 * Who is going, when these changes are ones that people are told about. Null when nobody is told:
 * of a draft, or of a change to anything but the date and the place.
 */
export function whoIsTold(event: EventWire, changes: readonly EventChange[]) {
  const parts = changes.flatMap((change) => change.parts);
  const [isMovedInTime, isMovedInPlace] = [parts.includes('when'), parts.includes('place')];
  const { goingCount = 0, interestedCount = 0, waitlistCount = 0 } = capacityOf(event);

  if (event.status === 'Draft' || goingCount === 0 || !(isMovedInTime || isMovedInPlace)) return null;
  return {
    going: goingCount,
    isTooMany: goingCount + interestedCount + waitlistCount > MAX_TOLD,
    isMovedInTime,
    isMovedInPlace,
  };
}
