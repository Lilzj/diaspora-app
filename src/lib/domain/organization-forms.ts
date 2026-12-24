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
