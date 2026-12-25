// ─────────────────────────────────────────────────────────────────────────────
// An organisation's people: who is waiting to be let in, who belongs, and who was removed
//
// Added 22 Dec 2026. An organisation that people have to ask to join told them
// "An administrator is deciding", and no screen listed the request, so nobody
// could answer it.
//
// Not `dashboard/members.tsx`, which is the paid programme an organisation may
// also run. The server keeps the two apart, and being in one says nothing about
// the other.
//
// ── Who may see it is the server's to say ───────────────────────────────────
//
// It shows the requests to administrators alone, and decides by the caller's
// role on every read and every answer. Nothing here works that role out.
//
// ── Why there is a list of the people who were removed ──────────────────────
//
// Somebody removed cannot join again, and an invitation is refused as well. That
// list is the only way back, so without it one mistaken tap would be final.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ListState } from '@/components/ListState';
import {
  Card,
  ChipRow,
  CommunityScreen,
  DeclineRequestSheet,
  SecondaryButton,
  readableDate,
} from '@/components/community';
import { Gutter } from '@/components/layout/gutter';
import { useSchemeColours } from '@/design-system';
import {
  useDecideJoinRequest,
  useOrganizationRoster,
  useRemoveOrRestoreMember,
} from '@/hooks/community-life';
import { refusalReason } from '@/lib/api/community-life-api';
import { nameOrNeutral } from '@/lib/api/community-programme-api';
import { relativeWords } from '@/lib/domain/date-words';
import { organizationRoleWords } from '@/lib/domain/organization-roles';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { OrganizationMembershipWire } from '@/types/community-life';

type Shown = 'Requested' | 'Active' | 'Removed';

/**
 * A refusal in this screen's words. The shared ones are about a wallet, and `forbidden` offers
 * verification, which opens nothing here.
 */
const refused = (message: string) =>
  new FinancialError({
    kind: 'refused',
    httpStatus: 403,
    message,
    hint: 'Its owner and administrators can.',
    isRetryable: false,
    isTerminal: true,
    isIndeterminate: false,
  });

/** One for each list: an organisation may let its members see who belongs, and never who has asked. */
const REFUSED: Record<Shown, FinancialError> = {
  Requested: refused('You can’t see who has asked to join'),
  Active: refused('You can’t see this organisation’s members'),
  Removed: refused('You can’t see who was removed'),
};

const NOBODY: Record<Shown, { title: string; message: string }> = {
  Requested: {
    title: 'Nobody is waiting',
    message:
      'People who ask to join wait here for your answer. You get a notice when somebody does. A request disappears once it is answered or taken back.',
  },
  Active: { title: 'Nobody here yet', message: 'People appear here once they join.' },
  Removed: {
    title: 'Nobody has been removed',
    message: 'Anybody removed from the organisation is listed here, so that you can bring them back.',
  },
};

const CHANGED = {
  remove: { done: 'Removed', failed: 'Not removed', outcome: 'is not a member any more' },
  restore: { done: 'Brought back', failed: 'Not brought back', outcome: 'is a member again, and will be told' },
} as const;

/** Nobody answered, so what happened is not known. The list is read again either way. */
const UNANSWERED = 'That could not be sent just now. If they are still in this list, try again.';

export default function OrganizationPeopleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colours = useSchemeColours();
  const { showAlert, showToast } = useNotification();
  const viewerId = useAuthStore((state) => state.user?.userId ?? null);

  const [shown, setShown] = useState<Shown>('Requested');
  const [declining, setDeclining] = useState<OrganizationMembershipWire | null>(null);
  // The same, for an answer that arrives after the sheet was closed.
  const isSheetOpen = useRef(false);
  const showSheetFor = useCallback((person: OrganizationMembershipWire | null) => {
    isSheetOpen.current = person !== null;
    setDeclining(person);
  }, []);

  const roster = useOrganizationRoster(id, { status: shown });
  const { mutateAsync: decide, isPending: isDeciding, variables: decision } = useDecideJoinRequest(id);
  const { mutateAsync: removeOrRestore, isPending: isChanging, variables: changed } = useRemoveOrRestoreMember(id);
  // One person at a time, whatever is being done to them: the lists are read again after each.
  const busyId = isDeciding ? decision.membershipId : isChanging ? changed.membershipId : null;

  // A list already read stays on the screen when reading it again fails.
  const problem = roster.isRead ? null : roster.error?.kind === 'forbidden' ? REFUSED[shown] : roster.error;

  const approve = useCallback(
    async (request: OrganizationMembershipWire) => {
      try {
        await decide({ membershipId: request.membershipId, approve: true });
        showToast({
          type: 'success',
          title: 'Approved',
          message: request.displayName ? `${request.displayName} is a member now.` : undefined,
        });
      } catch (cause) {
        showAlert({ type: 'error', title: 'Not approved', message: refusalReason(cause) ?? UNANSWERED });
      }
    },
    [decide, showAlert, showToast]
  );

  const change = useCallback(
    async (person: OrganizationMembershipWire, act: 'remove' | 'restore') => {
      const words = CHANGED[act];
      try {
        await removeOrRestore({ act, membershipId: person.membershipId });
        showToast({
          type: 'success',
          title: words.done,
          message: person.displayName ? `${person.displayName} ${words.outcome}.` : undefined,
        });
      } catch (cause) {
        showAlert({ type: 'error', title: words.failed, message: refusalReason(cause) ?? UNANSWERED });
      }
    },
    [removeOrRestore, showAlert, showToast]
  );

  const askToRemove = useCallback(
    (member: OrganizationMembershipWire) =>
      showAlert({
        type: 'warning',
        title: `Remove ${member.displayName ?? 'this member'}?`,
        message:
          'They stop being a member now. Diaspora does not tell them, and they cannot join again by themselves. An administrator can bring them back from the Removed list.',
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Remove', style: 'destructive', onPress: () => void change(member, 'remove') },
        ],
      }),
    [change, showAlert]
  );

  const decline = async (request: OrganizationMembershipWire, reason: string) => {
    try {
      // The sheet has said that they will read it. Without this the server keeps it to itself.
      await decide({ membershipId: request.membershipId, approve: false, reason, shareReason: true });
      showToast({ type: 'success', title: 'Declined' });
      return null;
    } catch (cause) {
      const message = refusalReason(cause) ?? UNANSWERED;
      if (!isSheetOpen.current) showAlert({ type: 'error', title: 'Not declined', message });
      return message;
    }
  };

  // One person. Stable, so the list redraws a row only when its person, or an
  // answer on its way, changes.
  const renderPerson = useCallback(
    ({ item: person }: ListRenderItemInfo<OrganizationMembershipWire>) => {
      const name = nameOrNeutral(person.displayName);
      const isWaiting = person.status === 'Requested';
      const isRemoved = person.status === 'Removed';
      const isViewer = person.memberUserId === viewerId;
      const message = isWaiting ? person.requestMessage?.trim() : null;
      // Leaving is on the organisation's page, and the server lets nobody remove an owner.
      const canBeRemoved = person.status === 'Active' && !isViewer && person.role !== 'Owner';
      const since = isRemoved
        ? person.endedAt && `removed ${relativeWords(person.endedAt, { inSentence: true })}`
        : person.joinedAt && `joined ${readableDate(person.joinedAt)}`;

      return (
        <Gutter className="mb-3">
          <Card>
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-full bg-surface-muted items-center justify-center">
                <Icon name="person-outline" size="xs" tone="muted" />
              </View>
              <View className="flex-1 ml-3">
                <Text className="text-sm font-bold text-content-primary">
                  {isViewer ? `${name} (you)` : name}
                </Text>
                <Text className="text-xs font-semibold text-content-muted mt-0.5">
                  {isWaiting
                    ? `Asked ${relativeWords(person.requestedAt, { inSentence: true })}`
                    : [organizationRoleWords(person.role), since].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {canBeRemoved || isRemoved ? (
                <Button
                  label={isRemoved ? 'Bring back' : 'Remove'}
                  accessibilityLabel={`${isRemoved ? 'Bring back' : 'Remove'} ${name}`}
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  className="ml-3"
                  isLoading={busyId === person.membershipId}
                  disabled={busyId !== null}
                  onPress={() => (isRemoved ? void change(person, 'restore') : askToRemove(person))}
                />
              ) : null}
            </View>

            {message ? (
              <Text className="text-xs font-semibold text-content-secondary leading-relaxed mt-3">“{message}”</Text>
            ) : null}

            {/* Outline, both: the list draws them on everybody waiting (VI-060). */}
            {isWaiting ? (
              <View className="flex-row gap-2 mt-3">
                <Button
                  label="Approve"
                  accessibilityLabel={`Approve ${name}`}
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  className="flex-1"
                  isLoading={busyId === person.membershipId}
                  disabled={busyId !== null}
                  onPress={() => void approve(person)}
                />
                <Button
                  label="Decline"
                  accessibilityLabel={`Decline ${name}`}
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  className="flex-1"
                  disabled={busyId !== null}
                  onPress={() => showSheetFor(person)}
                />
              </View>
            ) : null}
          </Card>
        </Gutter>
      );
    },
    [viewerId, busyId, approve, showSheetFor, askToRemove, change]
  );

  return (
    <>
      <CommunityScreen
        title="Members and requests"
        headerActions={[
          {
            icon: 'person-add-outline',
            label: 'Invite people',
            onPress: () => router.push(`/community-life/org/invitations/${id}` as never),
          },
        ]}
        load={{
          isLoading: roster.isLoading,
          error: problem,
          onRetry: () => void roster.refetch(),
          onRefresh: () => void roster.refetch(),
        }}
        // Pinned, not above the rows: what is above them goes while a list is first read, and the
        // choice of list has to outlast that.
        sticky={
          <Gutter className="py-3 bg-surface-card border-b border-faint">
            <ChipRow
              accessibilityLabel="Who to show"
              options={[
                { value: 'Requested' as const, label: 'Waiting' },
                { value: 'Active' as const, label: 'Members' },
                { value: 'Removed' as const, label: 'Removed' },
              ]}
              value={shown}
              onChange={setShown}
            />
          </Gutter>
        }
        list={{
          data: roster.memberships,
          keyExtractor: (person) => person.membershipId,
          renderItem: renderPerson,
          ListEmptyComponent: (
            <Gutter>
              <ListState isEmpty empty={{ icon: 'people-outline', ...NOBODY[shown] }} />
            </Gutter>
          ),
          ListFooterComponent: roster.hasNextPage ? (
            <Gutter className="mb-4">
              {roster.isFetchingNextPage ? (
                <View className="py-4 items-center" accessibilityLabel="Loading more">
                  <ActivityIndicator size="small" color={colours['content-muted']} />
                </View>
              ) : (
                <SecondaryButton label="Show more" onPress={() => void roster.fetchNextPage()} />
              )}
            </Gutter>
          ) : null,
        }}
      >
        <View className="h-4" />
      </CommunityScreen>

      {declining ? (
        <DeclineRequestSheet
          key={declining.membershipId}
          name={nameOrNeutral(declining.displayName)}
          onDecline={(reason) => decline(declining, reason)}
          onClose={() => showSheetFor(null)}
        />
      ) : null}
    </>
  );
}
