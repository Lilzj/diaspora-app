// Automation hooks: scopes. ./index.ts is the overview of the whole module.

import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useAuthStore } from '@/store/auth';
import { useCommunityContextStore } from '@/store/community-context';
import { useAutomationScopeStore } from '@/store/automation-scope';
import { useMyOrganizations } from '@/hooks/community-life';
import { type AutomationOwnerKind, type AutomationScope } from '@/types/automation';
import { useAutomationAccess } from './catalog';
import { accessQuery, useMemberId } from './shared';

/**
 * The member's own scope.
 *
 * The default for every personal automation, and the fallback when a screen
 * does not name one. `ownerId` falls back to `me` rather than to an empty
 * string so a cache key is readable and so a signed-out reader's key cannot
 * collide with a member whose id happens to be blank.
 */
export function usePersonalScope(): AutomationScope {
  const user = useAuthStore((state) => state.user);

  return useMemo(
    () => ({
      ownerKind: 'user' as const,
      ownerId: user?.userId ?? 'me',
      ownerLabel: user?.fullName ?? 'You',
      communityIds: [],
      isCrossCommunity: false,
      countryCodes: [],
      neighbourhoodIds: [],
    }),
    [user?.userId, user?.fullName]
  );
}

/** An organisation's scope. Both are empty while there is none to act for. */
const organizationScope = (ownerId: string, ownerLabel: string): AutomationScope => ({
  ownerKind: 'organization',
  ownerId,
  ownerLabel,
  communityIds: [],
  isCrossCommunity: false,
  countryCodes: [],
  neighbourhoodIds: [],
});

/**
 * A scope for any owner kind the member may act as.
 *
 * §45 requires every automation to name its owner, and the domain supports
 * nine. Without this, every screen would have to assume one — and the first
 * version of this phase assumed `user`, which left the community, creator and
 * business templates built and unreachable.
 *
 * A non-personal scope still belongs to *this member acting in a role*, so the
 * owner id is theirs for every kind except `community` and `organization`,
 * which name the space rather than the person. That distinction is what makes
 * `scopeToken` produce different cache entries for "my creator automations" and
 * "Nigeria's automations" while keeping both under this member's key.
 *
 * `groupId` names the community or the organisation where the way in is about one
 * in particular, such as one of its automations. Without it, it is the one the
 * member is in or has chosen, which need not be the same. The server still
 * decides whether they may act for it.
 */
export function useScopeFor(ownerKind: AutomationOwnerKind, groupId?: string): AutomationScope {
  const user = useAuthStore((state) => state.user);
  const activeCommunityId = useCommunityContextStore((state) => state.activeCommunityId);
  const selected = useCommunityContextStore((state) => state.selectedCommunityIds);

  // The organisations this member helps run, and which of them the automation
  // screens are acting for. See the `organization` branch below.
  const { data: organizations } = useMyOrganizations();
  const chosenOrganizationId = useAutomationScopeStore((state) => state.organizationId);

  return useMemo(() => {
    const personalId = user?.userId ?? 'me';

    if (ownerKind === 'community') {
      const communityId = groupId ?? activeCommunityId ?? selected[0] ?? '';
      return {
        ownerKind,
        ownerId: communityId,
        // Its name is not known here, and its id is not one: `useNamedCommunity`.
        ownerLabel: '',
        // Empty when the member has no community selected — which validation
        // then reports, rather than this silently inventing one. §14.
        communityIds: communityId ? [communityId] : [],
        isCrossCommunity: selected.length > 1,
        countryCodes: [],
        neighbourhoodIds: [],
      };
    }

    if (ownerKind === 'organization') {
      // **This used to be the member's own user id.** An organisation automation
      // is owned by the organisation, and the platform reads `ownerId` as one:
      // sent a member id it found no organisation, granted nothing, and refused
      // the write — if a member could ever have reached it, which they could
      // not, because the Center offered no organisation to act for either.
      //
      // The one the member chose, or the first they help run. Empty when they
      // run none, which validation reports rather than this inventing one. §14.
      // One that was named is never swapped for another.
      const organization =
        organizations.find((entry) => entry.organizationId === (groupId ?? chosenOrganizationId)) ??
        (groupId ? undefined : organizations[0]);

      return organizationScope(groupId ?? organization?.organizationId ?? '', organization?.name ?? '');
    }

    return {
      ownerKind,
      ownerId: personalId,
      ownerLabel: user?.fullName ?? 'You',
      communityIds: [],
      isCrossCommunity: false,
      countryCodes: [],
      neighbourhoodIds: [],
    };
  }, [
    ownerKind,
    groupId,
    user?.userId,
    user?.fullName,
    activeCommunityId,
    selected,
    organizations,
    chosenOrganizationId,
  ]);
}

// ═════════════════════════════════════════════════════════════════════════════
// SCOPE SWITCHING — §14 · §45
// ═════════════════════════════════════════════════════════════════════════════

/**
 * The scopes this member can create automations for, as a picker's options.
 *
 * Derived from the capability set alone, so a scope the server did not grant
 * cannot be offered. `allowedOwnerKinds` is the single derivation; this wraps
 * it with the labels a picker needs.
 */
export function useAvailableScopes(): {
  kinds: AutomationOwnerKind[];
  isLoading: boolean;
} {
  const personal = usePersonalScope();
  const { access, isLoading } = useAutomationAccess(personal);

  // **Asked about the community by its own id.** The platform answers
  // `canCreateForCommunity` for the scope it is given, and asked with the
  // personal scope the question it evaluates is "does this member run the
  // community whose id is their own user id" — which is always no. So no member
  // was ever offered a community's automations here, including the founder of
  // one, which is how it was found on the device on 11 Sep 2026. The community
  // scope this chip opens is the member's active community (`useScopeFor`), so
  // that is the one asked about.
  const community = useScopeFor('community');
  const { access: communityAccess } = useAutomationAccess(community);

  // And the same for an organisation, which had the same defect one layer down:
  // asked with the personal scope, `canCreateForOrganization` evaluates the
  // organisation authority against the member's own user id and is always false.
  const organization = useScopeFor('organization');
  const { access: organizationAccess } = useAutomationAccess(organization);

  const kinds = useMemo(() => {
    if (access.provenance !== 'server') return [];

    const result: AutomationOwnerKind[] = [];
    if (access.canCreatePersonal) result.push('user');
    if (access.canCreateForCreator) result.push('creator');
    if (communityAccess.provenance === 'server' && communityAccess.canCreateForCommunity) {
      result.push('community');
    }
    if (
      organizationAccess.provenance === 'server' &&
      organizationAccess.canCreateForOrganization
    ) {
      result.push('organization');
    }
    if (access.canCreateForBusiness) result.push('provider', 'employer', 'landlord', 'seller');
    // `platform` is deliberately never added here, whatever the capability set
    // says. §66: platform-wide automation is not a member surface, and the
    // picker is not the place to introduce one.
    return result;
  }, [access, communityAccess, organizationAccess]);

  return { kinds, isLoading };
}

/**
 * The organisations these screens can be switched between: those the member may
 * act for.
 *
 * The platform lists every organisation somebody belongs to, and they were all
 * offered. Choosing one they only belong to gave a refused list. What their role
 * gives them comes with the list and says nothing of automations, so wherever it
 * gives them anything the platform is asked, as it is about the one on the screen.
 *
 * One it refuses is left out, and one it has yet to answer about is not there yet.
 * One it could not answer about is there, because that is not a no. So is the one
 * on the screen, whatever the answer: the screen is showing it.
 */
export function useOrganizationsToActFor(selectedId: string) {
  const userId = useMemberId();
  const { data: organizations } = useMyOrganizations();

  const candidates = organizations.filter(
    ({ organizationId, capabilities }) =>
      organizationId === selectedId || Object.values(capabilities).includes(true)
  );
  const answers = useQueries({
    queries: candidates.map(({ organizationId, name }) =>
      accessQuery(userId, organizationScope(organizationId, name))
    ),
  });

  return candidates.filter(
    ({ organizationId }, index) =>
      organizationId === selectedId ||
      (!answers[index].isPending && answers[index].data?.canCreateForOrganization !== false)
  );
}
