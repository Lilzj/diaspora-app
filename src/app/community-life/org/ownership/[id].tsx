// ─────────────────────────────────────────────────────────────────────────────
// Handing an organisation over
//
// An owner cannot leave until somebody else owns the organisation. They offer it
// to a member, who accepts or declines, as with a community
// (`community/[slug]/ownership.tsx`). Until they accept, nothing changes.
//
// ── One screen, two people ──────────────────────────────────────────────────
//
// The notice about an offer opens this as well. So whoever was asked answers it
// here, and an owner chooses somebody, waits, and reads what came of it here.
//
// ── Who is who is the server's to say ───────────────────────────────────────
//
// The offer says whether it is for the reader, and the list of owners whether
// the organisation is theirs. A member who was asked may be refused that list,
// so nothing is said about it before the offer has been read.
//
// ── Two owners ──────────────────────────────────────────────────────────────
//
// Somebody invited as an owner makes two, and so did a hand-over that stopped
// halfway before 22 Dec 2026. The server lets no owner leave, even one of two,
// so all that remains for either of them is to step down.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { Button } from '@/components/Button';
import { ChoiceCard } from '@/components/ChoiceCard';
import { ListState } from '@/components/ListState';
import { Card, CommunityScreen, NoteSheet, OwnershipOfferForYou, readableDate } from '@/components/community';
import { Gutter } from '@/components/layout/gutter';
import {
  useChangeOrganizationMembershipRole,
  useChangeOwnershipOffer,
  useOrganizationRoster,
  useOwnershipOffer,
} from '@/hooks/community-life';
import { refusalReason } from '@/lib/api/community-life-api';
import { nameOrNeutral } from '@/lib/api/community-programme-api';
import { organizationRoleWords } from '@/lib/domain/organization-roles';
import { backOr } from '@/lib/platform/navigation';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { OrganizationMembershipWire, OwnershipOfferWire } from '@/types/community-life';

/**
 * For whoever neither owns the organisation nor has an offer to answer. Usually that is somebody
 * who was asked, back from a notice whose offer has ended since.
 */
const NOTHING_HERE = new FinancialError({
  kind: 'refused',
  httpStatus: 403,
  message: 'There is no offer for you here',
  hint: 'It may have run out, been taken back, or been answered already. Only an owner can hand an organisation over.',
  isRetryable: false,
  isTerminal: true,
  isIndeterminate: false,
});

const UNANSWERED = 'That could not be sent just now. Pull down to see how it stands.';

/** What came of the last offer, for an owner about to ask somebody else. */
function lastAnswer(offer: OwnershipOfferWire): string {
  const name = nameOrNeutral(offer.offeredToName);
  if (offer.status === 'Expired') return `${name} did not answer by ${readableDate(offer.expiresAt)}.`;
  return offer.answeredAt ? `${name} declined on ${readableDate(offer.answeredAt)}.` : `${name} declined.`;
}

export default function OrganizationOwnershipScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { showAlert, showToast } = useNotification();
  const viewerId = useAuthStore((state) => state.user?.userId ?? null);

  const last = useOwnershipOffer(id);
  const waiting = last.offer?.status === 'Offered' ? last.offer : null;
  const ended = waiting ? null : last.offer;

  const owners = useOrganizationRoster(id, { status: 'Active', minimumRole: 'Owner' });
  const mine = owners.memberships.find((owner) => owner.memberUserId === viewerId);
  const otherOwner = owners.memberships.find((owner) => owner.memberUserId !== viewerId);

  const isOfferRead = !last.isLoading && !last.error;
  const isChoosing = isOfferRead && !waiting && mine !== undefined && !otherOwner;
  const members = useOrganizationRoster(id, { status: 'Active' }, isChoosing);
  const candidates = isChoosing ? members.memberships.filter((member) => member.memberUserId !== viewerId) : [];

  const [chosen, setChosen] = useState<OrganizationMembershipWire | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  // What is on the screen is read again the moment the reader answers or steps down, just before
  // this closes.
  const [answered, setAnswered] = useState<OwnershipOfferWire | null>(null);
  const [hasSteppedDown, setHasSteppedDown] = useState(false);

  const { mutateAsync: changeOffer, isPending: isChangingOffer } = useChangeOwnershipOffer(id);
  const { mutateAsync: changeRole, isPending: isSteppingDown } = useChangeOrganizationMembershipRole(id);

  const problem = () => {
    if (last.isLoading) return null;
    if (last.error) return last.error;
    if (!owners.isRead) return owners.error?.kind === 'forbidden' ? NOTHING_HERE : owners.error;
    if (!mine && !hasSteppedDown) return NOTHING_HERE;
    return isChoosing && !members.isRead ? members.error : null;
  };

  const refresh = () => {
    void last.refetch();
    void owners.refetch();
    if (isChoosing) void members.refetch();
  };

  const offerTo = async (person: OrganizationMembershipWire, message: string) => {
    try {
      await changeOffer({ act: 'offer', membershipId: person.membershipId, message });
    } catch (cause) {
      return refusalReason(cause) ?? UNANSWERED;
    }
    setChosen(null);
    setIsAsking(false);
    showToast({ type: 'success', title: 'Offer sent' });
    return null;
  };

  const takeBack = async (offer: OwnershipOfferWire) => {
    try {
      await changeOffer({ act: 'withdraw', offerId: offer.offerId });
      showToast({ type: 'success', title: 'Offer taken back' });
    } catch (cause) {
      showAlert({ type: 'error', title: 'Not taken back', message: refusalReason(cause) ?? UNANSWERED });
    }
  };

  const confirmTakeBack = (offer: OwnershipOfferWire) =>
    showAlert({
      type: 'question',
      title: 'Take this offer back?',
      message: `${nameOrNeutral(offer.offeredToName)} can no longer accept it. Diaspora does not tell them.`,
      buttons: [
        { text: 'Leave it open', style: 'cancel' },
        { text: 'Take it back', onPress: () => void takeBack(offer) },
      ],
    });

  const stepDown = async (me: OrganizationMembershipWire, otherOwnerName: string) => {
    try {
      await changeRole({ membershipId: me.membershipId, role: 'Administrator' });
    } catch (cause) {
      showAlert({
        type: 'error',
        title: 'You are still an owner',
        message: refusalReason(cause) ?? 'Stepping down could not be completed just now.',
      });
      return;
    }
    setHasSteppedDown(true);
    showToast({
      type: 'success',
      title: 'You stepped down',
      message: `${otherOwnerName} owns this organisation now. You are an administrator.`,
    });
    backOr(`/community-life/org/${id}`);
  };

  const confirmStepDown = (me: OrganizationMembershipWire, otherOwnerName: string) =>
    showAlert({
      type: 'question',
      title: 'Step down as an owner?',
      message: 'You stay on as an administrator, and only an owner can change it back.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Step down', onPress: () => void stepDown(me, otherOwnerName) },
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

  const forReader = answered ?? (waiting?.isForYou ? waiting : null);
  if (forReader) {
    return <OwnershipOfferForYou offer={forReader} onRefresh={refresh} onAnswered={() => setAnswered(forReader)} />;
  }

  const introduction = () => {
    if (waiting) {
      return `${nameOrNeutral(waiting.offeredToName)} has been asked to take this organisation over, and can answer until ${readableDate(waiting.expiresAt)}. Nothing changes unless they accept.`;
    }
    const start = otherOwner
      ? `${nameOrNeutral(otherOwner.displayName)} is an owner too, so you can step down.`
      : 'Choose who runs this organisation after you. They are asked first, and nothing changes until they accept.';
    return `${start} You stay on as an administrator, and then you can leave if you want to.`;
  };

  const footer = () => {
    if (!mine) return undefined;
    if (waiting) {
      return (
        <Button
          label="Take the offer back"
          variant="outline"
          isLoading={isChangingOffer}
          onPress={() => confirmTakeBack(waiting)}
        />
      );
    }
    if (otherOwner) {
      return (
        <Button
          label="Step down"
          isLoading={isSteppingDown}
          onPress={() => confirmStepDown(mine, nameOrNeutral(otherOwner.displayName))}
        />
      );
    }
    if (candidates.length === 0) return undefined;
    return (
      <Button
        label={chosen ? `Ask ${nameOrNeutral(chosen.displayName)}` : 'Choose who to ask'}
        disabled={!chosen}
        isLoading={isChangingOffer}
        onPress={() => setIsAsking(true)}
      />
    );
  };

  /** The words that went with the offer, or with the answer to the last one. */
  const quote = (waiting ? waiting.message : ended?.declineReason)?.trim();

  return (
    <>
      <CommunityScreen
        title="Hand this organisation over"
        load={{
          isLoading: last.isLoading || owners.isLoading || members.isLoading,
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
                  message: 'Somebody else has to join before you can ask them.',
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
          <Gutter className="pt-5 pb-4 gap-4">
            <Text className="text-sm text-content-secondary leading-relaxed">{introduction()}</Text>
            {waiting && quote ? (
              <Text className="text-sm text-content-primary leading-relaxed">“{quote}”</Text>
            ) : null}
            {isChoosing && ended ? (
              <Card>
                <Text className="text-sm font-semibold text-content-primary">{lastAnswer(ended)}</Text>
                {quote ? (
                  <Text className="text-sm text-content-secondary leading-relaxed mt-1">“{quote}”</Text>
                ) : null}
              </Card>
            ) : null}
          </Gutter>
        ) : null}
      </CommunityScreen>

      {/* Open until it is answered or closed, whatever is read meanwhile. If another owner has just
          asked somebody, this is where the reader finds out why theirs was not sent. */}
      {isAsking && chosen ? (
        <NoteSheet
          key={chosen.membershipId}
          title={`Ask ${nameOrNeutral(chosen.displayName)} to take it over?`}
          explanation="They get a notice, and can accept or decline. If they accept, they own this organisation and you are an administrator."
          noteLabel="Message"
          action="Send the offer"
          failedTitle="Not sent"
          onSend={(message) => offerTo(chosen, message)}
          onClose={() => setIsAsking(false)}
        />
      ) : null}
    </>
  );
}
