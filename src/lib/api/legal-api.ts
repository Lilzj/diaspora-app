// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — the Terms, the Privacy Policy, and who agreed to what
//
// The server holds the words (backend #182), and the app shows them. Until
// 23 Dec 2026 the app had two sets of its own, a long one in Settings and a short
// one at sign-up, and nothing recorded which of them anybody had agreed to.
//
//   GET  /legal/documents                           which version of each applies today
//   GET  /legal/documents/{document}/{textVersion}  one version, word for word
//   GET  /privacy/agreements                        what this member agreed to, and what waits
//   POST /privacy/agreements                        agree to one version
//
// A version is the day a text applies from, and its words never change after that.
// So "2026-10-07" on a record still says years later what was on the screen.
//
// Signing up sends the versions with the account instead (`auth-api.ts`).
//
// ── `null` is an answer ──────────────────────────────────────────────────────
//
// A server from before these routes answers 404. That is known, not a failure: the
// two reads answer `null`, and what the app does then is up to it.
// ─────────────────────────────────────────────────────────────────────────────

import { isAxiosError } from 'axios';
import { apiClient } from '../transport/apiClient';

/** One version of one text. What goes with a sign-up, and what is agreed to. */
export interface LegalVersion {
  /** `terms` or `privacy`. Any other the server adds is shown and asked about like these. */
  document: string;
  /** Sent back exactly as it came. */
  version: string;
}

export interface LegalDocument extends LegalVersion {
  title: string;
  /** A calendar date: "2026-10-07". */
  appliesFrom: string;
  /** Not reviewed by a lawyer. Nobody is asked to agree to one. */
  isDraft: boolean;
}

export interface LegalSection {
  heading: string;
  /** One that starts with "• " is a line of a list. */
  paragraphs: string[];
}

export interface LegalText extends LegalDocument {
  introduction: string;
  sections: LegalSection[];
}

export interface LegalAgreement extends LegalVersion {
  title: string;
  isDraft: boolean;
  agreedAt: string;
}

export interface LegalAgreements {
  /** Latest first, earlier versions too. */
  agreed: LegalAgreement[];
  /** What to ask this member about. Empty while there are only drafts. */
  waiting: LegalDocument[];
}

function wasAnswered(cause: unknown, status: number): boolean {
  return isAxiosError(cause) && cause.response?.status === status;
}

/** Which version of each text applies today. Open to anybody: signing up needs it. */
export async function fetchLegalDocuments(): Promise<LegalDocument[] | null> {
  try {
    const response = await apiClient.get<{ data: LegalDocument[] }>('/legal/documents', { skipAuth: true });
    return response.data.data;
  } catch (cause) {
    if (wasAnswered(cause, 404)) return null;
    throw cause;
  }
}

/** One version, word for word. Earlier ones stay readable. */
export async function fetchLegalText({ document, version }: LegalVersion): Promise<LegalText> {
  const response = await apiClient.get<{ data: LegalText }>(
    `/legal/documents/${encodeURIComponent(document)}/${encodeURIComponent(version)}`,
    { skipAuth: true }
  );
  return response.data.data;
}

/** What this member agreed to, and what they are to be asked about. */
export async function fetchMyAgreements(): Promise<LegalAgreements | null> {
  try {
    const response = await apiClient.get<{ data: LegalAgreements }>('/privacy/agreements');
    return response.data.data;
  } catch (cause) {
    if (wasAnswered(cause, 404)) return null;
    throw cause;
  }
}

/**
 * Agrees to one version, and answers with what then stands. Doing it twice leaves one record.
 *
 * `null`: that version no longer applies. Ask `fetchMyAgreements` what does, not the list of
 * documents, which the phone may answer from its own cache for five minutes.
 */
export async function agreeToLegalText({ document, version }: LegalVersion): Promise<LegalAgreements | null> {
  try {
    const response = await apiClient.post<{ data: LegalAgreements }>('/privacy/agreements', { document, version });
    return response.data.data;
  } catch (cause) {
    if (wasAnswered(cause, 409)) return null;
    throw cause;
  }
}
