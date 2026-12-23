// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Which group an automation is for (23 Dec 2026)
//
// "For an organization" is a kind of owner, and somebody can help run several.
// Three screens act for one of them, the list, the ready-made automations and the
// builder, and all three say which through what is here:
//
//   GroupScopeHeader     their header, which says whom the screen is for.
//   OrganizationChoice   under the scope picker: the organisations to choose from.
//   NoGroupYet           in place of the content while there is none to act for.
//
// A group is said by its name or not at all, never by its id.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { router } from 'expo-router';

import { FilterChips } from '@/components/Chip';
import { ListEmpty, ListLoading, ListState } from '@/components/ListState';
import { ScreenHeader, type ScreenHeaderProps } from '@/components/ScreenHeader';
import { useOrganizationsToActFor } from '@/hooks/automation';
import { useCommunityContext, useNamedCommunity } from '@/hooks/communities';
import { useMyOrganizations } from '@/hooks/community-life';
import { belongsToAGroup } from '@/lib/automation/authority';
import { useAutomationScopeStore } from '@/store/automation-scope';
import type { AutomationOwnerKind, AutomationScope } from '@/types/automation';
import { SCOPE_PRESENTATION } from './ScopePicker';

/**
 * A header with the group under the title, on every screen that acts for one.
 *
 * In the header because it is always in sight there: of "Save" at the foot of the
 * builder, and of a choice made on another screen, whose chip can be out of sight
 * in a row that scrolls. Until the group has a name it says what kind of group, so
 * that nobody takes it for their own.
 */
export function GroupScopeHeader({ scope, ...header }: ScreenHeaderProps & { scope: AutomationScope }) {
  // A header of its own, so that a community is looked up only to be named.
  if (scope.ownerKind === 'community' && scope.ownerId) {
    return <CommunityHeader {...header} id={scope.ownerId} />;
  }

  return <ScreenHeader {...header} subtitle={whomFor(scope.ownerKind, scope.ownerLabel)} />;
}

function CommunityHeader({ id, ...header }: ScreenHeaderProps & { id: string }) {
  return <ScreenHeader {...header} subtitle={whomFor('community', useNamedCommunity(id)?.name)} />;
}

function whomFor(ownerKind: AutomationOwnerKind, name: string | undefined): string | undefined {
  if (!belongsToAGroup(ownerKind)) return undefined;
  return name ? `For ${name}` : SCOPE_PRESENTATION[ownerKind].label;
}

/** The organisations to switch between. One is not a choice, and the header names it. */
export function OrganizationChoice({ scope, className }: { scope: AutomationScope; className?: string }) {
  return scope.ownerKind === 'organization' ? (
    <OrganizationChips selectedId={scope.ownerId} className={className} />
  ) : null;
}

function OrganizationChips({ selectedId, className }: { selectedId: string; className?: string }) {
  const organizations = useOrganizationsToActFor(selectedId);
  const setOrganizationId = useAutomationScopeStore((state) => state.setOrganizationId);

  if (organizations.length <= 1) return null;

  return (
    <FilterChips
      options={organizations.map(({ organizationId, name }) => ({ value: organizationId, label: name }))}
      value={selectedId}
      onChange={setOrganizationId}
      size="sm"
      bleed
      accessibilityLabel="Which organisation these automations are for"
      className={className}
    />
  );
}

/**
 * In place of a group's automations while it is not known which group
 * (`isMissingItsGroup`): still being read, could not be read, or there is none.
 *
 * The platform cannot be asked about no group. It answers about the member alone,
 * and the screens said what followed from that: no triggers, nothing ready-made.
 */
export function NoGroupYet({ ownerKind }: { ownerKind: AutomationOwnerKind }) {
  return ownerKind === 'organization' ? <NoOrganizationYet /> : <NoCommunityYet />;
}

function NoOrganizationYet() {
  const { isLoading, isError, refetch } = useMyOrganizations();

  return (
    <ListState
      loading={isLoading}
      loadingLabel="Loading your organizations"
      error={
        isError && {
          title: 'We could not check which organizations you help run',
          message: 'Check your connection and try again.',
        }
      }
      onRetry={refetch}
      isEmpty
      empty={{
        icon: 'business-outline',
        title: 'You do not help run an organization',
        message:
          'An organization’s automations are set up by the people who run it. Register one, or ask an administrator to add you.',
        action: { label: 'Register an organization', onPress: () => router.push('/community-life/org/create') },
      }}
    />
  );
}

function NoCommunityYet() {
  // Reads the community this phone last showed, where no other screen has yet.
  // That is on the phone, so there is no read from the server to fail.
  const { isHydrated } = useCommunityContext();

  if (!isHydrated) return <ListLoading label="Loading your community" />;

  return (
    <ListEmpty
      icon="people-outline"
      title="Choose a community first"
      message="This is for a community you help run. Choose yours on Home, then come back here."
    />
  );
}
