/**
 * The roles in an organisation, and who can make something for one, as the app has them and as the
 * server does — 23 Dec 2026.
 *
 * The server sends what the reader's own role includes and nothing of the others, so the app keeps
 * its own copy of that. It goes by it to say what each role includes, to tell somebody whose role
 * does not include something whose does, and to offer only the roles that somebody may give. It had a
 * second list until 24 Dec 2026, with a role that the server does not have and without one it has.
 *
 * And four forms offer the organisations whose flag says that somebody may, each by its own flag. The
 * server asks about their account before their role. The app let an account that is not verified fill
 * in three of the four forms until 24 Dec 2026, and the server refused them then.
 *
 * An organisation's people are managed the same way: the account first, then the role. Until 25 Dec
 * 2026 their list asked for neither, and nobody could change a role there.
 *
 * An event is refused for an organisation in some of the states it can be in as well, whatever
 * anybody's role there. The list names the state, and the form says what it means.
 *
 * This reads all of it from the server's source. It fails when a role is added, goes or changes
 * places, when one is given something or loses it, when the rule for changing a role is another,
 * when a route begins to ask for something else, of a role or of an account, and when there is one
 * more state without events. In each case the app would offer what the server refuses, name the
 * wrong people, or not say why.
 */
import { refusalReason } from '../api/community-life-api';
import { CommunityCapabilities, checkCommunityAccess } from '../domain/community-access';
import { AccessTier, toAccessTier } from '../domain/financial-access';
import { ORGANIZATION_FORMS, isStoppedBy, whyNotNow, type OrganizationForm } from '../domain/organization-forms';
import { ROLE_CATALOGUE, type CapabilityKey } from '../domain/organization-permissions';
import { ORGANIZATION_ROLES, isBiggerRole } from '../domain/organization-roles';
import { FinancialError } from '../transport/financial-errors';
import { backendSourceRoot } from './support/backend-checkout';

// Required locally with narrow signatures, as the sibling drift checks do.
const readFileSync: (path: string, encoding: string) => string = require('fs').readFileSync;
const join: (...parts: string[]) => string = require('path').join;

const BACKEND_SOURCE_ROOT = backendSourceRoot();
const describeAgainstBackend = BACKEND_SOURCE_ROOT === null ? describe.skip : describe;

const PROGRAMME = 'Diaspora.Modules.CommunityProgramme';
const ORGANISATIONS = 'Diaspora.Modules.CommunityLife';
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
    file: [ORGANISATIONS, 'Application', 'Series', 'CreateEventSeriesCommandHandler.cs'],
    from: 'Task<Result<Organization?>> ResolveHostAsync(',
    asks: 'MembershipRole.Organizer',
  },
};

/** A command, and where the permission it asks for says which accounts hold it. */
interface Command {
  command: string;
  file: string[];
  permissions: string[];
}

/** The one that makes each thing. */
const COMMANDS: Record<OrganizationForm, Command> = {
  canManagePolls: {
    command: 'CreatePollCommand',
    file: ASKED.canManagePolls.file,
    permissions: [PROGRAMME, 'Authorization', 'CommunityProgrammeContributors.cs'],
  },
  canManageVolunteers: {
    command: 'CreateOpportunityCommand',
    file: ASKED.canManageVolunteers.file,
    permissions: [PROGRAMME, 'Authorization', 'CommunityProgrammeContributors.cs'],
  },
  canManageCampaigns: {
    command: 'CreateCampaignCommand',
    file: ['Diaspora.Modules.Financial', 'Application', 'Campaigns', 'CampaignContracts.cs'],
    permissions: ['Diaspora.Modules.Financial', 'Authorization', 'FinancialPermissionContributor.cs'],
  },
  canManageEvents: {
    command: 'CreateEventSeriesCommand',
    file: [ORGANISATIONS, 'Application', 'Series', 'CreateEventSeriesCommand.cs'],
    permissions: [ORGANISATIONS, 'Authorization', 'CommunityLifePermissionContributor.cs'],
  },
};

/** What the server does about somebody who belongs, that the list of an organisation's people offers. */
const ABOUT_A_MEMBER = ['ChangeMemberRole', 'RemoveMember', 'RestoreMember'].map(
  (what): Command => ({
    command: `${what}Command`,
    file: [ORGANISATIONS, 'Application', 'Memberships', `${what}Command.cs`],
    permissions: [ORGANISATIONS, 'Authorization', 'CommunityLifePermissionContributor.cs'],
  })
);

/** The accounts that the server takes a command from: those that hold the permission it asks for. */
function accountsAskedFor({ command, file, permissions }: Command) {
  const [before] = source(...file).split(`public sealed record ${command} `);
  // Its own attributes, which stand after the end of the type before it.
  const attributes = before.slice(before.lastIndexOf('\n}') + 1);
  const permission = /\[RequirePermission\((\w+\.\w+)\)\]/.exec(attributes)?.[1];
  const [, definition = ''] = source(...permissions).split(`${permission},`);
  const least = /^[^;]*?MinimumTier = AccessTier\.(\w+)/.exec(definition)?.[1];

  return {
    /** The least tier. Undefined where none was found, which is no account at all. */
    least: AccessTier[least as keyof typeof AccessTier],
    evenRestricted: /^[^;]*?GrantedWhenRestricted = true/.test(definition),
  };
}

/** One account of each tier, and one that is restricted. */
const ACCOUNTS = ['PhoneVerified', 'LimitedAccess', 'VerificationUnderReview', 'DiasporaVerified', 'Restricted'] as const;

/** Those that the server takes a command from. */
function accountsTaken(command: Command) {
  const { least, evenRestricted } = accountsAskedFor(command);
  expect(least).toBeGreaterThan(AccessTier.Anonymous);

  return ACCOUNTS.filter((state) => (state === 'Restricted' ? evenRestricted : toAccessTier(state) >= least));
}

/** The states of an organisation that the server does not take an event in, in its own order. */
function statesWithoutEvents(): string[] {
  const states = source(ORGANISATIONS, 'Domain', 'Enums', 'OrganizationStatus.cs');
  const rules = source(ORGANISATIONS, 'Domain', 'Policies', 'OrganizationStatusTransitions.cs');
  const [, rule = ''] = rules.split('static bool AcceptsEvents(');
  const taken = [...rule.slice(0, rule.indexOf(';')).matchAll(/OrganizationStatus\.(\w+)/g)].map(([, state]) => state);

  return [...states.matchAll(/^\s+(\w+) = \d+/gm)].map(([, state]) => state).filter((state) => !taken.includes(state));
}

/** The flags each role has, highest role first: what its arm of the server's `switch` sets to true. */
function flagsByRole(): [role: string, flags: string[]][] {
  const table = source(PROGRAMME, 'Domain', 'Capabilities', 'OrganizationCapabilities.cs');

  return [...table.matchAll(/^\s+(\w+) => new OrganizationCapabilities\s*\{([^}]*)\}/gm)].map(([, role, flags]) => [
    role,
    [...flags.matchAll(/\bCan(\w+) = true\b/g)].map(([, flag]) => `can${flag}`),
  ]);
}

/** The server's roles, least to most: every rule of its that compares two goes by these numbers. */
function rolesInOrder(): string[] {
  const roles = source(ORGANISATIONS, 'Domain', 'Enums', 'MembershipRole.cs');

  return [...roles.matchAll(/^\s+(\w+) = (\d+)\b/gm)]
    .sort(([, , one], [, , other]) => Number(one) - Number(other))
    .map(([, role]) => role);
}

/** The least role that has a flag, by the app's copy. */
const leastWith = (flag: CapabilityKey) =>
  ROLE_CATALOGUE.filter(({ capabilities }) => capabilities.includes(flag)).at(-1)?.role;

const forms = Object.keys(ORGANIZATION_FORMS) as OrganizationForm[];

describeAgainstBackend('the roles in an organisation', () => {
  it('are the server’s, least to most', () => {
    expect(ORGANIZATION_ROLES).toEqual(rolesInOrder());
  });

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

  it('include what the server gives each of them, and nothing else', () => {
    const inOneOrder = (role: string, flags: string[]) => [role, [...flags].sort()];

    expect(ROLE_CATALOGUE.map(({ role, capabilities }) => inOneOrder(role, capabilities))).toEqual(
      flagsByRole().map(([role, flags]) => inOneOrder(role, flags))
    );
  });

  // The rule itself is written out in `organization-permissions.test.ts`, and the app's held to it.
  it('are changed by the rule that the app offers them by', () => {
    const code = source(ORGANISATIONS, 'Application', 'Memberships', 'ChangeMemberRoleCommandHandler.cs');

    // Who may at all: the least role that manages members is the least that it takes.
    expect(/RequireRoleAsync\(\s*membership\.OrganizationId, MembershipRole\.(\w+),/.exec(code)?.[1]).toBe(
      leastWith('canManageMembers')
    );
    // To no role above their own, and from none.
    expect(code).toMatch(/return role <= callerMembership\.Role && membership\.Role <= callerMembership\.Role\s*\? Result\.Success\(\)/);
    // Never to an owner, and never from the last one.
    expect(code).toMatch(
      /if \(role == MembershipRole\.Owner && membership\.Role != MembershipRole\.Owner\)\s*\{\s*return [^;]*OwnershipMustBeOffered\)/
    );
    expect(code).toMatch(/if \(lastOwner\)\s*\{\s*return [^;]*LastOwner\)/);
  });

  it.each(ABOUT_A_MEMBER)('are managed with the accounts that the server takes: $command', (command) => {
    expect(
      ACCOUNTS.filter((state) => checkCommunityAccess(CommunityCapabilities.ManageMembers, state, true).allowed)
    ).toEqual(accountsTaken(command));
  });

  // Whoever changes a role reads first whether Diaspora says so to the person.
  it('are told of as the app says: a bigger one, and no smaller one', () => {
    const code = source(ORGANISATIONS, 'Application', 'EventHandlers', 'OrganizationRoleNoticeEventHandler.cs');
    const [, unless = ''] = /if \(([^{]*)\)\s*\{\s*return;/.exec(code) ?? [];

    expect(unless.split('||').map((reason) => reason.trim())).toEqual([
      'domainEvent.Status != MembershipStatus.Active',
      'domainEvent.CurrentRole <= domainEvent.PreviousRole',
      'domainEvent.ChangedBy == domainEvent.MemberUserId',
    ]);
    expect(isBiggerRole('Organizer', 'Member')).toBe(true);
    expect(isBiggerRole('Organizer', 'Organizer')).toBe(false);
    expect(isBiggerRole('Organizer', 'Administrator')).toBe(false);
  });
});

describeAgainstBackend('who can make something for an organisation', () => {
  it.each(forms)('takes the accounts for %s that the server takes', (form) => {
    expect(
      ACCOUNTS.filter((state) => checkCommunityAccess(ORGANIZATION_FORMS[form].account, state, true).allowed)
    ).toEqual(accountsTaken(COMMANDS[form]));
  });

  it('has words for every state the server takes no event in', () => {
    const titles = statesWithoutEvents().map(
      (eventsBlockedBy) => whyNotNow({ name: 'It', role: 'Owner', eventsBlockedBy }, 'host an event').title
    );

    expect(titles).toEqual(['It is still a draft', 'It is waiting for review', 'It is suspended', 'It is archived']);
  });

  it('is stopped by what stops it on the server, which for most of them is less than stops an event', () => {
    const access = source(PROGRAMME, 'Application', 'Services', 'CommunityProgrammeAccessService.cs');
    const [, rule = ''] = access.split('Task<Result> RequireCapabilityForNewAsync(');
    const away = [...rule.slice(0, rule.indexOf('};')).matchAll(/EventsBlockedBy: "(\w+)"/g)].map(([, state]) => state);

    expect(away).toHaveLength(2);
    for (const flag of [...forms, 'canPublishAnnouncements'] as const) {
      expect(statesWithoutEvents().filter((state) => isStoppedBy(flag, state))).toEqual(
        flag === 'canManageEvents' ? statesWithoutEvents() : away
      );
    }
  });

  it.each([
    ['polls', [PROGRAMME, 'Application', 'Polls', 'PollHandlers.cs']],
    ['opportunities', [PROGRAMME, 'Application', 'Volunteering', 'OpportunityHandlers.cs']],
    ['announcements', [PROGRAMME, 'Application', 'Announcements', 'AnnouncementHandlers.cs']],
  ])('asks that of new %s', (_what, file) => {
    expect(source(...file)).toContain('_access.RequireCapabilityForNewAsync(');
  });

  // The codes that the app keeps the server's own sentence for. Any other reads "already handled".
  it('repeats what the server says about an organisation that is away', () => {
    const codes = source(PROGRAMME, 'CommunityProgrammeErrorCodes.cs');
    const suffixes = [...codes.matchAll(/Organization(?:Suspended|Archived|NotActive) = Prefix \+ "([^"]+)"/g)];
    const away = suffixes.map(([, suffix]) => `communities${suffix}`);

    expect(codes).toContain('const string Prefix = "communities"');
    expect(away).toHaveLength(3);
    for (const code of away) {
      const refusal = new FinancialError({
        kind: 'conflict', code, message: 'Why not.', isRetryable: false, isTerminal: false, isIndeterminate: false,
      });
      expect([code, refusalReason(refusal)]).toEqual([code, 'Why not.']);
    }
  });

  // An answer without the field reads as one that takes sign-ups, so a renamed one would go unnoticed.
  // `signing-up-while-away.test.tsx` shows that the pages read these names.
  it.each([
    ['EventResponse', 'CannotRsvpReason', ORGANISATIONS, 'EventResponse.cs'],
    ['EventOccurrenceResponse', 'CannotRsvpReason', ORGANISATIONS, 'EventOccurrenceResponse.cs'],
    ['MembershipProgrammeResponse', 'CannotApplyReason', PROGRAMME, 'CommunityProgrammeResponses.cs'],
  ])('is told in %s why nobody signs up or applies for now', (name, field, module, file) => {
    const [, body] = source(module, 'Contracts', 'V1', 'Responses', file).split(`public sealed record ${name}`);

    expect(body?.split('public sealed record ')[0]).toContain(`public string? ${field} {`);
  });

  it.each(forms)('asks by %s for what the server asks for', (form) => {
    const { file, from, asks } = ASKED[form];
    const code = source(...file);
    const start = code.indexOf(from);

    expect(start).toBeGreaterThan(-1);
    expect(/\b(?:OrganizationCapability|MembershipRole)\.\w+/.exec(code.slice(start))?.[0]).toBe(asks);
    if (asks.startsWith('MembershipRole.')) {
      // The least role it takes is the least that has the flag.
      expect(`MembershipRole.${leastWith(form)}`).toBe(asks);
    }
  });
});
