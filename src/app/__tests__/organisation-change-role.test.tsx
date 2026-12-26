/**
 * Giving somebody another role in an organisation — 25 Dec 2026.
 *
 * The app told people to ask an administrator for another role, and no screen let an administrator
 * give them one.
 *
 * The server decides by the reader's account first, and then by their role. Both have to be known
 * before a role is offered, and what is not known yet is not a no.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { Text } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useOrganizationMembers } from '@/hooks/community-life';
import { apiClient } from '@/lib/transport/apiClient';
import type { OrganizationMembershipRole, OrganizationMembershipWire } from '@/types/community-life';
import OrganizationPeopleScreen from '../community-life/org/members/[id]';
import {
  CAPABILITIES,
  ME,
  MEMBERS,
  ORG_ID,
  listOf,
  membership,
  refusal,
  renderScreen,
  resetSession,
  role,
  serveMembers,
  signIn,
} from './support/community-life';

// The first render loads a whole screen through real hooks.
jest.setTimeout(60000);

const ROLE = new RegExp(`^${MEMBERS}/([^/]+)/role$`);
const UNCHECKED = 'We could not check whether you can change roles';

let mock: MockAdapter;

/** The organisation's people, the reader among them in this role. */
const everybody = (mine: OrganizationMembershipRole) => [
  membership({ membershipId: 'mine', memberUserId: ME, displayName: 'Rita Reader', role: mine }),
  membership({ membershipId: 'femi', displayName: 'Femi Founder', role: 'Owner' }),
  membership({ membershipId: 'ada', displayName: 'Ada Admin', role: 'Administrator' }),
  membership({ membershipId: 'ben', displayName: 'Ben Member' }),
];

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: ORG_ID });
  signIn({ accountState: 'DiasporaVerified' });
});

afterEach(() => {
  mock.restore();
  resetSession();
});

/** Changes a role as the server does. Its answer is the membership, and names nobody. */
const takeChanges = (people: OrganizationMembershipWire[]) =>
  mock.onPut(ROLE).reply(({ url, data }) => {
    const person = people.find(({ membershipId }) => membershipId === ROLE.exec(url ?? '')?.[1])!;
    person.role = JSON.parse(data).role;
    return [200, { data: { ...person, displayName: null } }];
  });

/** The reader has this role, and these people belong. */
function serve(mine: OrganizationMembershipRole, people = everybody(mine)) {
  mock.onGet(CAPABILITIES).reply(200, role(mine));
  takeChanges(serveMembers(mock, people));
  return people;
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const show = (list: string) => fireEvent.press(screen.getByRole('radio', { name: list }));

/** Opens the screen on its members. It opens on who is waiting. */
async function openMembers(beside?: React.ReactNode) {
  renderScreen(
    <>
      {beside}
      <OrganizationPeopleScreen />
    </>
  );
  await screen.findByText('Nobody is waiting', {}, { timeout: 40000 });
  show('Members');
  await screen.findAllByText(/ · joined /);
}

/** Pulls the list down, which reads everything on the screen again. */
const pullDown = () => act(async () => screen.UNSAFE_getByType(FlashList).props.refreshControl?.props.onRefresh?.());

/** Whose row has this button. */
const offeredFor = (button: 'Change role for' | 'Remove' | 'Bring back') =>
  screen
    .queryAllByRole('button', { name: new RegExp(`^${button} `) })
    .map(({ props }) => (props.accessibilityLabel as string).slice(button.length + 1));

/** Opens the question about somebody. */
async function askAbout(name: string) {
  fireEvent.press(await screen.findByRole('button', { name: `Change role for ${name}` }));
  await screen.findByText(`Change ${name}’s role`);
}

/** Each role in the question, as it is read out: with what it includes. The lists to choose from say no more than their name. */
const roles = () =>
  screen
    .getAllByRole('radio')
    .map(({ props }) => String(props.accessibilityLabel))
    .filter((label) => label.includes('. '));

const choose = (words: string) => fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${words}\\. `) }));

/** What was sent: about whom, and which role. */
const sent = () =>
  mock.history.put.map(({ url, data }) => [ROLE.exec(url ?? '')?.[1], JSON.parse(data)] as const);

it('gives somebody the role that was chosen, once it was said what each includes', async () => {
  serve('Owner');
  await openMembers();
  await askAbout('Ben Member');

  expect(screen.getByText('Ben Member is a member now.')).toBeTruthy();
  // Not the one he has, and nobody is made an owner here.
  expect(roles()).toEqual([
    'Administrator. Everything an owner can do, apart from making somebody an owner or changing an owner’s role.',
    'Organiser. Runs events, volunteering and polls, posts on behalf of the organisation, and sees its analytics.',
    'Moderator. Runs polls, and posts on behalf of the organisation.',
    'Volunteer. Helps out at events. No management rights.',
  ]);
  expect(screen.getByRole('button', { name: 'Choose a role' })).toBeDisabled();

  choose('Moderator');
  choose('Organiser');
  press('Make them an organiser');

  expect(await screen.findByText('Ben Member is an organiser now.')).toBeTruthy();
  // The list has it by then, and the question is gone.
  expect(screen.getByText(/^Organiser · joined /)).toBeTruthy();
  expect(screen.queryByText('Change Ben Member’s role')).toBeNull();
  // Choosing sent nothing, and the server got its own name for the role.
  expect(sent()).toEqual([['ben', { role: 'Organizer' }]]);
});

it('keeps the question until the list has the new role, so that the old one is never there after it', async () => {
  const people = serve('Owner');
  await openMembers();
  await askAbout('Ben Member');
  let answer: (() => void) | null = null;
  mock.onGet(MEMBERS).reply(
    () =>
      new Promise((resolve) => {
        answer = () => resolve([200, listOf(people)]);
      })
  );

  choose('Volunteer');
  press('Make them a volunteer');
  await waitFor(() => expect(answer).not.toBeNull());
  await act(async () => undefined);

  expect(sent()).toHaveLength(1);
  expect(screen.getByText('Change Ben Member’s role')).toBeTruthy();

  act(() => answer?.());
  expect(await screen.findByText('Ben Member is a volunteer now.')).toBeTruthy();
  expect(screen.getByText(/^Volunteer · joined /)).toBeTruthy();
  expect(screen.queryByText('Change Ben Member’s role')).toBeNull();
});

it.each([
  { name: 'Ben Member', to: 'Volunteer', says: 'Diaspora tells them about it.' },
  {
    name: 'Ada Admin',
    to: 'Organiser',
    says: 'Diaspora does not tell them about a smaller role, so that is for you to do.',
  },
  {
    name: 'Femi Founder',
    to: 'Administrator',
    says: 'You cannot make them an owner again here. Diaspora does not tell them about a smaller role, so that is for you to do.',
  },
])('says before it is sent what follows for $name: $to', async ({ name, to, says }) => {
  serve('Owner');
  await openMembers();
  await askAbout(name);
  expect(screen.queryByText(/Diaspora/)).toBeNull();

  choose(to);

  expect(screen.getByText(says)).toBeTruthy();
});

describe('is offered', () => {
  it('to an administrator for everybody but themselves and those above them', async () => {
    serve('Administrator');
    await openMembers();
    await screen.findByRole('button', { name: 'Change role for Ben Member' });

    expect(offeredFor('Change role for')).toEqual(['Ada Admin', 'Ben Member']);
    // As it was.
    expect(offeredFor('Remove')).toEqual(['Ada Admin', 'Ben Member']);

    await askAbout('Ada Admin');
    expect(roles().map((label) => label.split('.')[0])).toEqual(['Organiser', 'Moderator', 'Volunteer', 'Member']);
  });

  it('to an owner for another one, though the list has not come to their own row yet', async () => {
    const people = serve('Owner');
    mock
      .onGet(MEMBERS)
      .reply(({ params }) => [
        200,
        params.status === 'Active'
          ? { data: { items: people.slice(1), nextCursor: 'more', hasMore: true } }
          : listOf([]),
      ]);
    await openMembers();
    await screen.findByRole('button', { name: 'Change role for Ben Member' });

    expect(offeredFor('Change role for')).toEqual(['Femi Founder', 'Ada Admin', 'Ben Member']);
  });

  it('no longer once the reader’s own role was taken away, and nothing more is said about it', async () => {
    serve('Administrator');
    await openMembers();
    await askAbout('Ben Member');
    mock.onGet(CAPABILITIES).reply(200, role('Member'));
    const WHY = 'Only an administrator of that organization can do that.';
    mock.onPut(ROLE).reply(403, refusal('community-life.organization.not-administrator', WHY));

    choose('Moderator');
    press('Make them a moderator');

    expect(await screen.findByText(WHY)).toBeTruthy();
    await waitFor(() => expect(offeredFor('Remove')).toEqual([]));
    expect(offeredFor('Change role for')).toEqual([]);
    // What was asked is still there to read.
    expect(screen.getByRole('radio', { name: /^Moderator\. / })).toBeChecked();

    fireEvent.press(screen.getByTestId('overlay-close'));
    expect(screen.getByText('Ben Member')).toBeTruthy();
    expect(screen.queryByText(UNCHECKED)).toBeNull();
    expect(screen.queryByText(/verified account/)).toBeNull();
  });
});

describe('the reader’s own role', () => {
  it('says neither yes nor no while it is being read', async () => {
    serve('Owner');
    let answer: () => void = () => undefined;
    mock.onGet(CAPABILITIES).reply(
      () =>
        new Promise((resolve) => {
          answer = () => resolve([200, role('Owner')]);
        })
    );
    await openMembers();

    expect(offeredFor('Change role for')).toEqual([]);
    expect(offeredFor('Remove')).toEqual(['Ada Admin', 'Ben Member']);
    expect(screen.queryByText(UNCHECKED)).toBeNull();

    act(() => answer());
    expect(await screen.findByRole('button', { name: 'Change role for Ben Member' })).toBeTruthy();
  });

  it('is not taken for a no when it could not be read, and is read again on asking', async () => {
    serve('Owner');
    mock.onGet(CAPABILITIES).networkError();
    await openMembers();

    expect(await screen.findByText(UNCHECKED)).toBeTruthy();
    expect(offeredFor('Change role for')).toEqual([]);
    // The server decides about these, as it did before anything was read.
    expect(offeredFor('Remove')).toEqual(['Ada Admin', 'Ben Member']);

    mock.onGet(CAPABILITIES).reply(200, role('Owner'));
    press('Try again');

    expect(await screen.findByRole('button', { name: 'Change role for Ben Member' })).toBeTruthy();
    expect(screen.queryByText(UNCHECKED)).toBeNull();
  });
});

describe('an account that the server does not take', () => {
  const REMOVED = membership({ membershipId: 'rob', displayName: 'Rob Removed', status: 'Removed' });
  const NOT_FOR_THIS_ACCOUNT = refusal(
    'Platform.Auth.Forbidden',
    'Missing required permission: communities:programme:read.'
  );

  it.each([
    {
      accountState: 'LimitedAccess' as const,
      says: 'You need a verified account to manage an organisation’s members.',
      next: 'Start verification',
      opens: '/verification/diaspora',
    },
    {
      accountState: 'VerificationUnderReview' as const,
      says: 'You need a verified account to manage an organisation’s members, and your verification is still being reviewed.',
      next: null,
      opens: null,
    },
    {
      accountState: 'Restricted' as const,
      says: 'Your account is restricted, so this is paused for now. You can still browse your community.',
      next: 'Trust centre',
      opens: '/profile/trust-center',
    },
  ])('is told why in place of the buttons, an administrator’s too: $accountState', async ({ accountState, says, next, opens }) => {
    signIn({ accountState });
    serve('Administrator', [...everybody('Administrator'), REMOVED]);
    // It does not read a restricted account its own role either.
    if (accountState === 'Restricted') mock.onGet(CAPABILITIES).reply(403, NOT_FOR_THIS_ACCOUNT);
    await openMembers();

    expect(await screen.findByText(says)).toBeTruthy();
    expect([...offeredFor('Change role for'), ...offeredFor('Remove')]).toEqual([]);
    expect(screen.queryByText(UNCHECKED)).toBeNull();

    // Bringing somebody back takes the same account.
    show('Removed');
    await screen.findByText('Rob Removed');
    expect(screen.getByText(says)).toBeTruthy();
    expect(offeredFor('Bring back')).toEqual([]);

    if (next) {
      press(next);
      expect(router.push).toHaveBeenCalledWith(opens);
    }
  });

  it('is not told to verify it once their role does not include it either', async () => {
    signIn({ accountState: 'LimitedAccess' });
    serve('Administrator');
    await openMembers();
    expect(await screen.findByText(/^You need a verified account/)).toBeTruthy();

    mock.onGet(CAPABILITIES).reply(200, role('Organizer'));
    await pullDown();

    await waitFor(() => expect(screen.queryByText(/verified account/)).not.toBeOnTheScreen());
    expect([...offeredFor('Change role for'), ...offeredFor('Remove')]).toEqual([]);
  });

  it('is told nothing while there is nobody else to manage', async () => {
    signIn({ accountState: 'LimitedAccess' });
    serve('Owner', everybody('Owner').slice(0, 1));
    await openMembers();
    await waitFor(() => expect(mock.history.get.some(({ url }) => url === CAPABILITIES)).toBe(true));

    expect(screen.getByText('Rita Reader (you)')).toBeTruthy();
    expect(screen.queryByText(/verified account/)).toBeNull();
  });

  it('goes by the role alone while the account has not been read', async () => {
    signIn();
    serve('Owner');
    await openMembers();

    expect(await screen.findByRole('button', { name: 'Change role for Ben Member' })).toBeTruthy();
    expect(screen.queryByText(/verified account/)).toBeNull();
  });
});

describe('a role that was not changed', () => {
  /** Asks for a role, and answers the question. */
  async function makeBenAModerator() {
    await openMembers();
    await askAbout('Ben Member');
    choose('Moderator');
    press('Make them a moderator');
  }

  it.each([
    {
      why: 'they were made an owner meanwhile',
      status: 403,
      code: 'community-life.membership.role-not-assignable',
      detail: 'You cannot grant a role above your own.',
      says: 'Their role is higher than yours now, so you cannot change it. An owner can.',
    },
    {
      why: 'they left meanwhile',
      status: 409,
      code: 'community-life.membership.transition-invalid',
      detail: 'That membership cannot move to that state from where it is.',
      says: 'They do not belong to the organisation any more, so they have no role to change.',
    },
    {
      why: 'something the server says well enough itself',
      status: 409,
      code: 'community-life.membership.last-owner',
      detail: 'An organization needs an owner. Somebody else has to take it over first.',
      says: 'An organization needs an owner. Somebody else has to take it over first.',
    },
    {
      why: 'the reader’s account was restricted meanwhile',
      status: 403,
      code: 'Platform.Auth.Forbidden',
      detail: 'Missing required permission: community-life:membership:manage.',
      says: 'This takes a verified account without a restriction. The Trust Centre shows how yours stands.',
    },
  ])('says why in the question, and keeps the choice: $why', async ({ status, code, detail, says }) => {
    serve('Administrator');
    mock.onPut(ROLE).reply(status, refusal(code, detail));
    await makeBenAModerator();

    expect(await screen.findByText(says)).toBeTruthy();
    expect(screen.getByRole('radio', { name: /^Moderator\. / })).toBeChecked();
    expect(screen.queryByText('Role changed')).toBeNull();
  });

  it('may be sent again when nobody answered', async () => {
    const people = serve('Administrator');
    mock.onPut(ROLE).networkError();
    await makeBenAModerator();
    expect(await screen.findByText('That could not be confirmed just now. It is safe to try again.')).toBeTruthy();

    takeChanges(people);
    press('Make them a moderator');

    expect(await screen.findByText('Ben Member is a moderator now.')).toBeTruthy();
    expect(screen.queryByText(/safe to try again/)).toBeNull();
  });

  it('is said on the screen when the question was closed before the answer came', async () => {
    serve('Administrator');
    let answer: () => void = () => undefined;
    mock.onPut(ROLE).reply(
      () =>
        new Promise((resolve) => {
          answer = () => resolve([403, refusal('community-life.organization.not-administrator', 'Not any more.')]);
        })
    );
    await makeBenAModerator();
    // What is on its way is what was chosen, and nothing else is begun meanwhile.
    expect(screen.getByRole('radio', { name: /^Volunteer\. / })).toBeDisabled();
    fireEvent.press(screen.getByTestId('overlay-close'));
    expect(screen.queryByText('Change Ben Member’s role')).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove Ada Admin' })).toBeDisabled();
    await waitFor(() => expect(sent()).toHaveLength(1));
    act(() => answer());

    expect(await screen.findByText('Role not changed')).toBeTruthy();
    expect(screen.getByText('Not any more.')).toBeTruthy();
  });
});

it('names nobody it cannot name', async () => {
  serve('Owner', [membership({ membershipId: 'gone', displayName: null })]);
  await openMembers();

  fireEvent.press(await screen.findByRole('button', { name: 'Change role for A member' }));

  expect(await screen.findByText('Change this member’s role')).toBeTruthy();
  expect(screen.getByText('They are a member now.')).toBeTruthy();
});

it('is read again wherever else the app shows it', async () => {
  /** The roll of the organisation's membership programme, as its dashboard reads it. */
  function Roll() {
    const { members } = useOrganizationMembers(ORG_ID);
    return <Text>{members.map(({ role: held }) => `On the roll: ${held}`).join()}</Text>;
  }
  const people = serve('Owner');
  mock.onGet(`/communities/${ORG_ID}/memberships`).reply(() => [
    200,
    {
      data: {
        items: [{ membershipId: 'paid', userId: 'ben', displayName: 'Ben Member', status: 'Active', role: people[3].role }],
        nextCursor: null,
        hasMore: false,
      },
    },
  ]);
  await openMembers(<Roll />);
  expect(await screen.findByText('On the roll: Member')).toBeTruthy();

  await askAbout('Ben Member');
  choose('Volunteer');
  press('Make them a volunteer');

  expect(await screen.findByText('On the roll: Volunteer')).toBeTruthy();
});
