import type { OrganizationMembershipRole } from '@/types/community-life';
import { CommunityCapabilities, type CommunityCapability } from './community-access';
import { whoseRoleIncludes, type CapabilityKey } from './organization-permissions';

/**
 * What somebody can make for an organisation, by the flag that lets them, and the words for it.
 *
 * `account` is what their own account has to allow before any role counts. What a form offers comes
 * from the flags the server sends. Whose role includes it, for telling somebody whose role does not,
 * is in `ROLE_CATALOGUE`. `organization-forms-drift` holds all three to the server.
 */
export const ORGANIZATION_FORMS = {
  canManagePolls: {
    account: CommunityCapabilities.CreatePoll,
    can: 'create a poll',
    doing: 'creating polls',
  },
  canManageVolunteers: {
    account: CommunityCapabilities.CreateOpportunity,
    can: 'post an opportunity',
    doing: 'posting opportunities',
  },
  canManageCampaigns: {
    account: CommunityCapabilities.CreateCampaign,
    can: 'run a campaign',
    doing: 'running campaigns',
  },
  canManageEvents: {
    account: CommunityCapabilities.CreateSeries,
    can: 'host an event',
    doing: 'hosting events',
  },
} as const satisfies Partial<
  Record<CapabilityKey, { account: CommunityCapability; can: string; doing: string }>
>;

/** One of them, by the flag that lets somebody make it. */
export type OrganizationForm = keyof typeof ORGANIZATION_FORMS;

/** What somebody reads whose role does not include it: that it does not, whose does, and what to do. */
export function roleDoesNotInclude(form: OrganizationForm): { title: string; message: string } {
  const { can, doing } = ORGANIZATION_FORMS[form];

  return {
    title: `Your role does not include ${doing}`,
    message:
      `An organisation’s ${whoseRoleIncludes(form)} can ${can} for it. ` +
      'If you think you should too, ask its owner or an administrator to change your role.',
  };
}

/**
 * Why nobody can host an event for an organisation now, and what somebody can do about it.
 *
 * The server takes an event only for one that is published. It wants that of nothing else here: a
 * draft can have a poll, an opportunity and a campaign.
 */
export function whyNoEvents({
  name,
  role,
  eventsBlockedBy,
}: {
  name: string;
  role: OrganizationMembershipRole;
  eventsBlockedBy: string | null;
}): { title: string; message: string; canPublish?: boolean } {
  switch (eventsBlockedBy) {
    case 'Draft': {
      const title = `${name} is still a draft`;
      // Its page, where it is published, opens to nobody else while it is one.
      return role === 'Owner' || role === 'Administrator'
        ? { title, message: 'Publish it before you host an event for it.', canPublish: true }
        : { title, message: 'Its owner or an administrator has to publish it before you can host an event for it.' };
    }
    case 'Submitted':
      return { title: `${name} is waiting for review`, message: 'You can host an event for it once it is published.' };
    case 'Suspended':
      return { title: `${name} is suspended`, message: 'You cannot host an event for it for now.' };
    case 'Archived':
      return { title: `${name} is archived`, message: 'You cannot host an event for it.' };
    default:
      // A reason that a later server gives.
      return { title: `${name} cannot have events now`, message: 'You cannot host an event for it for now.' };
  }
}
