/**
 * Who can make something for an organisation, as the app has it and as the server does — 23 Dec 2026.
 *
 * Four forms offer the organisations whose flag says that somebody may, each by its own flag. And
 * they tell somebody whose role does not include it whose does. The server sends what the reader's
 * own role includes and nothing of the others, so the app keeps its own copy of that.
 *
 * This reads both from the server's source: what it asks for before it makes each one, and which
 * roles have it. It fails when a route begins to ask for something else, and when a role is given
 * it or loses it. Either way a form would offer what the server refuses, or name the wrong people.
 */
import { ORGANIZATION_FORMS, type OrganizationForm } from '../domain/organization-forms';
import { backendSourceRoot } from './support/backend-checkout';

// Required locally with narrow signatures, as the sibling drift checks do.
const readFileSync: (path: string, encoding: string) => string = require('fs').readFileSync;
const join: (...parts: string[]) => string = require('path').join;

const BACKEND_SOURCE_ROOT = backendSourceRoot();
const describeAgainstBackend = BACKEND_SOURCE_ROOT === null ? describe.skip : describe;

const PROGRAMME = 'Diaspora.Modules.CommunityProgramme';
const source = (...file: string[]) => readFileSync(join(BACKEND_SOURCE_ROOT as string, ...file), 'utf8');

/** What the server asks for before it makes each one, and where. */
const ASKED: Record<OrganizationForm, { file: string[]; from: string; asks: string }> = {
  canManagePolls: {
    file: [PROGRAMME, 'Application', 'Polls', 'PollHandlers.cs'],
    from: 'class CreatePollCommandHandler',
    asks: 'OrganizationCapability.ManagePolls',
  },
  canManageVolunteers: {
    file: [PROGRAMME, 'Application', 'Volunteering', 'OpportunityHandlers.cs'],
    from: 'class CreateOpportunityCommandHandler',
    asks: 'OrganizationCapability.ManageVolunteers',
  },
  canManageCampaigns: {
    file: [PROGRAMME, 'Application', 'Financial', 'GivingSeams.cs'],
    from: 'Task<bool> CanManageCampaignsAsync(',
    asks: 'OrganizationCapability.ManageCampaigns',
  },
  // The one that asks for a role: this one, or a higher one.
  canManageEvents: {
    file: ['Diaspora.Modules.CommunityLife', 'Application', 'Series', 'CreateEventSeriesCommandHandler.cs'],
    from: 'Task<Result<Organization?>> ResolveHostAsync(',
    asks: 'MembershipRole.Organizer',
  },
};

/** The flags each role has, highest role first: what its arm of the server's `switch` sets to true. */
function flagsByRole(): [role: string, flags: string[]][] {
  const table = source(PROGRAMME, 'Domain', 'Capabilities', 'OrganizationCapabilities.cs');

  return [...table.matchAll(/^\s+(\w+) => new OrganizationCapabilities\s*\{([^}]*)\}/gm)].map(([, role, flags]) => [
    role,
    [...flags.matchAll(/\bCan(\w+) = true\b/g)].map(([, flag]) => `can${flag}`),
  ]);
}

const forms = Object.keys(ORGANIZATION_FORMS) as OrganizationForm[];

describeAgainstBackend('who can make something for an organisation', () => {
  it('reads what every role has', () => {
    const table = flagsByRole();

    expect(table.map(([role]) => role)).toEqual([
      'Owner',
      'Administrator',
      'Organizer',
      'Moderator',
      'Volunteer',
      'Member',
    ]);
    expect(table[0][1]).toHaveLength(10);
    expect(table[5][1]).toEqual([]);
  });

  it.each(forms)('names the roles that have %s, and no other', (form) => {
    const roles = flagsByRole().filter(([, flags]) => flags.includes(form));

    expect(ORGANIZATION_FORMS[form].roles).toEqual(roles.map(([role]) => role));
  });

  it.each(forms)('asks by %s for what the server asks for', (form) => {
    const { file, from, asks } = ASKED[form];
    const code = source(...file);
    const start = code.indexOf(from);

    expect(start).toBeGreaterThan(-1);
    expect(/\b(?:OrganizationCapability|MembershipRole)\.\w+/.exec(code.slice(start))?.[0]).toBe(asks);
    if (asks.startsWith('MembershipRole.')) {
      // The least role it takes is the least that has the flag.
      expect(ORGANIZATION_FORMS[form].roles.map((role) => `MembershipRole.${role}`).pop()).toBe(asks);
    }
  });
});
