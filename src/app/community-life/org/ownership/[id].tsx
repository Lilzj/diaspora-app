// ─────────────────────────────────────────────────────────────────────────────
// Handing an organisation over
//
// Added 22 Dec 2026. An owner who wanted to leave was told to hand the
// organisation on first, and had nowhere to do it.
//
// ── Two changes, and either can be the one that fails ───────────────────────
//
// The server lets no owner leave, even one of two, so handing over is making
// somebody else an owner and then stepping down. What is left to do is read
// from the server's own list of owners rather than remembered here: with another
// owner in it, all that remains is to step down, whether that owner was made a
// second ago, by an attempt that stopped halfway, or by somebody else.
//
// ── Nobody is asked first ───────────────────────────────────────────────────
//
// A community is offered and its new owner accepts
// (`community/[slug]/ownership.tsx`). An organisation has no such offer: the role
// changes at once, and a notice is how its new owner finds out. So this says both
// before it happens.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { Button } from '@/components/Button';
import { ChoiceCard } from '@/components/ChoiceCard';
import { ListState } from '@/components/ListState';
import { CommunityScreen, readableDate } from '@/components/community';
import { Gutter } from '@/components/layout/gutter';
import { useChangeOrganizationMembershipRole, useOrganizationRoster } from '@/hooks/community-life';
import { refusalReason } from '@/lib/api/community-life-api';
import { nameOrNeutral } from '@/lib/api/community-programme-api';
import { organizationRoleWords } from '@/lib/domain/organization-roles';
import { backOr } from '@/lib/platform/navigation';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { OrganizationMembershipWire } from '@/types/community-life';

/** In this screen's words. `forbidden` offers verification, which opens nothing here. */
const REFUSED = new FinancialError({
  kind: 'refused',
  httpStatus: 403,
  message: 'You can’t hand this organisation over',
  hint: 'Only its owner can.',
  isRetryable: false,
  isTerminal: true,
  isIndeterminate: false,
});

export default function OrganizationOwnershipScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { showAlert, showToast } = useNotification();
  const viewerId = useAuthStore((state) => state.user?.userId ?? null);

  const owners = useOrganizationRoster(id, { status: 'Active', minimumRole: 'Owner' });
  const mine = owners.memberships.find((owner) => owner.memberUserId === viewerId);
  const otherOwner = owners.memberships.find((owner) => owner.memberUserId !== viewerId);
  const isChoosing = mine !== undefined && !otherOwner;

  const members = useOrganizationRoster(id, { status: 'Active' }, isChoosing);
  const candidates = isChoosing ? members.memberships.filter((member) => member.memberUserId !== viewerId) : [];

  const [chosen, setChosen] = useState<OrganizationMembershipWire | null>(null);
  // The list of owners is read again the moment the reader stops being one, just before this closes.
  const [isDone, setIsDone] = useState(false);

  const { mutateAsync: changeRole, isPending } = useChangeOrganizationMembershipRole(id);

  const problem = () => {
    if (!owners.isRead) return owners.error?.kind === 'forbidden' ? REFUSED : owners.error;
    if (!mine && !isDone) return REFUSED;
    return isChoosing && !members.isRead ? members.error : null;
  };

  const refresh = () => {
    void owners.refetch();
    if (isChoosing) void members.refetch();
  };

  /** The second change: the reader's own role, once somebody else owns it too. */
  const stepDown = async (newOwner: string) => {
    if (!mine) return;
    try {
      await changeRole({ membershipId: mine.membershipId, role: 'Administrator' });
    } catch (cause) {
      showAlert({
        type: 'error',
        title: 'You are still an owner',
        message: `${newOwner} is one too. ${refusalReason(cause) ?? 'Stepping down could not be completed just now.'}`,
      });
      return;
    }
    setIsDone(true);
    showToast({
      type: 'success',
      title: 'Handed over',
      message: `${newOwner} owns this organisation now. You are an administrator.`,
    });
    backOr(`/community-life/org/${id}`);
  };

  const handOver = async (person: OrganizationMembershipWire) => {
    try {
      await changeRole({ membershipId: person.membershipId, role: 'Owner' });
    } catch (cause) {
      showAlert({
        type: 'error',
        title: 'Not handed over',
        message: refusalReason(cause) ?? 'That could not be completed just now. Pull down to see who owns it.',
      });
      return;
    }
    await stepDown(nameOrNeutral(person.displayName));
  };

  const confirmHandOver = (person: OrganizationMembershipWire) => {
    const name = nameOrNeutral(person.displayName);
    showAlert({
      type: 'question',
      title: `Hand this organisation to ${name}?`,
      message: `${name} becomes its owner at once, and gets a notice. Diaspora does not ask them first, so speak to them before you do this. You stay on as an administrator, and only an owner can change it back.`,
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Hand it over', onPress: () => void handOver(person) },
      ],
    });
  };

  const confirmStepDown = (owner: OrganizationMembershipWire) =>
    showAlert({
      type: 'question',
      title: 'Step down as an owner?',
      message: 'You stay on as an administrator, and only an owner can change it back.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Step down', onPress: () => void stepDown(nameOrNeutral(owner.displayName)) },
      ],
    });

  // Stable, so the list redraws a row only when its member, or who is chosen,
  // changes. The choice is held by member, so a recycled row never shows
  // somebody else as chosen.
  const chosenId = chosen?.membershipId;
  const renderCandidate = useCallback(
    ({ item: member }: ListRenderItemInfo<OrganizationMembershipWire>) => {
      const standing = [
        organizationRoleWords(member.role),
        member.joinedAt ? `joined ${readableDate(member.joinedAt)}` : null,
      ]
        .filter(Boolean)
        .join(' · ');

      return (
        <Gutter className="mb-2">
          <ChoiceCard
            title={nameOrNeutral(member.displayName)}
            // Two people without a name look the same, and one of them would get the organisation.
            description={member.displayName ? standing : `${standing}. We cannot show their name, so they cannot be chosen.`}
            disabled={!member.displayName}
            selected={member.membershipId === chosenId}
            onPress={() => setChosen(member)}
          />
        </Gutter>
      );
    },
    [chosenId]
  );

  const footer = () => {
    if (otherOwner && mine) {
      return <Button label="Step down" isLoading={isPending} onPress={() => confirmStepDown(otherOwner)} />;
    }
    if (candidates.length === 0) return undefined;
    return (
      <Button
        label={chosen ? `Hand it to ${nameOrNeutral(chosen.displayName)}` : 'Choose who to hand it to'}
        disabled={!chosen}
        isLoading={isPending}
        onPress={() => chosen && confirmHandOver(chosen)}
      />
    );
  };

  return (
    <CommunityScreen
      title="Hand this organisation over"
      load={{
        isLoading: owners.isLoading || members.isLoading,
        error: problem(),
        onRetry: refresh,
        onRefresh: refresh,
      }}
      footer={footer()}
      list={{
        data: candidates,
        keyExtractor: (member) => member.membershipId,
        renderItem: renderCandidate,
        ListEmptyComponent: isChoosing ? (
          <Gutter>
            <ListState
              isEmpty
              empty={{
                icon: 'people-outline',
                title: 'There is nobody to hand it to yet',
                message: 'Somebody else has to join before you can make them the owner.',
              }}
            />
          </Gutter>
        ) : null,
        ListFooterComponent: members.hasNextPage ? (
          <Gutter className="mb-4">
            <Button
              label="Show more members"
              variant="ghost"
              size="sm"
              isLoading={members.isFetchingNextPage}
              onPress={() => void members.fetchNextPage()}
            />
          </Gutter>
        ) : null,
      }}
    >
      {mine ? (
        <Gutter className="pt-5 pb-4">
          <Text className="text-sm text-content-secondary leading-relaxed">
            {otherOwner
              ? `${nameOrNeutral(otherOwner.displayName)} is an owner too. Step down to finish handing it over.`
              : 'Choose who runs this organisation after you.'}{' '}
            You stay on as an administrator, and then you can leave if you want to.
          </Text>
        </Gutter>
      ) : null}
    </CommunityScreen>
  );
}
