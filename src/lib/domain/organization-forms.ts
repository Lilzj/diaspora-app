import type { OrganizationMembershipRole } from '@/types/community-life';
import type { CapabilityKey } from './organization-permissions';
import { organizationRoleWords } from './organization-roles';

/**
 * What somebody can make for an organisation, by the flag that lets them, and the words for it.
 *
 * `roles` says whose role includes it, for telling somebody whose role does not. What a form offers
 * comes from the flags the server sends, and never from here. `organization-forms-drift` holds it to
 * the server's own table.
 */
export const ORGANIZATION_FORMS = {
  canManagePolls: {
    can: 'create a poll',
    doing: 'creating polls',
    roles: ['Owner', 'Administrator', 'Organizer', 'Moderator'],
  },
  canManageVolunteers: {
    can: 'post an opportunity',
    doing: 'posting opportunities',
    roles: ['Owner', 'Administrator', 'Organizer'],
  },
  canManageCampaigns: {
    can: 'run a campaign',
    doing: 'running campaigns',
    roles: ['Owner', 'Administrator'],
  },
  canManageEvents: {
    can: 'host an event',
    doing: 'hosting events',
    roles: ['Owner', 'Administrator', 'Organizer'],
  },
} as const satisfies Partial<
  Record<CapabilityKey, { can: string; doing: string; roles: readonly OrganizationMembershipRole[] }>
>;

/** One of them, by the flag that lets somebody make it. */
export type OrganizationForm = keyof typeof ORGANIZATION_FORMS;

/** What somebody reads whose role does not include it: that it does not, whose does, and what to do. */
export function roleDoesNotInclude(form: OrganizationForm): { title: string; message: string } {
  const { can, doing, roles } = ORGANIZATION_FORMS[form];
  const who = roles.map((role) => (role === 'Owner' ? 'owner' : `${organizationRoleWords(role).toLowerCase()}s`));

  return {
    title: `Your role does not include ${doing}`,
    message:
      `An organisation’s ${who.slice(0, -1).join(', ')} and ${who[who.length - 1]} can ${can} for it. ` +
      'If you think you should too, ask its owner or an administrator to change your role.',
  };
}
