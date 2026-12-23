// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — one automation, however often it is saved (23 Dec 2026)
//
// "Save and turn on" used to save a draft and then turn it on. When only the
// second failed, the builder stayed open and nothing remembered the draft, so
// the next press saved another one.
//
// It is one request now. The platform checks the role, the rule and the limit
// before it saves anything, so its refusal means that nothing was saved.
//
// ── An answer that never came ────────────────────────────────────────────────
//
// That leaves the save whose reply was lost. It may have been made, and only the
// platform knows. Sending the same request again, with the same key, is how to
// find out: the platform returns the automation that key made, or makes it now.
// It does not look at the rest of the request, so a key has to stand for one
// request and no other. It used to be made from the owner, the trigger and the
// name, and a member who changed a condition and pressed again was given the
// first automation back without the change.
//
// So a press after a lost reply sends that request again, and
//
//   * when nothing has changed since, that is the save;
//   * when something has, what it made is deleted, and what the member has now
//     is saved with a key of its own.
// ─────────────────────────────────────────────────────────────────────────────

import type { AutomationDefinition, AutomationDraft } from '@/types/automation';
import {
  acquireIdempotencyKey,
  releaseIdempotencyKey,
  type OperationScope,
} from '@/lib/domain/idempotency';
import { isOnlineNow } from '@/lib/platform/connectivity';
import { createAutomation, createBody, deleteAutomation } from './certified-client';
import {
  AutomationError,
  isAutomationError,
  offlineError,
  refusesOnlyTurningOn,
  toAutomationError,
  type AutomationBlame,
} from './errors';

/** A save as it was sent. The platform may have made it, and has not confirmed it. */
export interface UnconfirmedSave {
  draft: AutomationDraft;
  /** Whether it was to be on from the start. */
  turnOn: boolean;
  key: string;
}

/** What to tell a member whose automation was not saved, or may have been. */
export interface SaveProblem {
  message: string;
  hint: string | null;
  blame: AutomationBlame;
  /** Only turning it on was refused. The platform would keep it as a draft. */
  draftWouldSave: boolean;
}

export type SaveAttempt =
  | { saved: AutomationDefinition; problem: null; unconfirmed: null }
  /** `unconfirmed` goes back in with the next press. */
  | { saved: null; problem: SaveProblem; unconfirmed: UnconfirmedSave | null };

/**
 * Saves the draft, on from the start when `turnOn`, and never beside an earlier
 * try of the same builder. Only one at a time: two in flight with one key can
 * become two automations.
 */
export async function saveOnce(
  draft: AutomationDraft,
  turnOn: boolean,
  earlier: UnconfirmedSave | null
): Promise<SaveAttempt> {
  let content: string | null = null;
  let unconfirmed = earlier;
  let sending: UnconfirmedSave | null = null;

  try {
    content = contentOf(draft);
    if (!isOnlineNow()) throw offlineError('Saving this');

    if (unconfirmed && (unconfirmed.turnOn !== turnOn || contentOf(unconfirmed.draft) !== content)) {
      await takeBack(unconfirmed);
      unconfirmed = null;
    }

    sending = unconfirmed ?? { draft, turnOn, key: await acquireIdempotencyKey(operationOf(draft, turnOn)) };
    const answer = await send(sending);
    await releaseIdempotencyKey(operationOf(draft, turnOn));

    return isAutomationError(answer)
      ? { saved: null, problem: refusedProblem(answer, turnOn), unconfirmed: null }
      : { saved: answer, problem: null, unconfirmed: null };
  } catch (cause) {
    const error = toAutomationError(cause, { mutating: true });
    if (sending && error.isIndeterminate) unconfirmed = sending;

    return {
      saved: null,
      problem: unconfirmed
        ? unconfirmedProblem(error, unconfirmed.turnOn, contentOf(unconfirmed.draft) !== content)
        : refusedProblem(error, turnOn),
      unconfirmed,
    };
  }
}

/**
 * The automation this save made, now or before, or the platform's refusal, which
 * says that it made none. Throws when the answer leaves that open.
 *
 * The platform looks the key up before it checks anything, so a refusal of its
 * own (`automation.…`) comes only when there was nothing under it. Any other,
 * such as too many requests, is given on the way there.
 */
async function send(save: UnconfirmedSave): Promise<AutomationDefinition | AutomationError> {
  try {
    return await createAutomation(save.draft, save.key, save.turnOn);
  } catch (cause) {
    const error = toAutomationError(cause, { mutating: true });
    if (error.code?.startsWith('automation.')) return error;
    throw error;
  }
}

async function takeBack(save: UnconfirmedSave): Promise<void> {
  const made = await send(save);
  if (!isAutomationError(made)) await deleteAutomation(made.id);
  await releaseIdempotencyKey(operationOf(save.draft, save.turnOn));
}

/** Everything that is sent of a draft, as text. */
const contentOf = (draft: AutomationDraft): string => JSON.stringify(createBody(draft, false));

function operationOf(draft: AutomationDraft, turnOn: boolean): OperationScope {
  return {
    operation: 'automation',
    subject: `${draft.scope.ownerKind}:${draft.scope.ownerId}:${draft.trigger?.key ?? 'none'}`,
    discriminator: `${turnOn ? 'on' : 'draft'}:${fingerprint(contentOf(draft))}`,
  };
}

/**
 * Tells one draft from another without writing it down. Keys are kept on the
 * phone, and an automation can say what somebody earns or where they live.
 * (FNV-1a.)
 */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

/** Never sent, for want of a connection. Lost on the way, the same failure is indeterminate. */
const wasNotSent = (error: AutomationError): boolean =>
  error.kind === 'backendUnavailable' && !error.isIndeterminate;

function refusedProblem(error: AutomationError, turnOn: boolean): SaveProblem {
  const { message, recoveryHint, blame } = error;
  // It says so itself.
  if (wasNotSent(error)) return { message, hint: recoveryHint, blame, draftWouldSave: false };

  const draftWouldSave = turnOn && refusesOnlyTurningOn(error);
  return {
    message,
    hint: [
      'Nothing was saved.',
      recoveryHint,
      draftWouldSave ? 'Until then, you can keep it as a draft.' : null,
    ]
      .filter(Boolean)
      .join(' '),
    blame,
    draftWouldSave,
  };
}

/** `error` is what became of the last press, which may not have been about the save itself. */
function unconfirmedProblem(error: AutomationError, turnedOn: boolean, hasChanged: boolean): SaveProblem {
  const reason = error.isIndeterminate
    ? 'Diaspora did not confirm it.'
    : [error.message, error.recoveryHint].filter(Boolean).join(' ');

  return {
    message: `This may already be saved${turnedOn ? ' and turned on' : ''}${hasChanged ? ', without your changes' : ''}.`,
    // Not that they are offline: this is still there to read when they no longer are.
    hint: wasNotSent(error)
      ? 'Save it again when you are back online: you will not get a second one.'
      : `${reason} Save it again to be sure: you will not get a second one.`,
    blame: 'transient',
    draftWouldSave: false,
  };
}
