// ─────────────────────────────────────────────────────────────────────────────
// Handing a community over — 12 Sep 2026
//
// "…ask them if they want to exit the community as the owner and then they can
// assign one of the moderators as the new owner, and that new owner will also
// get a notification in the app and mail also for them to either accept or
// reject the invitation, because a community might have grown so large that you
// cannot just delete them."
//
// ── One screen, two people ──────────────────────────────────────────────────
//
// This is the route the `communities.ownership.offered` notification opens, so
// the person arriving here is usually **not** the owner — they are the moderator
// being asked. The same URL therefore has to answer two different questions:
//
//   The owner:  "who can I hand this to?"        → those who help to run it.
//               "what came of my offer?"         → who was asked, until when, and
//                                                  whether they declined.
//   The asked:  "do I want this?"                → the offer, and two answers.
//
// Both are rendered when both apply, because an owner can be mid-offer and also
// have been offered a different community — the offers list is not scoped to
// this community, and saying so is cheaper than filtering it and being wrong.
//
// ── One offer at a time ─────────────────────────────────────────────────────
//
// The server takes one open offer for each community. So while somebody is being
// asked, the owner reads that and can take it back, and nobody else is listed.
//
// ── Accepting is not a tap that goes nowhere ────────────────────────────────
//
// Accepting moves the roles: the previous owner steps down to administrator and
// the new one is appointed. Everything the app believes about who may do what
// here is stale the instant it succeeds, which is why `useDecideCommunityOwnership`
// invalidates the membership set and not just this list.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { ScrollEndFlashList } from '@/components/ScrollEndNavigationMenu';
import { router, useLocalSearchParams } from 'expo-router';

import { useTheme } from '@/design-system';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceCard } from '@/components/ChoiceCard';
import { Input } from '@/components/Input';
import { ScreenHeader } from '@/components/ScreenHeader';
import { CommunityRoleBadge, CommunityUnavailablePanel, rolesForDisplay } from '@/components/community-directory';
import { ListEmpty, ListState } from '@/components/ListState';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useNotification } from '@/providers/notification-provider';
import { nameOrNeutral } from '@/lib/api/community-programme-api';
import { canPerform } from '@/lib/community/access';
import { capabilityCheck } from '@/lib/community/capability-check';
import type { CommunityMember, CommunityOwnershipOffer } from '@/types/community-directory';
import {
  useCommunity,
  useCommunityCapabilities,
  useCommunityMembers,
  useDecideCommunityOwnership,
  useLatestCommunityOwnershipOffer,
  useMyCommunityOwnershipOffers,
  useOfferCommunityOwnership,
  useWithdrawCommunityOwnershipOffer,
} from '@/hooks/communities';
import { backOr } from '@/lib/platform/navigation';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';
import { dateWords } from '@/lib/domain/date-words';

const MAX_MESSAGE = 500;

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return dateWords(date);
}

/**
 * Who a community can be handed to.
 *
 * The platform decides for real — this only keeps the list to people it would
 * plausibly accept, so an owner is not offered a name the server will refuse.
 * Owners cannot be offered it (they hold it) and neither can you.
 */
function couldHoldIt(member: CommunityMember): boolean {
  if (member.isYou) return false;
  if (member.roles.includes('Owner')) return false;
  return member.roles.includes('Moderator') || member.roles.includes('Administrator');
}

/** Stable, so a list with no candidates to draw is the same empty list on every render. */
const NO_CANDIDATES: CommunityMember[] = [];

/**
 * Everybody the community can be handed to. Asked for by role: the member list starts with whoever
 * joined last, so its first page may well hold no moderator.
 */
function useCandidates(slug: string, isOwner: boolean) {
  const administrators = useCommunityMembers(slug, isOwner, 'Administrator');
  const moderators = useCommunityMembers(slug, isOwner, 'Moderator');
  const lists = [administrators, moderators];

  const people = useMemo(() => {
    // Somebody who is both is in both lists.
    const everybody = [...administrators.members, ...moderators.members];
    return [...new Map(everybody.map((member) => [member.userId, member])).values()].filter(couldHoldIt);
  }, [administrators.members, moderators.members]);

  return {
    people,
    isLoading: lists.some((list) => list.isLoading),
    isError: lists.some((list) => list.isError && list.members.length === 0),
    hasMore: lists.some((list) => list.hasMore),
    isFetchingMore: lists.some((list) => list.isFetchingMore),
    loadMore: () => lists.forEach((list) => list.loadMore()),
    refetch: () => lists.forEach((list) => void list.refetch()),
  };
}

/** What came of the last offer, for an owner about to ask somebody else. */
function lastAnswer(offer: CommunityOwnershipOffer): string {
  const name = nameOrNeutral(offer.offeredToName);
  if (offer.status === 'Expired') return `${name} did not answer by ${formatDate(offer.expiresAt)}.`;
  return offer.answeredAt ? `${name} declined on ${formatDate(offer.answeredAt)}.` : `${name} declined.`;
}

export default function CommunityOwnershipScreen() {
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();
  const { tokens } = useTheme();
  const { showAlert, showToast } = useNotification();
  const { slug } = useLocalSearchParams<{ slug: string }>();

  const community = useCommunity(slug);
  const capabilities = useCommunityCapabilities(community.data?.id);
  const mayHandOver = canPerform('transfer-ownership', capabilities.data);

  const candidates = useCandidates(slug, mayHandOver);
  const offers = useMyCommunityOwnershipOffers();
  const last = useLatestCommunityOwnershipOffer(slug, mayHandOver);
  const offer = useOfferCommunityOwnership(slug);
  const withdrawOffer = useWithdrawCommunityOwnershipOffer(slug);
  const decide = useDecideCommunityOwnership();

  const [chosen, setChosen] = useState<CommunityMember | null>(null);
  const [message, setMessage] = useState('');

  const waiting = last.offer?.status === 'Offered' ? last.offer : null;
  const ended = waiting ? null : last.offer;
  // Nobody is listed until it is known that nobody is being asked.
  const isChoosing = mayHandOver && last.isRead && !waiting;

  // Offers waiting on *this* member's answer, whichever community they are for.
  const waitingOnMe = useMemo(
    () => offers.offers.filter((o) => o.status === 'Offered'),
    [offers.offers]
  );

  const send = () => {
    if (!chosen) return;
    const name = chosen.displayName ?? 'this member';

    showAlert({
      type: 'question',
      title: `Offer this community to ${name}?`,
      message:
        'They decide. If they accept, they become the owner and you stay on as an administrator. If they decline or never answer, nothing changes.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send the offer',
          onPress: () =>
            offer.mutate(
              { userId: chosen.userId, message: message.trim() || undefined },
              {
                onSuccess: () => {
                  setChosen(null);
                  setMessage('');
                  showToast({ type: 'success', title: 'Offer sent' });
                },
                onError: (error) =>
                  showAlert({
                    type: 'error',
                    title: 'That was not sent',
                    message: error instanceof Error ? error.message : 'Please try again.',
                  }),
              }
            ),
        },
      ],
    });
  };

  const answer = (item: CommunityOwnershipOffer, accept: boolean) =>
    showAlert({
      type: 'question',
      title: accept ? `Take over ${item.communityName}?` : `Decline ${item.communityName}?`,
      message: accept
        ? 'You become the owner of this community. The person who offered it stays on as an administrator.'
        : 'The community stays with its current owner. They are told you declined.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: accept ? 'Accept' : 'Decline',
          style: accept ? 'default' : 'destructive',
          onPress: () =>
            decide.mutate(
              { transferId: item.id, accept },
              {
                onSuccess: () =>
                  showAlert({
                    type: 'success',
                    title: accept ? 'It is yours' : 'Declined',
                    message: accept
                      ? `You are now the owner of ${item.communityName}.`
                      : 'The owner has been told.',
                  }),
                onError: (error) =>
                  showAlert({
                    type: 'error',
                    title: 'That did not go through',
                    message: error instanceof Error ? error.message : 'Please try again.',
                  }),
              }
            ),
        },
      ],
    });

  const takeBack = (open: CommunityOwnershipOffer) =>
    showAlert({
      type: 'question',
      title: 'Take this offer back?',
      message: `${nameOrNeutral(open.offeredToName)} can no longer accept it. Diaspora does not tell them.`,
      buttons: [
        { text: 'Leave it open', style: 'cancel' },
        {
          text: 'Take it back',
          onPress: () =>
            withdrawOffer.mutate(undefined, {
              onSuccess: () => showToast({ type: 'success', title: 'Offer taken back' }),
              onError: (error) =>
                showAlert({
                  type: 'error',
                  title: 'Not taken back',
                  message: error instanceof Error ? error.message : 'Please try again.',
                }),
            }),
        },
      ],
    });

  // Stable, so the list redraws a candidate only when the candidate, or which one
  // is chosen, changes (FARCH-004). The choice is held by member, so a recycled
  // row never shows somebody else as chosen.
  const renderCandidate = useCallback(
    ({ item: member }: ListRenderItemInfo<CommunityMember>) => {
      const isChosen = chosen?.userId === member.userId;

      return (
        <ChoiceCard
          title={member.displayName ?? 'A member'}
          selected={isChosen}
          onPress={() => setChosen(isChosen ? null : member)}
          accessibilityLabel={`Offer the community to ${member.displayName ?? 'this member'}`}
          testID={`ownership-candidate-${member.userId}`}
          className="mb-2"
        >
          <View className="flex-row flex-wrap mt-1">
            {rolesForDisplay(member.roles).map((role) => (
              <View key={role} className="mr-1.5">
                <CommunityRoleBadge role={role} size="xs" />
              </View>
            ))}
          </View>
        </ChoiceCard>
      );
    },
    [chosen]
  );

  // The candidates as rows, once they have been read and there are some to offer.
  const candidateRows =
    isChoosing && !candidates.isLoading && !candidates.isError ? candidates.people : NO_CANDIDATES;

  const check = capabilityCheck(community, capabilities);

  if (check === 'loading') {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} style={{ backgroundColor: tokens.color.surface.background }} className="flex-1">
        <ScreenHeader onBack={() => backOr()} title="Hand this community over" />
        <Gutter>
          <CommunityUnavailablePanel reason="loading" subject="this community" />
        </Gutter>
      </SafeAreaView>
    );
  }

  // Neither the owner nor anybody who has been asked. Usually that is somebody who
  // was, back from a notice whose offer has ended since. An offers read that failed
  // is not "nobody asked you" — it is said below — and neither is a failed check of
  // what the reader may do here.
  if (!mayHandOver && waitingOnMe.length === 0 && !offers.isLoading && !offers.isError) {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} style={{ backgroundColor: tokens.color.surface.background }} className="flex-1">
        <ScreenHeader onBack={() => backOr()} title="Hand this community over" />
        <Gutter>
          {check === 'error' ? (
            <CommunityUnavailablePanel
              reason="error"
              detail="We could not check whether you can hand this community over."
              onAction={() => void (community.isError ? community.refetch() : capabilities.refetch())}
            />
          ) : check === 'not-found' ? (
            <CommunityUnavailablePanel
              reason="not-found"
              subject="this community"
              onAction={() => router.replace('/community')}
            />
          ) : (
            <ListEmpty
              icon="swap-horizontal-outline"
              title="There is no offer for you here"
              message="It may have run out, been taken back, or been answered already. Only the owner can hand a community over."
            />
          )}
        </Gutter>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ backgroundColor: tokens.color.surface.background }} className="flex-1">
      <ScreenHeader onBack={() => backOr()} title="Hand this community over" />

      <ScrollEndFlashList
        // The candidates page, so the list recycles its rows rather than keeping
        // every page mounted (FARCH-004, 27 Nov 2026). The offers waiting on this
        // member, and what the owner is asked to do, are its header.
        data={candidateRows}
        keyExtractor={(member) => member.userId}
        renderItem={renderCandidate}
        contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: gutter, paddingBottom: bottomInset }}
        ListHeaderComponent={
          <>
            {/* ── Offers waiting on this member's answer ────────────────────── */}
            {/* Through the shared list state (FARCH-007, 27 Nov 2026): a failed read
                is said where the offers would be, not at the foot of the screen, and
                an empty list still draws nothing. */}
            <ListState
              loading={offers.isLoading || last.isLoading}
              loadingLabel="Loading the offers"
              error={
                offers.isError && offers.offers.length === 0
                  ? {
                      title: 'We could not read the offers waiting on you.',
                      message: 'This is not the same as there being none.',
                    }
                  : null
              }
              onRetry={() => void offers.refetch()}
            >
              {waitingOnMe.length > 0 ? (
                <View className="mb-6">
                  <Text
                    accessibilityRole="header"
                    style={{ color: tokens.color.text.primary }}
                    className="text-sm font-bold mb-2"
                  >
                    {waitingOnMe.length === 1 ? 'You have been asked to take over a community' : 'You have been asked to take over these communities'}
                  </Text>

                  {waitingOnMe.map((item) => (
                    <Card key={item.id} testID={`ownership-offer-${item.id}`} className="mb-2">
                      <Text style={{ color: tokens.color.text.primary }} className="text-sm font-bold">
                        {item.communityName}
                      </Text>
                      <Text
                        style={{ color: tokens.color.text.secondary }}
                        className="text-[11px] font-semibold mt-0.5"
                      >
                        Offered by {item.offeredByName ?? 'its owner'} · answer by {formatDate(item.expiresAt)}
                      </Text>

                      {item.message ? (
                        <Text
                          style={{ color: tokens.color.text.secondary }}
                          className="text-xs font-semibold leading-relaxed mt-2"
                        >
                          “{item.message}”
                        </Text>
                      ) : null}

                      {/* Outline: the list draws it on every offer (VI-060). */}
                      <View className="flex-row mt-3">
                        <Button
                          label="Accept"
                          variant="outline"
                          accessibilityLabel={`Accept ${item.communityName}`}
                          disabled={decide.isPending}
                          onPress={() => answer(item, true)}
                          size="sm"
                          fullWidth={false}
                          className="flex-1 mr-2"
                        />

                        <TouchableOpacity
                          accessible
                          accessibilityRole="button"
                          accessibilityLabel={`Decline ${item.communityName}`}
                          disabled={decide.isPending}
                          onPress={() => answer(item, false)}
                          style={{ borderColor: tokens.color.border.default }}
                          className="flex-1 rounded-xl border px-4 py-2.5 items-center"
                        >
                          <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-bold">
                            Decline
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </Card>
                  ))}
                </View>
              ) : null}
            </ListState>

            {/* ── The owner's side ──────────────────────────────────────────── */}
            {mayHandOver && !last.isLoading ? (
              <ListState
                error={
                  last.isRead
                    ? null
                    : {
                        title: 'We could not check whether you have asked somebody already.',
                        message: 'You can ask one person at a time.',
                      }
                }
                onRetry={() => void last.refetch()}
              >
                {waiting ? (
                  <Card testID="ownership-open-offer">
                    <Text style={{ color: tokens.color.text.primary }} className="text-sm font-semibold leading-relaxed">
                      {nameOrNeutral(waiting.offeredToName)} has been asked to take this community over, and can
                      answer until {formatDate(waiting.expiresAt)}. Nothing changes unless they accept.
                    </Text>
                    {waiting.message ? (
                      <Text
                        style={{ color: tokens.color.text.secondary }}
                        className="text-xs font-semibold leading-relaxed mt-2"
                      >
                        “{waiting.message}”
                      </Text>
                    ) : null}
                    <Button
                      label="Take the offer back"
                      variant="outline"
                      size="sm"
                      isLoading={withdrawOffer.isPending}
                      onPress={() => takeBack(waiting)}
                      className="mt-3"
                    />
                  </Card>
                ) : (
                  <>
                    {ended ? (
                      <Card testID="ownership-last-offer" className="mb-4">
                        <Text style={{ color: tokens.color.text.primary }} className="text-sm font-semibold">
                          {lastAnswer(ended)}
                        </Text>
                        {ended.declineReason ? (
                          <Text
                            style={{ color: tokens.color.text.secondary }}
                            className="text-xs font-semibold leading-relaxed mt-1"
                          >
                            “{ended.declineReason}”
                          </Text>
                        ) : null}
                      </Card>
                    ) : null}
                    <Text
                      style={{ color: tokens.color.text.secondary }}
                      className="text-xs font-semibold leading-relaxed mb-3"
                    >
                      Choose a moderator or administrator to offer {community.data?.name ?? 'this community'}{' '}
                      to. They are notified, and they decide — nothing changes until
                      they accept. If they accept, you stay on as an administrator.
                    </Text>
                  </>
                )}
              </ListState>
            ) : null}
          </>
        }
        ListEmptyComponent={
          isChoosing ? (
            // Through the shared list state (FARCH-007, 27 Nov 2026). A failed
            // read keeps the community panel, which now offers "Try again".
            <ListState
              loading={candidates.isLoading}
              loadingLabel="Loading the members"
              error={
                candidates.isError ? (
                  <CommunityUnavailablePanel
                    reason="error"
                    subject="the members"
                    compact
                    onAction={candidates.refetch}
                  />
                ) : null
              }
              isEmpty={candidates.people.length === 0}
              empty={{
                icon: 'people-outline',
                title: 'There is nobody here who could take it on yet.',
                message:
                  'A community can only be handed to one of its moderators or administrators — give somebody one of those roles from the members screen first.',
                action: {
                  label: 'Go to members →',
                  onPress: () => router.push(`/community/${slug}/members` as never),
                },
              }}
            />
          ) : null
        }
        ListFooterComponent={
          candidateRows.length > 0 ? (
            <>
              {candidates.hasMore ? (
                <Button
                  label="Show more members"
                  variant="ghost"
                  size="sm"
                  isLoading={candidates.isFetchingMore}
                  onPress={candidates.loadMore}
                />
              ) : null}

              {chosen ? (
                <View className="mt-3">
                  <Text
                    style={{ color: tokens.color.text.primary }}
                    className="text-xs font-bold mb-1"
                    nativeID="ownership-message"
                  >
                    A note for {chosen.displayName ?? 'them'} (optional)
                  </Text>
                  <Input
                    accessibilityLabel="A note to send with the offer, optional"
                    accessibilityLabelledBy="ownership-message"
                    value={message}
                    onChangeText={setMessage}
                    multiline
                    rows={3}
                    maxLength={MAX_MESSAGE}
                    placeholder="Why you are asking them, and anything they should know before they answer."
                  />

                  <Button
                    label={`Offer it to ${chosen.displayName ?? 'them'}`}
                    accessibilityLabel="Send the offer"
                    testID="ownership-offer-submit"
                    isLoading={offer.isPending}
                    onPress={send}
                    className="mt-3"
                  />
                </View>
              ) : null}
            </>
          ) : null
        }
      />
    </SafeAreaView>
  );
}
