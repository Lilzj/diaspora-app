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
// Changing somebody's role, removing them and bringing them back take a verified
// account as well. So the server is asked what the reader's role includes before
// a role is offered (`useMemberManagement`), and until it has answered nothing is
// said about it. Until 25 Dec 2026 nobody could change a role here, and the app
// sent people to an administrator for one.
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
import { Notice } from '@/components/Notice';
import {
  Card,
  ChangeRoleSheet,
  ChipRow,
  CommunityGate,
  CommunityScreen,
  DeclineRequestSheet,
  SecondaryButton,
  readableDate,
} from '@/components/community';
import { Gutter } from '@/components/layout/gutter';
import { useSchemeColours } from '@/design-system';
import {
  useChangeOrganizationMembershipRole,
  useDecideJoinRequest,
  useMemberManagement,
  useOrganizationRoster,
  useRemoveOrRestoreMember,
} from '@/hooks/community-life';
import { refusalReason } from '@/lib/api/community-life-api';
import { nameOrNeutral } from '@/lib/api/community-programme-api';
import { relativeWords } from '@/lib/domain/date-words';
import { assignableRoles, canChangeRole } from '@/lib/domain/organization-permissions';
import { asOrganizationRole, organizationRoleWords } from '@/lib/domain/organization-roles';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { OrganizationMembershipRole, OrganizationMembershipWire } from '@/types/community-life';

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

/**
 * Why the server refused something about a member. Null when nobody answered.
 *
 * It asks about the account before the role, and then says only which permission is missing.
 */
const whyRefused = (cause: unknown) =>
  cause instanceof FinancialError && cause.code === 'Platform.Auth.Forbidden'
    ? 'This takes a verified account without a restriction. The Trust Centre shows how yours stands.'
    : refusalReason(cause);

const NOT_A_MEMBER = 'They do not belong to the organisation any more, so they have no role to change.';

/** Why a role stays as it is, where the server's own sentence speaks of something else. */
const ROLE_STAYS: Record<string, string> = {
  // No role above the reader's is ever offered, so it is the person who has a higher one by now.
  'community-life.membership.role-not-assignable':
    'Their role is higher than yours now, so you cannot change it. An owner can.',
  'community-life.membership.transition-invalid': NOT_A_MEMBER,
  'community-life.membership.not-found': NOT_A_MEMBER,
};

/**
 * A button on somebody's row. Outline, all of them: the list draws them on everybody (VI-060). Two of
 * them share a row, which has no room to spare for larger text on a narrow phone.
 */
function RowButton({
  className = 'flex-1',
  ...button
}: Pick<
  React.ComponentProps<typeof Button>,
  'label' | 'accessibilityLabel' | 'className' | 'isLoading' | 'disabled' | 'onPress'
>) {
  return <Button {...button} variant="outline" size="sm" fullWidth={false} wrapLabel className={className} />;
}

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

  // Who it is about and what was offered, kept as they were whatever is read while it is open.
  const [changing, setChanging] = useState<{
    person: OrganizationMembershipWire;
    roles: OrganizationMembershipRole[];
  } | null>(null);

  const roster = useOrganizationRoster(id, { status: shown });
  const { standing, refusal, capabilities, isChecking, checkAgain } = useMemberManagement(id);
  // Not known yet is not a no. Remove and Bring back stay until it is, and the server decides.
  const mayNotManage = standing === 'refused' || standing === 'notIncluded';
  const { mutateAsync: decide, isPending: isDeciding, variables: decision } = useDecideJoinRequest(id);
  const { mutateAsync: removeOrRestore, isPending: isChanging, variables: changed } = useRemoveOrRestoreMember(id);
  const { mutateAsync: changeRole, isPending: isGivingRole, variables: given } = useChangeOrganizationMembershipRole(id);
  const busyId = isDeciding ? decision.membershipId : isChanging ? changed.membershipId : null;
  const newRoleId = isGivingRole ? given.membershipId : null;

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
        showAlert({ type: 'error', title: words.failed, message: whyRefused(cause) ?? UNANSWERED });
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

  const giveRole = async (person: OrganizationMembershipWire, role: OrganizationMembershipRole) => {
    try {
      await changeRole({ membershipId: person.membershipId, role });
    } catch (cause) {
      const why = cause instanceof FinancialError && cause.code ? ROLE_STAYS[cause.code] : undefined;
      return why ?? whyRefused(cause) ?? 'That could not be confirmed just now. It is safe to try again.';
    }
    // It is being read again already. The question stays until the list has their new role.
    await roster.refetch({ cancelRefetch: false });
    showToast({
      type: 'success',
      title: 'Role changed',
      message: person.displayName ? `${person.displayName} is ${asOrganizationRole(role)} now.` : undefined,
    });
    return null;
  };

  // One person. Stable, so the list redraws a row only when its person, what may
  // be done about them, or an answer on its way, changes.
  const renderPerson = useCallback(
    ({ item: person }: ListRenderItemInfo<OrganizationMembershipWire>) => {
      const name = nameOrNeutral(person.displayName);
      const isWaiting = person.status === 'Requested';
      const isRemoved = person.status === 'Removed';
      const isViewer = person.memberUserId === viewerId;
      const isMember = person.status === 'Active';
      const message = isWaiting ? person.requestMessage?.trim() : null;
      const canBeGivenRole =
        isMember &&
        standing === 'allowed' &&
        canChangeRole({ userId: person.memberUserId, role: person.role }, { capabilities, selfUserId: viewerId })
          .allowed;
      // Leaving is on the organisation's page, and the server lets nobody remove an owner.
      const canBeRemoved = isMember && !mayNotManage && !isViewer && person.role !== 'Owner';
      // One person at a time, whatever is being done to them: the lists are read again after each.
      const isBusy = busyId !== null || newRoleId !== null;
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
              {isRemoved && !mayNotManage ? (
                <RowButton
                  label="Bring back"
                  accessibilityLabel={`Bring back ${name}`}
                  className="ml-3"
                  isLoading={busyId === person.membershipId}
                  disabled={isBusy}
                  onPress={() => void change(person, 'restore')}
                />
              ) : null}
            </View>

            {message ? (
              <Text className="text-xs font-semibold text-content-secondary leading-relaxed mt-3">“{message}”</Text>
            ) : null}

            {isWaiting ? (
              <View className="flex-row gap-2 mt-3">
                <RowButton
                  label="Approve"
                  accessibilityLabel={`Approve ${name}`}
                  isLoading={busyId === person.membershipId}
                  disabled={isBusy}
                  onPress={() => void approve(person)}
                />
                <RowButton
                  label="Decline"
                  accessibilityLabel={`Decline ${name}`}
                  disabled={isBusy}
                  onPress={() => showSheetFor(person)}
                />
              </View>
            ) : null}

            {canBeGivenRole || canBeRemoved ? (
              <View className="flex-row gap-2 mt-3">
                {canBeGivenRole ? (
                  <RowButton
                    label="Change role"
                    accessibilityLabel={`Change role for ${name}`}
                    isLoading={newRoleId === person.membershipId}
                    disabled={isBusy}
                    onPress={() => setChanging({ person, roles: assignableRoles(capabilities) })}
                  />
                ) : null}
                {canBeRemoved ? (
                  <RowButton
                    label="Remove"
                    accessibilityLabel={`Remove ${name}`}
                    isLoading={busyId === person.membershipId}
                    disabled={isBusy}
                    onPress={() => askToRemove(person)}
                  />
                ) : null}
              </View>
            ) : null}
          </Card>
        </Gutter>
      );
    },
    [viewerId, standing, mayNotManage, capabilities, busyId, newRoleId, approve, showSheetFor, askToRemove, change]
  );

  const readAgain = () => {
    void roster.refetch();
    checkAgain();
  };

  /** Why buttons are missing from the rows. So only over rows that would have some. */
  const whyNoButtons = () => {
    // Whoever is waiting is answered whatever the account, by the role alone.
    if (shown === 'Requested' || roster.memberships.every((person) => person.memberUserId === viewerId)) return null;
    if (standing === 'refused') {
      return (
        <Gutter className="mb-4">
          <CommunityGate refusal={refusal} compact />
        </Gutter>
      );
    }
    // Only the role needs an answer first: Remove and Bring back are there meanwhile.
    if (standing !== 'unchecked' || shown !== 'Active') return null;
    return (
      <Gutter className="mb-4">
        <Notice
          tone="warning"
          icon="cloud-offline-outline"
          title="We could not check whether you can change roles"
          actions={[{ label: 'Try again', onPress: checkAgain, isLoading: isChecking }]}
          accessibilityLiveRegion="polite"
        >
          Check your connection and try again.
        </Notice>
      </Gutter>
    );
  };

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
          onRetry: readAgain,
          onRefresh: readAgain,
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
        {whyNoButtons()}
      </CommunityScreen>

      {declining ? (
        <DeclineRequestSheet
          key={declining.membershipId}
          name={nameOrNeutral(declining.displayName)}
          onDecline={(reason) => decline(declining, reason)}
          onClose={() => showSheetFor(null)}
        />
      ) : null}

      {changing ? (
        <ChangeRoleSheet
          key={changing.person.membershipId}
          name={changing.person.displayName}
          role={changing.person.role}
          roles={changing.roles}
          onChange={(role) => giveRole(changing.person, role)}
          onClose={() => setChanging(null)}
        />
      ) : null}
    </>
  );
}
