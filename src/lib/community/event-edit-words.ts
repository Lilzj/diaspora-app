// ─────────────────────────────────────────────────────────────────────────────
// What the form that changes an event says before it is saved, and of a press that did not save
// all of it
// ─────────────────────────────────────────────────────────────────────────────

import { editErrorMessage, toWriteError } from '@/lib/api/community-life-api';
import { MAX_TOLD, type EventChange, type EventPart, type Sent, type whoIsTold } from '@/lib/api/event-edit';
import { countNoun } from '@/lib/domain/value-words';
import { toFinancialError } from '@/lib/transport/financial-errors';
import type { AlertOptions } from '@/providers/notification-provider';

/** States in which the server refuses every change (`EnsureEditable`). */
export const LOCKED_STATUSES: Record<string, string | undefined> = {
  Cancelled: 'A cancelled event cannot be changed.',
  Completed: 'This event has already happened, so it cannot be changed.',
  Archived: 'A removed event cannot be changed.',
};

export const EVENT_IS_GONE = 'This event is not there any more.';

const NAMES: Record<EventPart | 'photos', string> = {
  when: 'the date and time',
  place: 'the place',
  title: 'the title',
  summary: 'the summary',
  description: 'the description',
  isFree: 'the price',
  contact: 'the contact details',
  categoryKey: 'the category',
  capacity: 'the number of places',
  photos: 'the photos',
};

function named(parts: EventChange['parts']): string {
  const names = parts.map((part) => NAMES[part]);
  // "The date and time, and the place": the comma says where the first of them ends.
  const and = names.some((name) => name.includes(' and ')) ? ', and ' : ' and ';
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}`;
}

/** Asked before people are told. A press on the button is what tells them, so it says so. */
export function askToTell(
  { going, isTooMany, isMovedInTime, isMovedInPlace }: NonNullable<ReturnType<typeof whoIsTold>>,
  onSave: () => void
): AlertOptions {
  const what = !isMovedInTime ? 'place' : isMovedInPlace ? 'date, time and place' : 'date and time';
  const who = `${going} ${countNoun(going, 'person is', 'people are')} going`;
  const told = isTooMany ? `The first ${MAX_TOLD} people who answered` : 'They';
  return {
    type: 'question',
    title: `Save the new ${what}?`,
    message: `${who}, and they keep their ${countNoun(going, 'place')}. ${told} will be told that the event has changed, and have to open it to see how. Nobody is told twice within an hour.`,
    buttons: [
      { text: 'Not yet', style: 'cancel' },
      { text: 'Save and tell them', onPress: onSave },
    ],
  };
}

const notSaved = (message: string): AlertOptions => ({ type: 'error', title: 'Not saved', message });

/** The event is read again before anything is sent. This is for when it cannot be. */
export function notReadAgain(cause: unknown): AlertOptions {
  const { httpStatus, message } = toFinancialError(cause);
  if (httpStatus === 404) return notSaved(EVENT_IS_GONE);
  const why = httpStatus === undefined ? 'Check your connection and try again.' : message;
  return notSaved(`${why} What you filled in is still here.`);
}

/** For when it was called off or removed after the form was opened. Null when it can be changed. */
export function lockedMeanwhile(status = ''): AlertOptions | null {
  const why = LOCKED_STATUSES[status];
  return why ? notSaved(why) : null;
}

/** Somebody else has changed it. The form shows theirs, but where something was typed for the same thing. */
export function changedMeanwhile({ taken, kept }: { taken: EventPart[]; kept: EventPart[] }): AlertOptions {
  const changed = `Somebody changed ${named([...taken, ...kept])} after you opened this form`;
  return {
    type: 'warning',
    title: 'This event has changed',
    message:
      kept.length > 0
        ? `${changed}. What you filled in for ${named(kept)} is still here, and replaces theirs when you save again. Nothing was saved yet.`
        : `${changed}, which now shows the change. Nothing was saved yet. Look it over, and save again.`,
  };
}

/** What came of a save that did not go through to the end. */
export function notAllSaved({ saved, left, cause, isUnanswered }: Sent): AlertOptions {
  const isPartly = saved.length > 0;

  if (isUnanswered) {
    return {
      type: 'warning',
      title: `We cannot tell whether ${isPartly ? 'all of it' : 'it'} was saved`,
      message: `${isPartly ? `Saved: ${named(saved)}. No answer came back about the rest.` : 'No answer came back.'} Check your connection and save again. It cannot be saved twice.`,
    };
  }

  const isOutdated = toWriteError(cause).code === 'community-life.revision.conflict';
  const why = isOutdated
    ? 'The event was changed while you were saving. Save again to see what it says now.'
    : editErrorMessage(cause);
  if (!isPartly) return notSaved(why);

  return {
    type: 'error',
    title: 'Not everything was saved',
    message: `Saved: ${named(saved)}. Not saved: ${named(left)}. ${why}${isOutdated ? '' : ' Save again to send the rest.'}`,
  };
}
