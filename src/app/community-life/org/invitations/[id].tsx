// ─────────────────────────────────────────────────────────────────────────────
// Inviting people into an organisation, each with a private link
//
// Added 22 Dec 2026. The server could invite somebody only by their identifier,
// and nobody can look one up: letting people be searched for by name, phone or
// email is a question of privacy, and the owner chose this instead. The
// administrator makes a link and sends it to the person themselves.
//
// ── Two lists, because a link has two lives ─────────────────────────────────
//
// Until somebody opens it, it is a link: the server knows only what the
// administrator called it. Whoever opens it is invited, by name, until they
// accept or decline on the organisation's page. Either can be taken back here.
//
// ── A link is shown once ────────────────────────────────────────────────────
//
// The server does not keep its code, so neither list can show it again. One that
// was lost is cancelled, and another one made.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Share, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Input } from '@/components/Input';
import { ListState } from '@/components/ListState';
import { Card, CommunityScreen, SecondaryButton } from '@/components/community';
import { Gutter } from '@/components/layout/gutter';
import { useSchemeColours } from '@/design-system';
import {
  useInvitationLinks,
  useMakeInvitationLink,
  useOrganizationName,
  useOrganizationRoster,
  useTakeBackInvitation,
} from '@/hooks/community-life';
import { refusalReason } from '@/lib/api/community-life-api';
import { nameOrNeutral } from '@/lib/api/community-programme-api';
import type { NewInvitationLinkWire } from '@/lib/api/organization-invitations';
import { dateWords, relativeWords } from '@/lib/domain/date-words';
import { invitationLink } from '@/lib/platform/app-links';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';

/** The longest name for a link the server takes (`OrganizationInvitationLink.MaxLabelLength`). */
const MAX_LABEL = 100;

/** In this screen's words. `forbidden` offers verification, which opens nothing here. */
const REFUSED = new FinancialError({
  kind: 'refused',
  httpStatus: 403,
  message: 'You can’t invite people to this organisation',
  hint: 'Its owner and administrators can.',
  isRetryable: false,
  isTerminal: true,
  isIndeterminate: false,
});

/** A link nobody has opened, or somebody who opened one and has not answered. */
interface Invitation {
  kind: 'link' | 'person';
  /** The link's identifier, or the membership's. */
  id: string;
  title: string;
  detail: string;
  /** Who or what it is, in the question asked before it is cancelled. */
  named: string;
  /** Above the first of each list. */
  heading: string | null;
}

const KINDS: Record<Invitation['kind'], { icon: IconName; act: string; outcome: string; done: string }> = {
  link: {
    icon: 'link-outline',
    act: 'Cancel link',
    outcome: 'Whoever has it cannot use it any more.',
    done: 'Link cancelled',
  },
  person: {
    icon: 'person-outline',
    act: 'Cancel invitation',
    outcome: 'They cannot join with it any more. Diaspora does not tell them.',
    done: 'Invitation cancelled',
  },
};

export default function OrganizationInvitationsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colours = useSchemeColours();
  const { showAlert, showToast } = useNotification();

  const { links, ...linkList } = useInvitationLinks(id);
  const { memberships: invited, ...invitedList } = useOrganizationRoster(id, { status: 'Invited' });
  const name = useOrganizationName(id);

  const [label, setLabel] = useState('');
  const [made, setMade] = useState<NewInvitationLinkWire | null>(null);
  const { mutateAsync: makeLink, isPending: isMaking } = useMakeInvitationLink(id);
  const { mutateAsync: takeBack, isPending: isTakingBack, variables: takenBack } = useTakeBackInvitation(id);
  const takingBackId = isTakingBack ? takenBack.id : null;

  // Lists already read stay on the screen when reading them again fails.
  const error = (linkList.isRead ? null : linkList.error) ?? (invitedList.isRead ? null : invitedList.error);
  const readAgain = () => {
    void linkList.refetch();
    void invitedList.refetch();
  };

  const make = async () => {
    try {
      setMade(await makeLink(label));
      setLabel('');
    } catch (cause) {
      showAlert({
        type: 'error',
        title: 'No link to share',
        message:
          refusalReason(cause) ??
          'Diaspora did not answer. If there is a new link in the list below, cancel it and make another: it cannot be shown again.',
      });
    }
  };

  const share = async (link: NewInvitationLinkWire) => {
    try {
      await Share.share({
        message: `You are invited to join ${name ?? 'an organisation'} on Diaspora: ${invitationLink(link.code)}`,
      });
    } catch {
      // The link is on the screen, to be copied by hand.
    }
  };

  const cancel = useCallback(
    async (invitation: Invitation) => {
      try {
        await takeBack({ kind: invitation.kind, id: invitation.id });
        setMade((current) => (current?.linkId === invitation.id ? null : current));
        showToast({ type: 'success', title: KINDS[invitation.kind].done });
      } catch (cause) {
        showAlert({
          type: 'error',
          title: 'Not cancelled',
          message:
            refusalReason(cause) ?? 'That could not be sent just now. If it is still in this list, try again.',
        });
      }
    },
    [takeBack, showAlert, showToast]
  );

  const askToCancel = useCallback(
    (invitation: Invitation) => {
      const { act, outcome } = KINDS[invitation.kind];
      showAlert({
        type: 'warning',
        title: `Cancel ${invitation.named}?`,
        message: outcome,
        buttons: [
          { text: 'Keep it', style: 'cancel' },
          { text: act, style: 'destructive', onPress: () => void cancel(invitation) },
        ],
      });
    },
    [cancel, showAlert]
  );

  const invitations = useMemo<Invitation[]>(
    () => [
      ...links.map((link, index): Invitation => {
        const maker = link.createdByName ? ` by ${link.createdByName}` : '';
        return {
          kind: 'link',
          id: link.linkId,
          title: link.label ?? 'A link with no name',
          detail: `Made ${relativeWords(link.createdAt, { inSentence: true })}${maker}, ends ${dateWords(link.expiresAt)}`,
          named: link.label ? `the link for ${link.label}` : 'this link',
          heading: index === 0 ? 'Not opened yet' : null,
        };
      }),
      ...invited.map((person, index): Invitation => ({
        kind: 'person',
        id: person.membershipId,
        title: nameOrNeutral(person.displayName),
        detail: `Invited ${relativeWords(person.requestedAt, { inSentence: true })}`,
        named: person.displayName ? `the invitation for ${person.displayName}` : 'this invitation',
        heading: index === 0 ? 'Opened, and not answered yet' : null,
      })),
    ],
    [links, invited]
  );

  const renderInvitation = useCallback(
    ({ item: invitation }: ListRenderItemInfo<Invitation>) => {
      const { icon, act } = KINDS[invitation.kind];
      return (
        <Gutter className="mb-3">
          {invitation.heading ? (
            <Text accessibilityRole="header" className="text-sm font-bold text-content-strong mt-3 mb-3">
              {invitation.heading}
            </Text>
          ) : null}
          <Card>
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-full bg-surface-muted items-center justify-center">
                <Icon name={icon} size="xs" tone="muted" />
              </View>
              <View className="flex-1 ml-3">
                <Text className="text-sm font-bold text-content-primary">{invitation.title}</Text>
                <Text className="text-xs font-semibold text-content-muted mt-0.5">{invitation.detail}</Text>
              </View>
              <Button
                label="Cancel"
                accessibilityLabel={`${act}: ${invitation.title}`}
                variant="outline"
                size="sm"
                fullWidth={false}
                className="ml-3"
                isLoading={takingBackId === invitation.id}
                disabled={takingBackId !== null}
                onPress={() => askToCancel(invitation)}
              />
            </View>
          </Card>
        </Gutter>
      );
    },
    [askToCancel, takingBackId]
  );

  return (
    <CommunityScreen
      title="Invite people"
      load={{
        isLoading: linkList.isLoading || invitedList.isLoading,
        error: error?.kind === 'forbidden' ? REFUSED : error,
        onRetry: readAgain,
        onRefresh: readAgain,
      }}
      list={{
        data: invitations,
        keyExtractor: (invitation) => invitation.id,
        renderItem: renderInvitation,
        ListEmptyComponent: (
          <Gutter>
            <ListState
              isEmpty
              empty={{
                icon: 'mail-outline',
                title: 'No open invitations',
                message: 'A link you make is listed here until somebody has answered it, so that you can cancel it.',
              }}
            />
          </Gutter>
        ),
        ListFooterComponent: invitedList.hasNextPage ? (
          <Gutter className="mb-4">
            {invitedList.isFetchingNextPage ? (
              <View className="py-4 items-center" accessibilityLabel="Loading more">
                <ActivityIndicator size="small" color={colours['content-muted']} />
              </View>
            ) : (
              <SecondaryButton label="Show more" onPress={() => void invitedList.fetchNextPage()} />
            )}
          </Gutter>
        ) : null,
      }}
    >
      <Gutter className="pt-5 pb-3">
        {made ? (
          <Card>
            <Text className="text-base font-bold text-content-primary">
              {made.label ? `The link for ${made.label}` : 'Your link'}
            </Text>
            <Text className="text-sm text-content-secondary leading-relaxed mt-1">
              Send it to one person. It works once, until {dateWords(made.expiresAt)}. Diaspora cannot show it
              again.
            </Text>
            <Text selectable className="text-sm text-content-primary mt-3">
              {invitationLink(made.code)}
            </Text>
            <Button label="Share the link" icon="share-outline" className="mt-4" onPress={() => void share(made)} />
            <Button label="Make another" variant="outline" className="mt-2" onPress={() => setMade(null)} />
          </Card>
        ) : (
          <>
            <Text className="text-sm text-content-secondary leading-relaxed mb-4">
              Make a link for one person and send it to them yourself, for example by WhatsApp. Whoever opens it
              first can use it, and only once. They need a Diaspora account, and join as an ordinary member.
            </Text>
            <Input
              label="Who is it for? (optional)"
              placeholder="e.g. Ama from the choir"
              value={label}
              onChangeText={setLabel}
              maxLength={MAX_LABEL}
            />
            <Text className="text-xs text-content-muted mt-1 mb-4">
              For the list below. Whoever opens the link does not see it.
            </Text>
            <Button label="Make a link" isLoading={isMaking} onPress={() => void make()} />
          </>
        )}
      </Gutter>
    </CommunityScreen>
  );
}
