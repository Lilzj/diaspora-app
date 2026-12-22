// Private links that invite one person into an organisation, added 22 Dec 2026.
//
// An administrator makes a link and sends it themselves. Whoever opens it first is invited as an
// ordinary member, and accepts or declines on the organisation's page like anybody else who is.

import { apiClient } from '../transport/apiClient';
import { toFinancialError } from '../transport/financial-errors';
import { toWriteError } from './community-life-api';
import type { OrganizationMembershipWire } from '@/types/community-life';

const ROOT = '/community-life';

/** A link nobody has opened yet, as the organisation's administrators see it. */
export interface InvitationLinkWire {
  linkId: string;
  organizationId: string;
  /** What the administrator who made it called it. Whoever opens it is not told. */
  label?: string | null;
  createdAt: string;
  /** Null for somebody who cannot be named. */
  createdByName?: string | null;
  expiresAt: string;
}

/** A link that was just made: the one answer that holds its code, which the server does not keep. */
export interface NewInvitationLinkWire extends InvitationLinkWire {
  code: string;
}

/** A write, whose refusal carries the server's own reason (`refusalReason`). */
async function sent<T>(request: Promise<{ data?: { data: T } }>): Promise<T> {
  try {
    return (await request).data?.data as T;
  } catch (cause) {
    throw toWriteError(cause);
  }
}

/** The links that could still be opened, newest first. For the organisation's administrators. */
export async function fetchInvitationLinks(organizationId: string): Promise<InvitationLinkWire[]> {
  try {
    const response = await apiClient.get<{ data: { items: InvitationLinkWire[] } }>(
      `${ROOT}/organizations/${encodeURIComponent(organizationId)}/invitation-links`
    );
    return response.data.data.items;
  } catch (cause) {
    throw toFinancialError(cause, 'read');
  }
}

export function makeInvitationLink(params: {
  organizationId: string;
  label?: string;
}): Promise<NewInvitationLinkWire> {
  return sent(
    apiClient.post<{ data: NewInvitationLinkWire }>(
      `${ROOT}/organizations/${encodeURIComponent(params.organizationId)}/invitation-links`,
      { label: params.label?.trim() || undefined }
    )
  );
}

export function cancelInvitationLink(params: {
  organizationId: string;
  linkId: string;
}): Promise<InvitationLinkWire> {
  return sent(
    apiClient.delete<{ data: InvitationLinkWire }>(
      `${ROOT}/organizations/${encodeURIComponent(params.organizationId)}/invitation-links/${encodeURIComponent(params.linkId)}`
    )
  );
}

/**
 * Opens a link the caller was sent, and answers with their membership.
 *
 * `Invited`, for them to accept or decline. `Active` when there was nothing left to ask: they had
 * already asked to join, or belong already. Opening the same link again answers the same.
 */
export function openInvitationLink(code: string): Promise<OrganizationMembershipWire> {
  // In the body, not the address: addresses are written to logs.
  return sent(
    apiClient.post<{ data: OrganizationMembershipWire }>(`${ROOT}/invitation-links/open`, { code })
  );
}

/** Takes back an invitation that somebody opened and has not answered. */
export function withdrawInvitation(params: {
  organizationId: string;
  membershipId: string;
}): Promise<OrganizationMembershipWire> {
  return sent(
    apiClient.delete<{ data: OrganizationMembershipWire }>(
      `${ROOT}/organizations/${encodeURIComponent(params.organizationId)}/members/${encodeURIComponent(params.membershipId)}/invitation`
    )
  );
}
