// ─────────────────────────────────────────────────────────────────────────────
// "No communities" is an answer, and only the membership read can give it.
//
// `useCommunityContext` reads its membership set as empty whenever the read has
// not answered, so `hasNoCommunities` is true while the read is held offline and
// after it fails. Home then invited the member to choose their communities, and
// Community settings said they had not chosen any, to members who had
// (held-reads audit, 7 Dec 2026). The context is shared by nearly every screen,
// so this narrows it for the two that make the claim, and says what could not be
// loaded in its place.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { useCommunityContext, useMembershipSet, type CommunityContextValue } from '@/hooks/communities';
import { CommunityUnavailablePanel } from './CommunityStatePanels';

export interface AnsweredCommunityContext extends CommunityContextValue {
  /** The membership read is in flight or held offline, with nothing to show yet. */
  isMembershipWaiting: boolean;
  /** The membership read failed, with nothing to show. */
  isMembershipFailed: boolean;
  /** Asks for the membership set again. */
  retryMembership: () => void;
}

/**
 * The community context, with `hasNoCommunities` true only once the membership
 * read has answered with none. Signed out nothing is asked, and the invitation
 * stands as it always has.
 */
export function useAnsweredCommunityContext(): AnsweredCommunityContext {
  const context = useCommunityContext();
  // The cache entry the context reads, so this asks for nothing more.
  const membership = useMembershipSet();
  const unread = membership.data === undefined;
  const isMembershipWaiting = unread && membership.isPending && membership.fetchStatus !== 'idle';
  const isMembershipFailed = unread && membership.isError;

  return {
    ...context,
    hasNoCommunities: context.hasNoCommunities && !isMembershipWaiting && !isMembershipFailed,
    isMembershipWaiting,
    isMembershipFailed,
    retryMembership: () => void membership.refetch(),
  };
}

/** Where the member's communities would be: they could not be loaded, and a way to ask again. */
export function CommunitiesNotLoaded({ onRetry }: { onRetry: () => void }) {
  return <CommunityUnavailablePanel reason="error" subject="your communities" compact onAction={onRetry} />;
}
