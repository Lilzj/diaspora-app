/**
 * What the app calls somebody's role in an organisation, and which roles it offers to give — 24 Dec 2026.
 *
 * There were two lists of roles. One is the server's. The other had a Treasurer, which the server
 * does not have and refused each time, and no Volunteer, which it has: a volunteer was shown as a
 * member, and so was anybody whose role the app did not know.
 *
 * These open every screen that names somebody's role, on the real API client. Only the network is
 * stubbed.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, within } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { OrganizationManagementSheet } from '@/components/creator/organization/OrganizationManagementSheet';
import { OrganizationSwitcher } from '@/components/creator/OrganizationSwitcher';
import { CAPABILITY_LABELS, type CapabilityKey } from '@/lib/domain/organization-permissions';
import { apiClient } from '@/lib/transport/apiClient';
import type { OrganizationMembershipRole } from '@/types/community-life';
import type { CreatorOrganization } from '@/types/creator';
import CommunityLifeScreen from '../community-life/index';
import OrganizationDashboardScreen from '../community-life/dashboard/[id]';
import OrganizationPickerScreen from '../community-life/dashboard/index';
import OrganizationMembersScreen from '../community-life/dashboard/members';
import MembershipSetupScreen from '../community-life/membership/setup';
import {
  belonging,
  MY_ORGANISATIONS,
  ORG_ID,
  renderScreen,
  resetSession,
  role,
  signIn,
} from './support/community-life';

// The first render loads a whole screen through real hooks.
jest.setTimeout(60000);

const ROLL = `/communities/${ORG_ID}/memberships`;
const ORGANISATION = `/communities/organizations/${ORG_ID}`;

/** A role that the server has and this build does not know. */
const STEWARD = 'Steward' as OrganizationMembershipRole;

/** Somebody in the organisation's membership programme. No role is somebody who does not belong to it. */
const person = (displayName: string, as: OrganizationMembershipRole | null) => ({
  membershipId: `membership-${displayName}`,
  userId: `user-${displayName}`,
  displayName,
  tierId: 'tier',
  tierName: 'Standard',
  status: 'Active',
  role: as,
  organizationMembershipId: as && `belongs-${displayName}`,
  joinedAt: '2026-12-01T09:00:00+00:00',
  expiresAt: null,
  appliedAt: '2026-12-01T09:00:00+00:00',
});

let mock: MockAdapter;
let consoleError: jest.SpyInstance;

beforeEach(() => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: ORG_ID, organizationId: ORG_ID });
  signIn({ accountState: 'DiasporaVerified', residenceCountry: 'GB' });
  mock = new MockAdapter(apiClient);
});

afterEach(() => {
  mock.restore();
  consoleError.mockRestore();
  resetSession();
});

/** Whoever holds the phone has this role at `ORG_ID`, and these people are in its programme. */
function serve(mine: OrganizationMembershipRole, people: ReturnType<typeof person>[] = []) {
  mock.onGet(`${ORGANISATION}/capabilities`).reply(200, role(mine));
  mock.onGet(ROLL).reply(200, { data: { items: people, nextCursor: null, hasMore: false } });
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('Creator Studio', () => {
  const LEEDS: CreatorOrganization = {
    id: ORG_ID,
    name: 'Leeds Association',
    logo: 'https://example.test/logo.png',
    category: 'Community',
    userRole: 'owner',
    verified: false,
    membersCount: 0,
    followersCount: 0,
    unreadMessagesCount: 0,
    postsCount: 0,
    eventsCount: 0,
    description: '',
    permissions: [],
  };

  async function openTab(name: 'Members' | 'Roles') {
    renderScreen(<OrganizationManagementSheet organization={LEEDS} visible onClose={jest.fn()} />);
    fireEvent.press(await screen.findByRole('tab', { name }));
  }

  describe('the Members tab', () => {
    /** Opens somebody's row, where their role is changed. */
    const openRow = async (name: string) =>
      fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));

    /** The roles offered to whoever's row is open. */
    const offered = () =>
      screen
        .queryAllByRole('button', { name: /^Change \w+ to / })
        .map(({ props }) => (props.accessibilityLabel as string).replace(/^Change \w+ to /, ''));

    it('offers the roles that the server has, and nobody becomes an owner there', async () => {
      serve('Owner', [person('Kofi', 'Member')]);
      await openTab('Members');
      await openRow('Kofi');

      expect(offered()).toEqual(['Administrator', 'Organiser', 'Moderator', 'Volunteer']);
    });

    it('shows a volunteer as one', async () => {
      serve('Administrator', [person('Vera', 'Volunteer')]);
      await openTab('Members');

      expect(await screen.findByText(/^Volunteer · Standard/)).toBeTruthy();
      await openRow('Vera');
      expect(offered()).toEqual(['Administrator', 'Organiser', 'Moderator', 'Member']);
    });

    it('sends the server its own name for a role, and says it in the words of the app', async () => {
      const people = [person('Kofi', 'Member')];
      serve('Administrator', people);
      const change = `${ORGANISATION}/members/user-Kofi/role`;
      mock.onPost(change).reply(() => {
        people[0].role = 'Organizer';
        return [200, role('Organizer')];
      });
      await openTab('Members');
      await openRow('Kofi');

      press('Change Kofi to Organiser');
      expect(await screen.findByText('Change Kofi from Member to Organiser in Leeds Association?')).toBeTruthy();
      press('Change role');

      expect(await screen.findByText('Kofi is now an organiser.')).toBeTruthy();
      expect(await screen.findByText(/^Organiser · Standard/)).toBeTruthy();
      expect(mock.history.post.filter(({ url }) => url === change).map(({ data }) => JSON.parse(data))).toEqual([
        { role: 'Organizer' },
      ]);
    });

    it('offers an administrator no change to an owner, and an owner one', async () => {
      const owners = [person('Olu', 'Owner'), person('Ama', 'Owner')];
      serve('Administrator', owners);
      await openTab('Members');
      await openRow('Olu');

      expect(screen.getByText('Their role is higher than yours, so you cannot change it. An owner can.')).toBeTruthy();
      expect(offered()).toEqual([]);

      screen.unmount();
      serve('Owner', owners);
      await openTab('Members');
      await openRow('Olu');

      expect(offered()).toEqual(['Administrator', 'Organiser', 'Moderator', 'Volunteer', 'Member']);
    });

    it('shows a role it does not know as the server wrote it, and offers no other', async () => {
      serve('Owner', [person('Sam', STEWARD)]);
      await openTab('Members');

      expect(await screen.findByText(/^Steward · Standard/)).toBeTruthy();
      await openRow('Sam');
      expect(screen.getByText(/^This version of the app does not know their role/)).toBeTruthy();
      expect(offered()).toEqual([]);
    });

    it('offers no role to somebody who does not belong to the organisation, and says why', async () => {
      serve('Owner', [person('Nia', null)]);
      await openTab('Members');

      expect(await screen.findByText(/^No role · Standard/)).toBeTruthy();
      await openRow('Nia');
      expect(screen.getByText(/^They do not belong to the organisation itself, so they have no role here\./)).toBeTruthy();
      expect(offered()).toEqual([]);
      expect(screen.queryByRole('button', { name: 'Remove from organisation' })).toBeNull();
    });
  });

  describe('the Roles tab', () => {
    const NAMES = ['Owner', 'Administrator', 'Organiser', 'Moderator', 'Volunteer', 'Member'];
    /** Each role has a row that opens. */
    const rows = () => screen.getAllByRole('button', { name: new RegExp(`^(${NAMES.join('|')})\\.`) });

    it('lists the roles that the server has, and says of each what the server gives it', async () => {
      // Somebody who manages nothing reads no list of their own, so what is listed is the open role's.
      serve('Member');
      await openTab('Roles');
      expect(await screen.findByText('Roles in this organisation · 6')).toBeTruthy();

      expect(rows().map(({ props }) => props.accessibilityLabel.split('.')[0])).toEqual(NAMES);
      expect(screen.queryByText('Treasurer')).toBeNull();

      const flags = Object.keys(CAPABILITY_LABELS) as CapabilityKey[];
      const said: Record<string, CapabilityKey[]> = {};
      NAMES.forEach((name, index) => {
        fireEvent.press(rows()[index]);
        said[name] = flags.filter((flag) => screen.queryByText(CAPABILITY_LABELS[flag]));
      });

      const given = (name: OrganizationMembershipRole) => flags.filter((flag) => role(name).data[flag]);
      expect(said).toEqual({
        Owner: given('Owner'),
        Administrator: given('Administrator'),
        Organiser: given('Organizer'),
        Moderator: given('Moderator'),
        Volunteer: given('Volunteer'),
        Member: given('Member'),
      });
    });

    it('does not put a role it does not know down as another one', async () => {
      serve(STEWARD);
      await openTab('Roles');

      expect(await screen.findByText('Steward')).toBeTruthy();
      expect(screen.getByText(/^This version of the app has no description of your role/)).toBeTruthy();
      expect(screen.queryByText('Belongs to the organisation. No management rights.')).toBeNull();
    });
  });

  it('says on the timeline which role somebody has, where they have one', async () => {
    serve('Owner', [person('Vera', 'Volunteer'), person('Nia', null)]);
    renderScreen(<OrganizationManagementSheet organization={LEEDS} visible onClose={jest.fn()} />);

    expect(await screen.findByText(/^Joined · Volunteer · /)).toBeTruthy();
    expect(screen.getByText(/^Joined · \d/)).toBeTruthy();
  });
});

/** The role on an organisation's row, which is read out with its name. */
const inItsRow = (name: string, words: string) =>
  within(screen.getByRole('button', { name: `${name}. Your role: ${words}.` })).getByText(words);

describe.each([
  {
    list: 'Creator Studio',
    Screen: OrganizationSwitcher,
    roleIn: (_name: string, words: string) => screen.getByText(`Your role: ${words}`),
  },
  { list: 'the organisations somebody runs', Screen: OrganizationPickerScreen, roleIn: inItsRow },
  { list: 'the hub of Community Life', Screen: CommunityLifeScreen, roleIn: inItsRow },
])('$list', ({ Screen, roleIn }) => {
  it('names their role in each as the server has it, in the words of the app', async () => {
    mock.onGet(MY_ORGANISATIONS).reply(200, {
      data: [
        belonging('one', 'Leeds Association', 'Organizer'),
        belonging('two', 'Hull Choir', 'Volunteer'),
        belonging('three', 'York Elders', STEWARD),
      ],
    });
    renderScreen(<Screen />);

    expect(await screen.findByText('Leeds Association')).toBeTruthy();
    expect(roleIn('Leeds Association', 'Organiser')).toBeTruthy();
    expect(roleIn('Hull Choir', 'Volunteer')).toBeTruthy();
    expect(roleIn('York Elders', 'Steward')).toBeTruthy();
  });
});

describe('an organisation’s dashboard', () => {
  const FIGURES = /^Financial figures are limited to/;

  const open = (mine: OrganizationMembershipRole) => {
    serve(mine);
    mock.onGet(`${ORGANISATION}/dashboard`).reply(200, {
      data: {
        organizationId: ORG_ID,
        organizationName: 'Leeds Association',
        capabilities: role(mine).data,
        counts: {
          pendingMemberApplications: 0,
          activeMembers: 3,
          openOpportunities: 0,
          pendingVolunteerApplications: 0,
          openPolls: 0,
          recentAnnouncements: 0,
        },
        computedAt: '2026-12-24T09:00:00+00:00',
      },
    });
    renderScreen(<OrganizationDashboardScreen />);
  };

  it.each([
    ['Organizer', 'You are an organiser'],
    ['Volunteer', 'You are a volunteer'],
    [STEWARD, 'You are a steward'],
  ] as const)('says who sees the figures to somebody who does not, and what they are: %s', async (mine, youAre) => {
    open(mine);

    expect(await screen.findByText(youAre)).toBeTruthy();
    expect(await screen.findByText(FIGURES)).toHaveTextContent(
      'Financial figures are limited to the owner and administrators. Ask one of them if you need the figures.'
    );
    expect(screen.queryByText('Wallet')).toBeNull();
  });

  it.each(['Owner', 'Administrator'] as const)('leads somebody who does to the wallet: %s', async (mine) => {
    open(mine);

    fireEvent.press(await screen.findByRole('button', { name: 'Wallet. What people paid, and taking it out.' }));
    expect(router.push).toHaveBeenCalledWith(`/community-life/org/wallet/${ORG_ID}`);
    expect(screen.queryByText(FIGURES)).toBeNull();
  });

  it('names no role that there is not, where somebody runs none', async () => {
    mock.onGet(MY_ORGANISATIONS).reply(200, { data: [] });
    renderScreen(<OrganizationPickerScreen />);

    expect(await screen.findByText('You do not run an organisation')).toBeTruthy();
    expect(screen.queryByText(/treasurer/i)).toBeNull();
  });
});

describe('the people in its membership programme', () => {
  it('have the role that the server gives them, or none', async () => {
    serve('Owner', [person('Vera', 'Volunteer'), person('Omar', 'Organizer'), person('Nia', null)]);
    renderScreen(<OrganizationMembersScreen />);

    expect(await screen.findByText(/^Standard · Volunteer/)).toBeTruthy();
    expect(screen.getByText(/^Standard · Organiser/)).toBeTruthy();
    expect(screen.getByText(/^Standard · No role/)).toBeTruthy();
    expect(screen.queryByText(/· Member/)).toBeNull();
  });

  it('are managed by the roles that the server lets manage them', async () => {
    serve('Organizer');
    renderScreen(<OrganizationMembersScreen />);

    expect(await screen.findByText(/^Managing members is limited to the owner and administrators\./)).toBeTruthy();
  });

  it('join at a price that its owner and administrators set, and not its organisers', async () => {
    serve('Organizer');
    mock.onGet(new RegExp(`^/communities/${ORG_ID}/`)).reply(404);
    renderScreen(<MembershipSetupScreen />);

    expect(await screen.findByText('Only its owner and administrators can change this')).toBeTruthy();
  });
});
