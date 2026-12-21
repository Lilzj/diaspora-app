// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — subject rights
//
// The two things a member can do to their own account: take their data out,
// and leave.
//
// Every route below was read from `Diaspora.Api/Identity/Controllers/PrivacyController.cs`
// and confirmed against the published contract, not inferred from a screen:
//
//   GET  /privacy/export             -> PersonalDataExport
//   GET  /privacy/deletion/preview   -> AccountDeletionPreview
//   POST /privacy/deletion           -> AccountDeletionSchedule
//
// ── Leaving takes a wait (backend #136, 21 Dec 2026) ─────────────────────────
//
// Asking for the account to be deleted no longer erases it. The server hides
// the account at once, ends every session (this device's too), and erases the
// account when the wait ends: thirty days unless the deployment says otherwise.
// Signing in before then cancels the deletion, and that sign-in says so
// (`AuthenticationResult.deletionCancelled`).
//
// So the POST answers with a schedule, not a receipt. Until 21 Dec 2026 it
// erased on the spot and answered with what each module had erased; now
// nothing is erased when it answers, and it says when the erasure will be.
//
// It is refused while something has to be settled first: money the member
// could still take out, or a group other members belong to. The preview lists
// them before the member types anything (`canRequest`, `blockers`), and a
// request made anyway is refused with 409 and the same list.
//
// ── Why deletion asks for the password ───────────────────────────────────────
//
// The server requires it, and the reason is worth carrying into the client's
// copy rather than presenting as a hoop: a bearer token sitting on an unlocked
// phone is enough to reach this endpoint. It is not enough to use it. Five
// passwords in fifteen minutes are all it allows; the sixth is answered 429
// with a `Retry-After`.
// ─────────────────────────────────────────────────────────────────────────────

import { isAxiosError } from 'axios';
import type { ToastOptions } from '@/providers/notification-provider';
import type { AuthenticationResult } from '@/types/auth';
import { apiClient } from '../transport/apiClient';
import { parseRetryAfter } from '../integrations/errors';

/** What a module did with a member's data, or would do. */
export type ErasureOutcome = 'Deleted' | 'Anonymized' | 'NothingHeld' | 'Retained';

export interface ErasureResult {
  module: string;
  dataSet: string;
  outcome: ErasureOutcome;
  recordsAffected: number;
  /** Populated when the outcome is `Retained`, and only then. */
  reason: string | null;
}

export interface AccountErasureReceipt {
  userId: string;
  completedAt: string | null;
  isPreview: boolean;
  results: ErasureResult[];
  /**
   * Modules that hold data and have no erasure provider — that is, the ones that
   * could not be asked.
   *
   * Rendered rather than hidden. A receipt listing only what was erased reads as a
   * complete one, and this is the difference between "Diaspora erased everything"
   * and "Diaspora erased everything it can currently reach".
   */
  modulesWithoutErasureProvider: string[];
  /** Modules whose erasure threw. Empty is the expected case. */
  failures: string[];
  isComplete: boolean;
}

/** What has to be settled before an account can be deleted. Serialised by name. */
export type AccountDeletionBlockerKind =
  | 'WalletBalance'
  | 'PendingWithdrawal'
  | 'PendingRefund'
  | 'CampaignHoldingDonations'
  | 'OwnsCommunityWithMembers'
  | 'OwnsOrganizationWithMembers'
  | 'OwnsEmployerWithMembers'
  | 'ProgrammeHasMembers'
  /** A part of the platform could not be asked, so the deletion waits rather than going ahead unchecked. */
  | 'CheckUnavailable';

/** One thing that stops the account being deleted. */
export interface AccountDeletionBlocker {
  /** The module that found it, as the module registry names it. */
  module: string;
  kind: AccountDeletionBlockerKind;
  /**
   * A complete sentence for the member, saying what it is and what to do:
   * "Your GBP wallet holds 25.00 GBP. Withdraw or spend it first." Drawn as it is.
   */
  description: string;
  /** The wallet, withdrawal, fundraiser or group it is about, when there is one. */
  subjectId: string | null;
  subjectName: string | null;
  /** In the currency's major units, when it is about money. */
  amount: number | null;
  currency: string | null;
}

/**
 * What deleting the account would do, how long the wait is, and what must be
 * settled first. The receipt's fields keep their names, at the top level,
 * because the app already installed reads this route as a receipt.
 */
export interface AccountDeletionPreview extends AccountErasureReceipt {
  /** Whether a request now would be accepted: nothing needs settling first. */
  canRequest: boolean;
  /** How long the account waits, hidden, before it is erased. */
  waitDays: number;
  /** When the account would be erased if it were asked for now. */
  wouldBeDeletedOn: string;
  /** What must be settled first. Empty when `canRequest` is true. */
  blockers: AccountDeletionBlocker[];
}

/** A deletion the member asked for, and when it takes effect. */
export interface AccountDeletionSchedule {
  requestedAt: string;
  /** When the account is erased, unless the member signs in before then. */
  scheduledFor: string;
  waitDays: number;
  /** "Your account will be deleted on 20 Jan 2027. Sign in before then to cancel." */
  message: string;
  /**
   * Always empty: nothing is erased when the deletion is asked for. The server
   * sends both lists only so the app already installed, which drew a receipt
   * after this call, does not fail to draw. Nothing here reads them.
   */
  results?: ErasureResult[] | null;
  failures?: string[] | null;
}

export interface ExportSection {
  module: string;
  dataSet: string;
  records: Record<string, unknown>[];
}

export interface PersonalDataExport {
  userId: string;
  generatedAt: string;
  sections: ExportSection[];
  /** The modules absent from this export. Shown for the same reason as above. */
  modulesWithoutExportProvider: string[];
}

/** Everything the platform holds that the member gave it. */
export async function exportMyData(): Promise<PersonalDataExport> {
  const response = await apiClient.get<{ data: PersonalDataExport }>('/privacy/export');
  return response.data.data;
}

/** What deleting this account would do, and what must be settled first. Changes nothing. */
export async function previewAccountDeletion(): Promise<AccountDeletionPreview> {
  const response = await apiClient.get<{ data: AccountDeletionPreview }>('/privacy/deletion/preview');
  return response.data.data;
}

/** The literal word the server requires. Exported so the screen and the call cannot disagree. */
export const DELETION_CONFIRMATION = 'DELETE';

// ── Refusals ─────────────────────────────────────────────────────────────────

/** Why a deletion request was not accepted, in the terms the screen speaks. */
export type AccountDeletionRefusal =
  /** 409 `Identity.Account.DeletionBlocked`: something must be settled first. `blockers` says what. */
  | 'blocked'
  /** 429 `Identity.Account.DeletionAttemptsExceeded`: `retryAfterSeconds` says how long to wait. */
  | 'rateLimited'
  /** 401 `Identity.User.InvalidCredentials`: the password is not right. */
  | 'wrongPassword'
  /** 400 `Identity.Account.DeletionNotConfirmed`: the confirmation word was not typed. */
  | 'notConfirmed'
  /** No answer arrived, so the request may have been accepted. Not a refusal at all. */
  | 'unanswered'
  /** Anything else. */
  | 'other';

/** A deletion request the server did not accept, or did not answer. */
export class AccountDeletionError extends Error {
  readonly refusal: AccountDeletionRefusal;
  /** What must be settled first. Only a `blocked` refusal carries any. */
  readonly blockers: AccountDeletionBlocker[];
  /** How long to wait, from the `Retry-After` header. Only on `rateLimited`, and only when the server said. */
  readonly retryAfterSeconds: number | null;

  constructor(
    refusal: AccountDeletionRefusal,
    options: { message?: string; blockers?: AccountDeletionBlocker[]; retryAfterSeconds?: number | null } = {}
  ) {
    super(options.message ?? 'The deletion was not accepted.');
    this.name = 'AccountDeletionError';
    this.refusal = refusal;
    this.blockers = options.blockers ?? [];
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }
}

export function isAccountDeletionError(error: unknown): error is AccountDeletionError {
  return error instanceof AccountDeletionError;
}

function problemCode(payload: unknown): string {
  const code = payload && typeof payload === 'object' ? (payload as { code?: unknown }).code : undefined;
  return typeof code === 'string' ? code : '';
}

function problemDetail(payload: unknown): string | undefined {
  const detail = payload && typeof payload === 'object' ? (payload as { detail?: unknown }).detail : undefined;
  return typeof detail === 'string' && detail.trim() !== '' ? detail : undefined;
}

/**
 * The problem's `blockers` member, keeping each entry that has a sentence to show.
 * Read defensively: it arrives as an extension of a problem document, which no type
 * describes, and a blocker without a description is nothing the member can act on.
 */
function blockersIn(payload: unknown): AccountDeletionBlocker[] {
  const list = payload && typeof payload === 'object' ? (payload as { blockers?: unknown }).blockers : undefined;
  if (!Array.isArray(list)) return [];

  return list.flatMap((entry): AccountDeletionBlocker[] => {
    if (!entry || typeof entry !== 'object') return [];
    const blocker = entry as Partial<Record<keyof AccountDeletionBlocker, unknown>>;
    if (typeof blocker.description !== 'string' || blocker.description.trim() === '') return [];

    return [
      {
        module: typeof blocker.module === 'string' ? blocker.module : '',
        kind: blocker.kind as AccountDeletionBlockerKind,
        description: blocker.description,
        subjectId: typeof blocker.subjectId === 'string' ? blocker.subjectId : null,
        subjectName: typeof blocker.subjectName === 'string' ? blocker.subjectName : null,
        amount: typeof blocker.amount === 'number' ? blocker.amount : null,
        currency: typeof blocker.currency === 'string' ? blocker.currency : null,
      },
    ];
  });
}

/**
 * A 401 about the session rather than the password. The platform's own refusal of
 * a token is `Platform.Auth.*`; a wrong password is `Identity.User.InvalidCredentials`,
 * and a 401 with no code at all is read as the password, as this screen always has.
 */
function isSessionRefused(cause: unknown): boolean {
  return (
    isAxiosError(cause) &&
    cause.response?.status === 401 &&
    /^platform\.auth\./i.test(problemCode(cause.response.data))
  );
}

function toAccountDeletionError(cause: unknown): AccountDeletionError {
  if (!isAxiosError(cause)) return new AccountDeletionError('other');

  // Unanswered is not no: the request may have reached the server, and then the
  // account is already waiting to be deleted and every session is ended.
  if (!cause.response) return new AccountDeletionError('unanswered');

  const { status, data, headers } = cause.response;
  const code = problemCode(data).toLowerCase();
  const detail = problemDetail(data);

  if (status === 409 && (code.endsWith('deletionblocked') || blockersIn(data).length > 0)) {
    return new AccountDeletionError('blocked', {
      message: detail ?? 'Some things have to be settled before this account can be deleted.',
      blockers: blockersIn(data),
    });
  }

  if (status === 429) {
    const fromBody = (data as { retryAfter?: unknown } | undefined)?.retryAfter;
    return new AccountDeletionError('rateLimited', {
      message: detail ?? 'Too many attempts.',
      retryAfterSeconds:
        parseRetryAfter(headers?.['retry-after']) ?? (typeof fromBody === 'number' ? fromBody : null),
    });
  }

  if (status === 401 && !isSessionRefused(cause)) {
    return new AccountDeletionError('wrongPassword', { message: detail });
  }

  if (status === 400 && code.endsWith('deletionnotconfirmed')) {
    return new AccountDeletionError('notConfirmed', { message: detail });
  }

  return new AccountDeletionError('other', { message: detail });
}

/**
 * Asks for the account to be deleted. Resolves with when it will be: the account is
 * hidden and signed out everywhere at once, and erased when the wait ends unless the
 * member signs in first. Rejects with an {@link AccountDeletionError}.
 *
 * ── Why the transport's 401 retry is held back ──────────────────────────────
 *
 * The transport answers a 401 by refreshing the token and sending the request
 * again, because a 401 usually means the token lapsed. Here it usually means the
 * password is wrong, and the request carries the password: retried, one wrong
 * password was sent twice and spent two of the five attempts the server allows
 * in fifteen minutes, so the third wrong one was already "too many". The token is
 * refreshed before the request goes out in any case. Only when the server refuses
 * the session itself is the request sent again the ordinary way, so the transport
 * can renew the session or end it, as it does everywhere else.
 */
export async function deleteMyAccount(
  currentPassword: string,
  confirmation: string,
): Promise<AccountDeletionSchedule> {
  const body = { currentPassword, confirmation };

  try {
    const response = await apiClient.post<{ data: AccountDeletionSchedule }>('/privacy/deletion', body, {
      skipAuthRetry: true,
    });
    return response.data.data;
  } catch (cause) {
    if (!isSessionRefused(cause)) throw toAccountDeletionError(cause);
  }

  try {
    const response = await apiClient.post<{ data: AccountDeletionSchedule }>('/privacy/deletion', body);
    return response.data.data;
  } catch (cause) {
    throw toAccountDeletionError(cause);
  }
}

/**
 * What a sign-in that cancelled a waiting deletion says, once: the server's sentence
 * under a title. Null for every other sign-in, which is every sign-in but that one.
 *
 * Shared by the two screens that sign a member in, the password and the code that
 * confirms a phone, so the two cannot say different things. A toast rather than
 * anything on the sign-in screen, because both move on at once and the toast stays
 * over the screen the member lands on.
 */
export function deletionCancelledToast(
  result: Pick<AuthenticationResult, 'deletionCancelled'>,
): ToastOptions | null {
  const cancelled = result.deletionCancelled;
  if (!cancelled) return null;

  return {
    type: 'success',
    title: 'Account deletion cancelled',
    message: cancelled.message?.trim() || 'Welcome back. Your account will not be deleted.',
    // As long as the app's other arrivals stay up: it is read across the move to the first screen.
    duration: 5000,
  };
}

/**
 * A human summary of one line of a receipt.
 *
 * The outcome names are the server's enum and are not phrasing anybody should read.
 * `Anonymized` in particular needs saying out loud: the record survives, the person
 * in it does not, and a member who is told only "erased" would be surprised to find
 * their old messages still in somebody else's thread.
 */
export function describeErasureResult(result: ErasureResult): string {
  switch (result.outcome) {
    case 'Deleted':
      return result.recordsAffected === 0
        ? `${result.dataSet} — nothing to remove`
        : `${result.dataSet} — ${result.recordsAffected} removed`;
    case 'Anonymized':
      return `${result.dataSet} — kept, with everything identifying you removed`;
    case 'NothingHeld':
      return `${result.dataSet} — nothing held`;
    case 'Retained':
      return `${result.dataSet} — kept${result.reason ? `: ${result.reason}` : ''}`;
    default:
      return result.dataSet;
  }
}
