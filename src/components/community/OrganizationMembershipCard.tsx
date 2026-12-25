// ─────────────────────────────────────────────────────────────────────────────
// Where the reader stands with an organisation, and what they can do about it
//
// ── Two answers, because neither is the whole of it ─────────────────────────
//
// The organisation's own answer (`viewerMembershipStatus`) mentions current
// members only. So this card's words for a request and for an invitation could
// never be drawn, and an invited person was offered "By invitation" with nothing
// to press. The caller's own list has both, and is read whenever the
// organisation says the reader is not a member.
//
// ── An invitation is answered, not joined ───────────────────────────────────
//
// "Accept" used to ask to join. The server hands back a membership that is
// already waiting exactly as it was, so accepting never did anything (22 Dec
// 2026). An invitation is answered through `/decision`, and only by the person
// invited.
//
// ── Belonging, not the paid programme ───────────────────────────────────────
//
// A priced programme with tiers and renewals is a separate thing an organisation
// may also run. Most do not, and `GET /communities/{id}/membership` answers 404
// for those, so nothing is said about a programme that could not be read.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { useSchemeColours } from '@/design-system';
import {
  useChangeMyOrganizationMembership,
  useMembershipProgramme,
  useMyOrganizationMembership,
  useOwnershipOffer,
  type OwnMembershipAct,
} from '@/hooks/community-life';
import { refusalReason } from '@/lib/api/community-life-api';
import { asOrganizationRole } from '@/lib/domain/organization-roles';
import { useNotification } from '@/providers/notification-provider';
import type { OrganizationMembershipWire, OrganizationWire } from '@/types/community-life';
import { readableDate } from './CommunityCards';

/** What the organisation's own answer says of the reader. */
export type ViewerStanding = Pick<OrganizationWire, 'viewerMembershipStatus' | 'viewerMembershipRole'>;

interface OrganizationMembershipCardProps {
  org: OrganizationWire;
  /** The reader joined, left, answered or took a request back. Resolves once the page has read the organisation again. */
  onChanged: (standing: ViewerStanding) => Promise<void>;
  /** Opens the screen an owner hands the organisation over on, and whoever they asked answers on. */
  onHandOver: () => void;
}

interface Words {
  heading: string;
  body: string;
}

/**
 * What the organisation says about joining. Null for a policy this build does not know: an unknown
 * answer is not a yes, and a Join button drawn over one would be a guess.
 */
function policyWords(org: OrganizationWire): (Words & { join?: string }) | null {
  // The door is shut, or only opens from the inside. Saying so beats a Join
  // button that is refused on every press.
  if (org.acceptsMembership === false || org.membershipPolicy === 'Closed') {
    return {
      heading: 'Not taking members',
      body: 'This organisation is not accepting new members at the moment.',
    };
  }

  switch (org.membershipPolicy) {
    case 'InviteOnly':
      return { heading: 'By invitation', body: 'Administrators invite people to this organisation.' };
    case 'RequestToJoin':
      return {
        heading: 'Ask to join',
        body: 'Anyone may ask. An administrator decides who joins.',
        join: 'Ask to join',
      };
    case 'Open':
      return {
        heading: 'Open to everyone',
        body: 'Join to see this organisation’s announcements and members-only events.',
        join: 'Join',
      };
    default:
      return null;
  }
}

/** Unanswered is not a refusal, so it does not say "try again": looking is the check. */
const LOOK_AGAIN = 'Open the page again in a moment to check.';

export function OrganizationMembershipCard({ org, onChanged, onHandOver }: OrganizationMembershipCardProps) {
  const colours = useSchemeColours();
  const { showAlert } = useNotification();
  const { programme } = useMembershipProgramme(org.organizationId);

  const isListedMember = org.viewerMembershipStatus === 'Active';
  const own = useMyOrganizationMembership(org.organizationId, !isListedMember);
  // Somebody approved since the organisation was read is a member too, and only their own list says so.
  const isMember = isListedMember || own.membership?.status === 'Active';
  const role = isListedMember ? org.viewerMembershipRole : own.membership?.role;
  // The notice about an offer can be missed, and the offer runs out. An owner reads theirs on its own
  // screen, so nothing is asked here for them.
  const { offer } = useOwnershipOffer(org.organizationId, isMember && role !== 'Owner');
  const change = useChangeMyOrganizationMembership(org.organizationId);
  const isBusy = (act: OwnMembershipAct['act']) => change.isPending && change.variables.act === act;

  /** Makes the change and tells the page. Null when it was refused or not answered, having said so. */
  const attempt = async (act: OwnMembershipAct, failure: { title: string; unanswered: string }) => {
    try {
      const membership = await change.mutateAsync(act);
      const isNowMember = membership?.status === 'Active';
      await onChanged({
        viewerMembershipStatus: isNowMember ? 'Active' : null,
        viewerMembershipRole: isNowMember ? membership.role : null,
      });
      return { membership };
    } catch (cause) {
      console.error(`Failed to ${act.act}: organisation membership`, cause);
      showAlert({
        type: 'error',
        title: failure.title,
        message: refusalReason(cause) ?? `${failure.unanswered} ${LOOK_AGAIN}`,
      });
      return null;
    }
  };

  const sayJoined = () =>
    showAlert({
      type: 'success',
      title: 'You are a member',
      message: 'You can see this organisation’s announcements and members-only events.',
    });

  const join = async () => {
    const answer = await attempt(
      { act: 'join' },
      { title: 'Not sent', unanswered: 'That could not be sent just now.' }
    );
    // **The platform decides, and it says which happened.** An open organisation admits at once
    // and the rest record a request. An invitation that arrived meanwhile comes back as one, and
    // the card now shows it.
    if (answer?.membership?.status === 'Active') sayJoined();
    if (answer?.membership?.status === 'Requested') {
      showAlert({ type: 'success', title: 'Request sent', message: 'An administrator will decide.' });
    }
  };

  const takeBack = () =>
    showAlert({
      type: 'question',
      title: 'Take back your request?',
      message: 'The administrators stop seeing it. You can ask again.',
      buttons: [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Take it back',
          onPress: async () => {
            const answer = await attempt(
              { act: 'withdraw' },
              { title: 'Not taken back', unanswered: 'That could not be completed just now.' }
            );
            if (answer) showAlert({ type: 'success', title: 'Request taken back', message: '' });
          },
        },
      ],
    });

  const accept = async (invitation: OrganizationMembershipWire) => {
    const answer = await attempt(
      { act: 'accept', membershipId: invitation.membershipId },
      { title: 'Not accepted', unanswered: 'That could not be sent just now.' }
    );
    if (answer) sayJoined();
  };

  const decline = (invitation: OrganizationMembershipWire) =>
    showAlert({
      type: 'question',
      title: 'Decline this invitation?',
      message: 'The invitation ends and you do not join.',
      buttons: [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Decline',
          onPress: async () => {
            const answer = await attempt(
              { act: 'decline', membershipId: invitation.membershipId },
              { title: 'Not declined', unanswered: 'That could not be sent just now.' }
            );
            if (answer) showAlert({ type: 'success', title: 'Invitation declined', message: '' });
          },
        },
      ],
    });

  const leave = () =>
    showAlert({
      type: 'question',
      title: 'Leave this organisation?',
      message: 'You will stop seeing its members-only announcements. You can ask to rejoin.',
      buttons: [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Leave',
          onPress: async () => {
            const answer = await attempt(
              { act: 'leave' },
              { title: 'Not done', unanswered: 'That could not be completed just now.' }
            );
            if (answer) showAlert({ type: 'success', title: 'You have left', message: '' });
          },
        },
      ],
    });

  // Outline throughout: Follow hub is the profile's one primary (VI-074).
  const frame = ({ heading, body }: Words, actions?: React.ReactNode, quote?: string | null) => (
    <Card variant="inset" padding="lg" className="mt-2">
      <Text className="text-xs font-bold text-content-strong uppercase tracking-widest">{heading}</Text>
      <Text className="text-[11px] text-content-muted font-semibold mt-1 leading-relaxed">{body}</Text>

      {quote?.trim() ? (
        <Text className="text-xs text-content-secondary font-semibold mt-2 leading-relaxed">“{quote.trim()}”</Text>
      ) : null}

      {org.membershipRequirements?.trim() ? (
        <Text className="text-[11px] text-content-secondary font-semibold mt-2 leading-relaxed">
          {org.membershipRequirements.trim()}
        </Text>
      ) : null}

      {programme ? (
        <Button
          label="See membership plans"
          variant="outline"
          accessibilityLabel="See this organisation's membership plans"
          onPress={() => router.push(`/community-life/membership/${org.organizationId}` as never)}
          className="mt-3"
        />
      ) : null}

      {actions}
    </Card>
  );

  if (isMember && role === 'Owner') {
    // **An owner cannot leave, and the platform says so** (`OwnerCannotLeave`), so a Leave button
    // here would be refused on every press.
    return frame(
      { heading: 'You run this organisation', body: 'An owner cannot leave. Hand the organisation over first.' },
      <Button label="Hand it over" variant="outline" onPress={onHandOver} className="mt-4" />
    );
  }

  if (isMember) {
    const leaveButton = (
      <Button label="Leave" variant="outline" isLoading={isBusy('leave')} onPress={leave} className="mt-4" />
    );

    if (offer?.isForYou) {
      return frame(
        {
          heading: 'You are asked to take it over',
          body: `${offer.offeredByName?.trim() || 'The owner'} would like you to own this organisation. You can answer until ${readableDate(offer.expiresAt)}.`,
        },
        <>
          <Button label="See the offer" variant="outline" onPress={onHandOver} className="mt-4" />
          {leaveButton}
        </>
      );
    }

    return frame(
      {
        heading: 'You are a member',
        body: 'You see this organisation’s announcements and members-only events.',
      },
      leaveButton
    );
  }

  if (own.isLoading) {
    return (
      <Card variant="inset" padding="lg" className="mt-2 items-center">
        <ActivityIndicator
          size="small"
          color={colours['content-muted']}
          accessibilityLabel="Loading your membership"
        />
      </Card>
    );
  }

  // Nothing about joining is offered while this is unknown: somebody holding an invitation would
  // be told that an administrator adds members.
  if (own.isUnanswered) {
    return frame(
      {
        heading: 'Membership',
        body: 'We could not check whether you have asked to join or been invited.',
      },
      <Button label="Check again" variant="outline" onPress={() => void own.refetch()} className="mt-4" />
    );
  }

  if (own.membership?.status === 'Invited') {
    const invitation = own.membership;
    return frame(
      {
        heading: 'You have been invited',
        body:
          invitation.role === 'Member'
            ? 'You have been asked to join this organisation.'
            : `You have been asked to join this organisation as ${asOrganizationRole(invitation.role)}.`,
      },
      <View className="flex-row gap-2 mt-4">
        <Button
          label="Accept"
          variant="outline"
          fullWidth={false}
          className="flex-1"
          isLoading={isBusy('accept')}
          disabled={change.isPending}
          onPress={() => void accept(invitation)}
        />
        <Button
          label="Decline"
          variant="outline"
          fullWidth={false}
          className="flex-1"
          isLoading={isBusy('decline')}
          disabled={change.isPending}
          onPress={() => decline(invitation)}
        />
      </View>,
      invitation.requestMessage
    );
  }

  if (own.membership?.status === 'Requested') {
    // Whoever is approved gets a notice, and so does whoever is declined.
    return frame(
      {
        heading: 'Request sent',
        body: 'An administrator is deciding. You will get a notice either way.',
      },
      <Button
        label="Take back request"
        variant="outline"
        isLoading={isBusy('withdraw')}
        onPress={takeBack}
        className="mt-4"
      />
    );
  }

  const policy = policyWords(org);
  if (!policy) return null;

  return frame(
    policy,
    policy.join ? (
      <Button
        label={policy.join}
        variant="outline"
        isLoading={isBusy('join')}
        onPress={() => void join()}
        className="mt-4"
      />
    ) : null
  );
}
