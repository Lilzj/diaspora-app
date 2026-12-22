// ─────────────────────────────────────────────────────────────────────────────
// An organisation's people: who is waiting to be let in, and who belongs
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
import { useDecideJoinRequest, useOrganizationRoster } from '@/hooks/community-life';
import { refusalReason } from '@/lib/api/community-life-api';
import { nameOrNeutral } from '@/lib/api/community-programme-api';
import { relativeWords } from '@/lib/domain/date-words';
import { organizationRoleWords } from '@/lib/domain/organization-roles';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { OrganizationMembershipWire } from '@/types/community-life';

type Shown = 'Requested' | 'Active';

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
};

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
  const { mutateAsync: decide, isPending, variables } = useDecideJoinRequest(id);
  const decidingId = isPending ? variables.membershipId : null;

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

  const decline = async (request: OrganizationMembershipWire, reason: string) => {
    try {
      await decide({ membershipId: request.membershipId, approve: false, reason });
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
      const message = isWaiting ? person.requestMessage?.trim() : null;

      return (
        <Gutter className="mb-3">
          <Card>
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-full bg-surface-muted items-center justify-center">
                <Icon name="person-outline" size="xs" tone="muted" />
              </View>
              <View className="flex-1 ml-3">
                <Text className="text-sm font-bold text-content-primary">
                  {person.memberUserId === viewerId ? `${name} (you)` : name}
                </Text>
                <Text className="text-xs font-semibold text-content-muted mt-0.5">
                  {isWaiting
                    ? `Asked ${relativeWords(person.requestedAt, { inSentence: true })}`
                    : [
                        organizationRoleWords(person.role),
                        person.joinedAt ? `joined ${readableDate(person.joinedAt)}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                </Text>
              </View>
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
                  isLoading={decidingId === person.membershipId}
                  disabled={decidingId !== null}
                  onPress={() => void approve(person)}
                />
                <Button
                  label="Decline"
                  accessibilityLabel={`Decline ${name}`}
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  className="flex-1"
                  disabled={decidingId !== null}
                  onPress={() => showSheetFor(person)}
                />
              </View>
            ) : null}
          </Card>
        </Gutter>
      );
    },
    [viewerId, decidingId, approve, showSheetFor]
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
              <ListState
                isEmpty
                empty={{
                  icon: 'people-outline',
                  title: shown === 'Requested' ? 'Nobody is waiting' : 'Nobody here yet',
                  message:
                    shown === 'Requested'
                      ? 'People who ask to join wait here for your answer. Diaspora does not send you a notice.'
                      : 'People appear here once they join.',
                }}
              />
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
