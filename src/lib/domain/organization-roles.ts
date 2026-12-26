import type { OrganizationMembershipRole } from '@/types/community-life';

/**
 * What each role in an organisation is called, least to most. The server's `Organizer` is spelled as
 * the app does.
 */
const ROLE_WORDS: Record<OrganizationMembershipRole, string> = {
  Member: 'Member',
  Volunteer: 'Volunteer',
  Moderator: 'Moderator',
  Organizer: 'Organiser',
  Administrator: 'Administrator',
  Owner: 'Owner',
};

/** Every role the server has, least to most. `organization-forms-drift` holds it to the server's own. */
export const ORGANIZATION_ROLES = Object.keys(ROLE_WORDS) as OrganizationMembershipRole[];

/**
 * "Organiser". A role this build does not know is drawn as the server wrote it, and somebody in a
 * membership programme who does not belong to the organisation itself has "No role".
 */
export function organizationRoleWords(role: OrganizationMembershipRole | null): string {
  return role === null ? 'No role' : ROLE_WORDS[role] ?? role;
}

/** Whether the first role is above the second, in the server's order. */
export function isBiggerRole(role: OrganizationMembershipRole, than: OrganizationMembershipRole): boolean {
  return ORGANIZATION_ROLES.indexOf(role) > ORGANIZATION_ROLES.indexOf(than);
}

/** "an organiser", for the middle of a sentence. */
export function asOrganizationRole(role: OrganizationMembershipRole): string {
  const words = organizationRoleWords(role).toLowerCase();
  return `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`;
}
