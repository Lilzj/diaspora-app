// ─────────────────────────────────────────────────────────────────────────────
// Organisation roles and permissions — the presentation layer over the
// capability set the server already answers
//
// ── Why this file is small, and must stay small ──────────────────────────────
//
// `OrganizationCapabilities` is fetched, never computed. The comment on its
// declaration in `types/community-advanced.ts` is explicit about it: the
// frontend makes no authoritative authorisation decision, and every gated route
// refuses independently, so a hidden button is a convenience rather than a
// control.
//
// Nothing here decides anything. It turns the ten booleans the server sends
// into something a member can read — a role name, a list of what that role may
// do — and answers two questions the UI has to ask before it draws a
// destructive control. The moment this file starts *deriving* a capability from
// a role it has become a second, client-side permission system that can
// disagree with the server, which is the failure mode the fetched-not-computed
// rule exists to prevent.
//
// ── One list of roles ────────────────────────────────────────────────────────
//
// The server's: `OrganizationMembershipRole`, with its order and its words in
// `organization-roles.ts`. The app had a second list until 24 Dec 2026, with a
// Treasurer, which the server does not have and refused each time, and without
// Volunteer, which it has.
//
// `types/creator.ts` has a lowercase four — owner, manager, moderator,
// contributor — used only by Creator Studio's organisation card. That is not a
// model, it is a label. `describeCreatorRole` below exists so the card can keep
// rendering its badge while everything behind the card reads the server's roles,
// and it is the only place the two meet.
// ─────────────────────────────────────────────────────────────────────────────

import type { IconName } from '@/components/Icon';
import type { OrganizationCapabilities } from '@/types/community-advanced';
import type { OrganizationMembershipRole } from '@/types/community-life';
import type { OrganizationRole as CreatorOrganizationRole } from '@/types/creator';
import { ORGANIZATION_ROLES, organizationRoleWords } from './organization-roles';

// ─────────────────────────────────────────────────────────────────────────────
// The capability vocabulary
// ─────────────────────────────────────────────────────────────────────────────

/** Every capability flag on `OrganizationCapabilities`, with a readable name. */
export const CAPABILITY_LABELS: Record<CapabilityKey, string> = {
  canManageMembers: 'Manage members',
  canApproveMembers: 'Approve applications',
  canManageTiers: 'Manage membership tiers',
  canManageEvents: 'Manage events',
  canManageCampaigns: 'Manage fundraising',
  canManageVolunteers: 'Manage volunteering',
  canManagePolls: 'Manage polls',
  canPublishAnnouncements: 'Publish posts',
  canViewAnalytics: 'View analytics',
  canViewFinancials: 'View financials',
};

export type CapabilityKey =
  | 'canManageMembers'
  | 'canApproveMembers'
  | 'canManageTiers'
  | 'canManageEvents'
  | 'canManageCampaigns'
  | 'canManageVolunteers'
  | 'canManagePolls'
  | 'canPublishAnnouncements'
  | 'canViewAnalytics'
  | 'canViewFinancials';

/**
 * The flags, in the order a member should read them.
 *
 * Members first because that is what the Members tab is about, and money last.
 */
export const CAPABILITY_ORDER: CapabilityKey[] = [
  'canManageMembers',
  'canApproveMembers',
  'canManageTiers',
  'canPublishAnnouncements',
  'canManageEvents',
  'canManageCampaigns',
  'canManageVolunteers',
  'canManagePolls',
  'canViewAnalytics',
  'canViewFinancials',
];

/** The capabilities this caller holds, and the ones they do not, in reading order. */
export function splitCapabilities(capabilities: OrganizationCapabilities): {
  granted: CapabilityKey[];
  withheld: CapabilityKey[];
} {
  const granted: CapabilityKey[] = [];
  const withheld: CapabilityKey[] = [];

  for (const key of CAPABILITY_ORDER) {
    (capabilities[key] ? granted : withheld).push(key);
  }

  return { granted, withheld };
}

/** True when the caller holds no management capability at all. */
export function isReadOnly(capabilities: OrganizationCapabilities): boolean {
  return CAPABILITY_ORDER.every((key) => !capabilities[key]);
}

// ─────────────────────────────────────────────────────────────────────────────
// The role catalogue
// ─────────────────────────────────────────────────────────────────────────────

export interface RoleDescriptor {
  role: OrganizationMembershipRole;
  /** For `Icon`, never a `Text`: a name printed there reads as a word (VI-057). */
  iconName: IconName;
  description: string;
  /**
   * What the server gives everybody with this role, which is all that decides
   * it: `OrganizationCapabilityMap`. `organization-forms-drift` holds this to
   * that table.
   *
   * It says what a role includes, for somebody reading about it or choosing
   * one. What the reader may do still comes from `useOrganizationCapabilities`,
   * which knows that an account is restricted, and this does not.
   */
  capabilities: CapabilityKey[];
}

const ABOUT_ROLES: Record<OrganizationMembershipRole, Omit<RoleDescriptor, 'role'>> = {
  Owner: {
    iconName: 'diamond-outline',
    description: 'Full control, including handing the organisation over and closing it.',
    capabilities: CAPABILITY_ORDER,
  },
  Administrator: {
    iconName: 'settings-outline',
    description:
      'Everything an owner can do, apart from making somebody an owner or changing an owner’s role.',
    capabilities: CAPABILITY_ORDER,
  },
  Organizer: {
    iconName: 'calendar-outline',
    description:
      'Runs events, volunteering and polls, posts on behalf of the organisation, and sees its analytics.',
    capabilities: [
      'canPublishAnnouncements',
      'canManageEvents',
      'canManageVolunteers',
      'canManagePolls',
      'canViewAnalytics',
    ],
  },
  Moderator: {
    iconName: 'shield-checkmark-outline',
    description: 'Runs polls, and posts on behalf of the organisation.',
    capabilities: ['canPublishAnnouncements', 'canManagePolls'],
  },
  Volunteer: {
    iconName: 'hand-left-outline',
    description: 'Helps out at events. No management rights.',
    capabilities: [],
  },
  Member: {
    iconName: 'person-outline',
    description: 'Belongs to the organisation. No management rights.',
    capabilities: [],
  },
};

/** Every role, highest first. */
export const ROLE_CATALOGUE: RoleDescriptor[] = [...ORGANIZATION_ROLES]
  .reverse()
  .map((role) => ({ role, ...ABOUT_ROLES[role] }));

/** Undefined for no role, and for one that this build does not know: neither is a member's. */
export function describeRole(
  role: OrganizationMembershipRole | null | undefined
): RoleDescriptor | undefined {
  return ROLE_CATALOGUE.find((entry) => entry.role === role);
}

/** Whose role includes something, for a sentence: "owner, administrators and organisers". */
export function whoseRoleIncludes(capability: CapabilityKey): string {
  const who = ROLE_CATALOGUE.filter((entry) => entry.capabilities.includes(capability)).map(({ role }) =>
    role === 'Owner' ? 'owner' : `${organizationRoleWords(role).toLowerCase()}s`
  );

  return `${who.slice(0, -1).join(', ')} and ${who[who.length - 1]}`;
}

/** Where a role comes in the server's order. -1 for no role, and for one that this build does not know. */
function rankOf(role: OrganizationMembershipRole | null): number {
  return role === null ? -1 : ORGANIZATION_ROLES.indexOf(role);
}

// ─────────────────────────────────────────────────────────────────────────────
// Owner protection — §23
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Whether this member's role may be changed, and why not when it may not.
 *
 * The server's rules, from its `ChangeMemberRoleCommandHandler`, so that a role
 * is offered only where it would be given. Nobody changes the role of somebody
 * above them, somebody who does not belong has none to change, and the last
 * Owner stays one: without them nobody could administer the organisation.
 *
 * `ownerCount` is the number of Owners **currently loaded**. On a paged roster
 * that can undercount, which is why this refuses on `<= 1` rather than `=== 1`
 * — a page that shows one Owner and might be hiding another is not a page to
 * demote from. The Members tab loads with `role` unfiltered for exactly this
 * reason.
 */
export function canChangeRole(
  member: { userId: string; role: OrganizationMembershipRole | null },
  options: { capabilities: OrganizationCapabilities; ownerCount: number; selfUserId?: string },
): { allowed: true } | { allowed: false; reason: string } {
  if (!options.capabilities.canManageMembers) {
    return { allowed: false, reason: 'Your role does not include managing members.' };
  }

  if (member.role === null) {
    return {
      allowed: false,
      reason:
        'They do not belong to the organisation itself, so they have no role here. They have to join it first.',
    };
  }

  // A role the server has gained since this build. Which of two is higher is not known here.
  if (rankOf(member.role) === -1) {
    return {
      allowed: false,
      reason: 'This version of the app does not know their role, so it cannot change it. A newer version may.',
    };
  }

  if (rankOf(options.capabilities.role) === -1) {
    return {
      allowed: false,
      reason:
        'This version of the app does not know your role, so it cannot tell which ones you can give. A newer version may.',
    };
  }

  if (member.role === 'Owner' && options.ownerCount <= 1) {
    return {
      allowed: false,
      reason:
        'This is the only owner. Somebody else has to take the organisation over first, so that it is never left without one.',
    };
  }

  if (rankOf(member.role) > rankOf(options.capabilities.role)) {
    return {
      allowed: false,
      reason: 'Their role is higher than yours, so you cannot change it. An owner can.',
    };
  }

  if (options.selfUserId && member.userId === options.selfUserId && member.role === 'Owner') {
    return {
      allowed: false,
      reason: 'You cannot change your own owner role here. Transfer ownership instead.',
    };
  }

  return { allowed: true };
}

/** Whether this member may be removed from the organisation. */
export function canRemoveMember(
  member: { userId: string; role: OrganizationMembershipRole | null },
  options: { capabilities: OrganizationCapabilities; ownerCount: number; selfUserId?: string },
): { allowed: true } | { allowed: false; reason: string } {
  if (!options.capabilities.canManageMembers) {
    return { allowed: false, reason: 'Your role does not include managing members.' };
  }

  if (member.role === null) {
    return { allowed: false, reason: 'Only somebody who belongs to the organisation can be removed from it.' };
  }

  if (member.role === 'Owner') {
    return {
      allowed: false,
      reason: 'Owners cannot be removed. Their role has to be changed first.',
    };
  }

  if (options.selfUserId && member.userId === options.selfUserId) {
    return { allowed: false, reason: 'To leave an organisation, use your membership rather than this list.' };
  }

  return { allowed: true };
}

/**
 * The roles this caller may assign, given what they hold themselves: none above their own.
 *
 * Never Owner, not even for one. The server refuses it since 22 Dec 2026: an owner offers the
 * organisation to a member, who says yes first (`community-life/org/ownership/[id].tsx`).
 */
export function assignableRoles(capabilities: OrganizationCapabilities): OrganizationMembershipRole[] {
  if (!capabilities.canManageMembers) return [];

  const own = rankOf(capabilities.role);

  return ROLE_CATALOGUE.map((entry) => entry.role).filter((role) => role !== 'Owner' && rankOf(role) <= own);
}

// ─────────────────────────────────────────────────────────────────────────────
// The Creator Studio role label
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The badge on Creator Studio's organisation card.
 *
 * `CreatorOrganization.userRole` is a display label, not a permission. It is
 * rendered on the card and used for the role filter chips, and nothing is
 * gated on it — the sheet behind the card reads
 * `useOrganizationCapabilities`.
 */
export function describeCreatorRole(role: CreatorOrganizationRole): {
  label: string;
  /** For `Icon`, never a `Text`: a name printed there reads as a word (VI-057). */
  iconName: IconName;
  canonical: OrganizationMembershipRole;
} {
  switch (role) {
    case 'owner':
      return { label: 'Owner', iconName: 'diamond-outline', canonical: 'Owner' };
    case 'manager':
      return { label: 'Manager', iconName: 'settings-outline', canonical: 'Administrator' };
    case 'moderator':
      return { label: 'Moderator', iconName: 'shield-checkmark-outline', canonical: 'Moderator' };
    case 'contributor':
      return { label: 'Contributor', iconName: 'pencil-outline', canonical: 'Member' };
  }
}
