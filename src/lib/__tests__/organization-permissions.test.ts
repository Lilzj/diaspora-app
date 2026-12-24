// ─────────────────────────────────────────────────────────────────────────────
// Organisation permissions — §23, §37
//
// The rules about changing a role are the part of this module that draws a
// control: every other function is presentation, but what `canChangeRole` and
// `assignableRoles` let through is a button, and one the server refuses must not
// be there.
//
// So these tests are mostly about refusals — the cases where a control must not
// be drawn — rather than about the happy path. What is left is compared with the
// server's own rule for every caller, member and role.
// ─────────────────────────────────────────────────────────────────────────────

import {
  CAPABILITY_ORDER,
  ROLE_CATALOGUE,
  assignableRoles,
  canChangeRole,
  canRemoveMember,
  describeCreatorRole,
  describeRole,
  isReadOnly,
  splitCapabilities,
  whoseRoleIncludes,
  type CapabilityKey,
} from '../domain/organization-permissions';
import { ORGANIZATION_ROLES } from '../domain/organization-roles';
import type { OrganizationCapabilities } from '@/types/community-advanced';
import type { OrganizationMembershipRole } from '@/types/community-life';

function caps(overrides: Partial<OrganizationCapabilities> = {}): OrganizationCapabilities {
  return {
    organizationId: 'org-1',
    role: 'Member',
    canManageMembers: false,
    canApproveMembers: false,
    canManageTiers: false,
    canManageEvents: false,
    canManageCampaigns: false,
    canManageVolunteers: false,
    canManagePolls: false,
    canPublishAnnouncements: false,
    canViewAnalytics: false,
    canViewFinancials: false,
    ...overrides,
  };
}

const owner = caps({
  role: 'Owner',
  canManageMembers: true,
  canApproveMembers: true,
  canManageTiers: true,
  canManageEvents: true,
  canManageCampaigns: true,
  canManageVolunteers: true,
  canManagePolls: true,
  canPublishAnnouncements: true,
  canViewAnalytics: true,
  canViewFinancials: true,
});

const organizer = caps({
  role: 'Organizer',
  canManageEvents: true,
  canManageVolunteers: true,
  canManagePolls: true,
  canPublishAnnouncements: true,
  canViewAnalytics: true,
});

const administrator = caps({ ...owner, role: 'Administrator' });

const member = caps({ role: 'Member' });

/** A role that the server has and this build does not know. */
const STEWARD = 'Steward' as OrganizationMembershipRole;

const asMember = (role: OrganizationMembershipRole | null, userId = 'u-1') => ({ userId, role });

// ─────────────────────────────────────────────────────────────────────────────

describe('splitCapabilities', () => {
  it('accounts for every flag exactly once', () => {
    const { granted, withheld } = splitCapabilities(organizer);
    expect(granted.length + withheld.length).toBe(CAPABILITY_ORDER.length);
    expect(new Set([...granted, ...withheld]).size).toBe(CAPABILITY_ORDER.length);
  });

  it('puts the granted flags in catalogue order, not fetch order', () => {
    const { granted } = splitCapabilities(organizer);
    const positions = granted.map((key) => CAPABILITY_ORDER.indexOf(key));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});

describe('isReadOnly', () => {
  it('is true for a plain member', () => {
    expect(isReadOnly(member)).toBe(true);
  });

  it('is false as soon as one capability is granted', () => {
    expect(isReadOnly(caps({ canViewAnalytics: true }))).toBe(false);
  });

  it('is false for an owner', () => {
    expect(isReadOnly(owner)).toBe(false);
  });
});

describe('canChangeRole — owner protection', () => {
  it('refuses when the caller cannot manage members', () => {
    const verdict = canChangeRole(asMember('Moderator'), { capabilities: organizer, ownerCount: 2 });
    expect(verdict.allowed).toBe(false);
  });

  it('refuses to demote the only owner', () => {
    const verdict = canChangeRole(asMember('Owner'), { capabilities: owner, ownerCount: 1 });
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) expect(verdict.reason).toMatch(/only owner/i);
  });

  it('refuses when no owner is loaded at all, rather than assuming there is another', () => {
    // A paged roster that has not yet loaded an owner reports zero. Zero is not
    // evidence of a second owner, so it must refuse for the same reason one does.
    const verdict = canChangeRole(asMember('Owner'), { capabilities: owner, ownerCount: 0 });
    expect(verdict.allowed).toBe(false);
  });

  it('allows demoting an owner when a second one exists', () => {
    const verdict = canChangeRole(asMember('Owner'), { capabilities: owner, ownerCount: 2 });
    expect(verdict.allowed).toBe(true);
  });

  it('refuses an owner changing their own owner role even with a second owner', () => {
    const verdict = canChangeRole(asMember('Owner', 'me'), {
      capabilities: owner,
      ownerCount: 3,
      selfUserId: 'me',
    });
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) expect(verdict.reason).toMatch(/transfer ownership/i);
  });

  it('allows an owner to change a non-owner', () => {
    expect(canChangeRole(asMember('Member'), { capabilities: owner, ownerCount: 1 }).allowed).toBe(
      true,
    );
  });

  it('refuses an administrator an owner, however many there are, and says who can', () => {
    const verdict = canChangeRole(asMember('Owner'), { capabilities: administrator, ownerCount: 5 });
    expect(verdict).toEqual({ allowed: false, reason: expect.stringMatching(/higher than yours.*An owner can/) });
  });
});

describe('canChangeRole — nothing to go by', () => {
  it('refuses for somebody who does not belong to the organisation: they have no role to change', () => {
    const verdict = canChangeRole(asMember(null), { capabilities: owner, ownerCount: 2 });
    expect(verdict).toEqual({ allowed: false, reason: expect.stringMatching(/do not belong.*join it first/) });
  });

  it('refuses where it does not know their role, and does not take it for the lowest', () => {
    const verdict = canChangeRole(asMember(STEWARD), { capabilities: owner, ownerCount: 2 });
    expect(verdict).toEqual({ allowed: false, reason: expect.stringMatching(/does not know their role/) });
  });

  it('refuses where it does not know the caller’s, though the server says they manage members', () => {
    const steward = caps({ role: STEWARD, canManageMembers: true });
    const verdict = canChangeRole(asMember('Member'), { capabilities: steward, ownerCount: 2 });
    expect(verdict).toEqual({ allowed: false, reason: expect.stringMatching(/does not know your role/) });
    expect(assignableRoles(steward)).toEqual([]);
  });
});

describe('the roles offered', () => {
  const rank = (role: OrganizationMembershipRole) => ORGANIZATION_ROLES.indexOf(role);

  /**
   * Whether the server makes a change, as its `ChangeMemberRoleCommandHandler` has it: only an
   * administrator or an owner, to no role above their own and from none, never to an owner, and
   * never from the last one. `organization-forms-drift` checks that it still says so.
   */
  const serverTakes = (
    caller: OrganizationMembershipRole,
    from: OrganizationMembershipRole,
    to: OrganizationMembershipRole,
    owners: number
  ) =>
    rank(caller) >= rank('Administrator') &&
    rank(to) <= rank(caller) &&
    rank(from) <= rank(caller) &&
    to !== 'Owner' &&
    (from !== 'Owner' || owners > 1);

  it.each([1, 2])('are those the server takes, whoever asks, about whomever, with %i owners', (owners) => {
    for (const caller of ORGANIZATION_ROLES) {
      const flags = Object.fromEntries((describeRole(caller)?.capabilities ?? []).map((flag) => [flag, true]));
      const capabilities = caps({ ...flags, role: caller });

      for (const from of ORGANIZATION_ROLES) {
        const others = ORGANIZATION_ROLES.filter((role) => role !== from);
        const offered = canChangeRole(asMember(from), { capabilities, ownerCount: owners }).allowed
          ? others.filter((role) => assignableRoles(capabilities).includes(role))
          : [];

        expect({ caller, from, offered }).toEqual({
          caller,
          from,
          offered: others.filter((to) => serverTakes(caller, from, to, owners)),
        });
      }
    }
  });
});

describe('canRemoveMember', () => {
  it('never allows removing an owner, however many there are', () => {
    expect(canRemoveMember(asMember('Owner'), { capabilities: owner, ownerCount: 5 }).allowed).toBe(
      false,
    );
  });

  it('refuses when the caller cannot manage members', () => {
    expect(
      canRemoveMember(asMember('Member'), { capabilities: member, ownerCount: 2 }).allowed,
    ).toBe(false);
  });

  it('refuses for somebody who does not belong: there is nobody to remove', () => {
    expect(canRemoveMember(asMember(null), { capabilities: owner, ownerCount: 2 }).allowed).toBe(false);
  });

  it('refuses self-removal, which is a membership action rather than a roster one', () => {
    const verdict = canRemoveMember(asMember('Moderator', 'me'), {
      capabilities: owner,
      ownerCount: 2,
      selfUserId: 'me',
    });
    expect(verdict.allowed).toBe(false);
  });

  it('allows an owner to remove an ordinary member', () => {
    expect(
      canRemoveMember(asMember('Member'), { capabilities: owner, ownerCount: 1, selfUserId: 'me' })
        .allowed,
    ).toBe(true);
  });
});

describe('assignableRoles', () => {
  it('is empty without canManageMembers, whatever the role name says', () => {
    expect(assignableRoles(caps({ role: 'Owner' }))).toEqual([]);
  });

  it('makes nobody the owner, not even for an owner', () => {
    // The server refuses it: whoever is asked says yes first.
    expect(assignableRoles(owner)).not.toContain('Owner');
    expect(assignableRoles(owner)).toHaveLength(ROLE_CATALOGUE.length - 1);
  });

  it('withholds Owner from anyone who is not one', () => {
    expect(assignableRoles(administrator)).toEqual([
      'Administrator',
      'Organizer',
      'Moderator',
      'Volunteer',
      'Member',
    ]);
  });
});

describe('describeRole', () => {
  it('finds every role in the catalogue', () => {
    for (const entry of ROLE_CATALOGUE) {
      expect(describeRole(entry.role)?.role).toBe(entry.role);
    }
  });

  it('puts neither no role nor one it does not know down as Member', () => {
    expect(describeRole(null)).toBeUndefined();
    expect(describeRole(undefined)).toBeUndefined();
    expect(describeRole(STEWARD)).toBeUndefined();
  });

  it('gives Member no capabilities', () => {
    expect(describeRole('Member')?.capabilities).toEqual([]);
  });

  it('gives Owner all of them', () => {
    expect(describeRole('Owner')?.capabilities).toHaveLength(CAPABILITY_ORDER.length);
  });

  /** What a description calls each thing that a role lets somebody do. */
  const CALLED: Record<CapabilityKey, RegExp> = {
    canManageMembers: /\bmembers\b/i,
    canApproveMembers: /\bapplications?\b/i,
    canManageTiers: /\b(tiers|prices)\b/i,
    canPublishAnnouncements: /\bposts\b/i,
    // Helping out at events, as a volunteer does, is not running them.
    canManageEvents: /\bruns\b.*\bevents\b/i,
    canManageCampaigns: /\b(fundraising|campaigns)\b/i,
    canManageVolunteers: /\bvolunteering\b/i,
    canManagePolls: /\bpolls\b/i,
    canViewAnalytics: /\banalytics\b/i,
    canViewFinancials: /\b(money|financial)\b/i,
  };

  // An owner's and an administrator's say "full control" and "everything", and list nothing.
  it.each(['Organizer', 'Moderator', 'Volunteer', 'Member'] as const)(
    'names what %s includes, and nothing that it does not',
    (role) => {
      const about = describeRole(role);
      expect(CAPABILITY_ORDER.filter((flag) => CALLED[flag].test(about?.description ?? ''))).toEqual(
        about?.capabilities
      );
    }
  );
});

describe('whoseRoleIncludes', () => {
  it.each([
    ['canViewFinancials', 'owner and administrators'],
    ['canManageEvents', 'owner, administrators and organisers'],
    ['canManagePolls', 'owner, administrators, organisers and moderators'],
  ] as const)('names them for %s, highest first', (flag, who) => {
    expect(whoseRoleIncludes(flag)).toBe(who);
  });
});

describe('describeCreatorRole', () => {
  it('maps every creator label onto a canonical role', () => {
    const canonical = ROLE_CATALOGUE.map((entry) => entry.role);
    for (const role of ['owner', 'manager', 'moderator', 'contributor'] as const) {
      expect(canonical).toContain(describeCreatorRole(role).canonical);
    }
  });

  it('maps contributor to Member, not to a management role', () => {
    // A contributor badge on the card must not read as management. The card is
    // a label; the sheet behind it reads the fetched capability set.
    expect(describeCreatorRole('contributor').canonical).toBe('Member');
    expect(describeRole(describeCreatorRole('contributor').canonical)?.capabilities).toEqual([]);
  });
});
