import type { OrganizationMembershipRole } from '@/types/community-life';

/** What each role in an organisation is called. The server's `Organizer` is spelled as the app does. */
const ROLE_WORDS: Record<OrganizationMembershipRole, string> = {
  Member: 'Member',
  Volunteer: 'Volunteer',
  Moderator: 'Moderator',
  Organizer: 'Organiser',
  Administrator: 'Administrator',
  Owner: 'Owner',
};

/** "Organiser". A role this build does not know is drawn as the server wrote it. */
export function organizationRoleWords(role: OrganizationMembershipRole): string {
  return ROLE_WORDS[role] ?? role;
}

/** "an organiser", for the middle of a sentence. */
export function asOrganizationRole(role: OrganizationMembershipRole): string {
  const words = organizationRoleWords(role).toLowerCase();
  return `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`;
}
