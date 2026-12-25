// ─────────────────────────────────────────────────────────────────────────────
// What the forms say of the draft they save: the one that registers an organisation, and the one
// that creates an event, or a series when it repeats
// ─────────────────────────────────────────────────────────────────────────────

import { router } from 'expo-router';
import { refusalReason, toWriteError, type CreatedSeries } from '@/lib/api/community-life-api';
import type { AlertOptions } from '@/providers/notification-provider';
import { isDraftGone } from './form-drafts';

const UNANSWERED = { type: 'warning', title: 'We cannot tell whether it was saved' } as const;

/** What a form says of a press that saved nothing, when the server gave no reason. */
export type NotSaved = Pick<AlertOptions, 'title' | 'message'>;

/** What to say of a press that did not save all of the form, which stays as it was filled in. */
export function draftNotSaved(
  cause: unknown,
  { isKept, hasPhotos, otherwise }: { isKept: boolean; hasPhotos: boolean; otherwise: NotSaved }
): AlertOptions {
  if (isDraftGone(cause)) {
    const goOn = 'Your details are still here, and the next save makes a new draft.';
    return {
      type: 'warning',
      title: 'This draft has been removed',
      // A photo belongs to what it was first put on. On another one only its owner would see it.
      message: hasPhotos ? `${goOn} Its photos went with it, so choose them again first.` : goOn,
    };
  }

  if (toWriteError(cause).isIndeterminate) {
    // `openDraft` looks for it first the next time.
    return { ...UNANSWERED, message: 'No answer came back. Check your connection and try again. It cannot be saved twice.' };
  }

  const words = isKept
    ? { title: 'Not saved', message: 'Your latest changes could not all be saved. Your details are still here.' }
    : otherwise;
  return { type: 'error', title: words.title, message: refusalReason(cause) ?? words.message };
}

/** Asked before the last step, because what is still to come may be nothing its page can change. */
export const saveAsSeries = (onSave: () => void): AlertOptions => ({
  type: 'question',
  title: 'Save this as a series?',
  message:
    'After that you go on with it on its page. Its kind, its first date, how often it repeats, its timezone and whether it is free cannot be changed there.',
  buttons: [
    { text: 'Keep filling in', style: 'cancel' },
    { text: 'Save the series', onPress: onSave },
  ],
});

/** `leftOverId` is the one-time event that the series takes the place of, when it may still be there. */
export function seriesCreated(created: CreatedSeries, leftOverId: string | null): AlertOptions {
  // The server's sentence for the rule, not one composed here. `RecurrenceRuleRequest` asks for
  // exactly that: the semantics live on the platform, and a sentence written beside a different set
  // of rules drifts from them. See CreatedSeries.
  const message = created.description
    ? `${created.description}. Saved as a draft — nobody else can see it yet.`
    : `Saved as a draft — nobody else can see it yet.`;

  if (!leftOverId) return { type: 'success', title: 'Series created', message };

  return {
    type: 'warning',
    title: 'Series created',
    message: `${message} The one-time event you saved before may still be there. You can remove it on its page.`,
    buttons: [
      { text: 'Close', style: 'cancel' },
      { text: 'Open that event', onPress: () => router.push(`/community-life/event/${leftOverId}`) },
    ],
  };
}

export function seriesNotCreated(cause: unknown): AlertOptions {
  if (toWriteError(cause).isIndeterminate) {
    // The server takes the same series twice, so nobody should simply press again.
    return {
      ...UNANSWERED,
      message:
        'No answer came back. Look for it among the drafts of your series before you try again, or there may be two.',
      buttons: [
        { text: 'Stay', style: 'cancel' },
        { text: 'See my series', onPress: () => router.push('/community-life/series') },
      ],
    };
  }

  return {
    type: 'error',
    title: 'Not created',
    message: refusalReason(cause) ?? 'The series could not be created. Your details are still here.',
  };
}
