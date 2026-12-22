/**
 * Handing an organisation over — 22 Dec 2026.
 *
 * An owner who wanted to leave was told to hand the organisation on first, and had nowhere to do
 * it. It takes two changes, and the second can fail when the first has already happened.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
import type { OrganizationMembershipWire } from '@/types/community-life';
import OrganizationOwnershipScreen from '../community-life/org/ownership/[id]';
import {
  ME,
  MEMBERS,
  ORG_ID,
  membership,
  refusal,
  renderScreen,
  resetSession,
  serveMembers,
  signIn,
} from './support/community-life';

jest.setTimeout(60000);

const ROLE = new RegExp(`^${MEMBERS}/([^/]+)/role$`);

let mock: MockAdapter;

const me = (role: OrganizationMembershipWire['role'] = 'Owner') =>
  membership({ membershipId: 'mine', memberUserId: ME, displayName: 'Olive Owner', role });
const ada = (role: OrganizationMembershipWire['role'] = 'Member') =>
  membership({ membershipId: 'ada', displayName: 'Ada Admin', role });

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: ORG_ID });
  jest.mocked(router.back).mockClear();
  signIn();
});

afterEach(() => {
  mock.restore();
  resetSession();
});

/** Changes a role as the server does. `refuse` answers instead, for the change it returns one for. */
function takeRoles(people: OrganizationMembershipWire[], refuse: (id: string) => [number, object] | null = () => null) {
  mock.onPut(ROLE).reply(({ url, data }) => {
    const id = ROLE.exec(url ?? '')![1];
    const refused = refuse(id);
    if (refused) return refused;
    const person = people.find((entry) => entry.membershipId === id)!;
    person.role = JSON.parse(data).role;
    return [200, { data: person }];
  });
}

/** Every role change sent, in the order it was sent. */
const changes = () =>
  mock.history.put.map((request) => [ROLE.exec(request.url ?? '')![1], JSON.parse(request.data).role]);

async function chooseAda() {
  fireEvent.press(await screen.findByText('Ada Admin', {}, { timeout: 40000 }));
  fireEvent.press(screen.getByRole('button', { name: 'Hand it to Ada Admin' }));
  await screen.findByText('Hand this organisation to Ada Admin?');
}

const answer = (name: string) => fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);

it('makes them the owner first, then steps down, and goes back', async () => {
  const people = serveMembers(mock, [me(), ada()]);
  takeRoles(people);
  renderScreen(<OrganizationOwnershipScreen />);

  await chooseAda();
  // They are told, but not asked, so the reader learns that before anything happens.
  expect(
    screen.getByText(/becomes its owner at once, and gets a notice\. Diaspora does not ask them first/)
  ).toBeTruthy();
  expect(changes()).toEqual([]);
  answer('Hand it over');

  expect(await screen.findByText('Ada Admin owns this organisation now. You are an administrator.')).toBeTruthy();
  // In this order: the server refuses an organisation without an owner.
  expect(changes()).toEqual([
    ['ada', 'Owner'],
    ['mine', 'Administrator'],
  ]);
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('has the button say what is missing until somebody is chosen', async () => {
  serveMembers(mock, [me(), ada()]);
  renderScreen(<OrganizationOwnershipScreen />);
  await screen.findByText('Ada Admin');

  const button = screen.getByRole('button', { name: 'Choose who to hand it to' });
  expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  // The reader is not somebody they can hand it to.
  expect(screen.queryByText('Olive Owner')).toBeNull();
});

it('says why making them the owner was refused, and changes nothing else', async () => {
  const people = serveMembers(mock, [me(), ada()]);
  takeRoles(people, () => [
    403,
    refusal('community-life.membership.role-not-assignable', 'You cannot grant a role above your own.'),
  ]);
  renderScreen(<OrganizationOwnershipScreen />);

  await chooseAda();
  answer('Hand it over');

  expect(await screen.findByText('Not handed over')).toBeTruthy();
  expect(screen.getByText('You cannot grant a role above your own.')).toBeTruthy();
  expect(changes()).toEqual([['ada', 'Owner']]);
  expect(router.back).not.toHaveBeenCalled();
});

it('leaves only stepping down to do when that is the change that failed', async () => {
  const people = serveMembers(mock, [me(), ada()]);
  let failures = 1;
  takeRoles(people, (id) => (id === 'mine' && failures-- > 0 ? [503, {}] : null));
  renderScreen(<OrganizationOwnershipScreen />);

  await chooseAda();
  answer('Hand it over');

  expect(await screen.findByText('You are still an owner')).toBeTruthy();
  expect(
    screen.getByText('Ada Admin is one too. Stepping down could not be completed just now.')
  ).toBeTruthy();
  expect(router.back).not.toHaveBeenCalled();

  // From the server's own list of owners, so it is the same however long ago the first half was.
  expect(await screen.findByText(/Ada Admin is an owner too\. Step down to finish handing it over\./)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Step down' }));
  await screen.findByText('Step down as an owner?');
  answer('Step down');

  expect(await screen.findByText('Handed over')).toBeTruthy();
  expect(changes()).toEqual([
    ['ada', 'Owner'],
    ['mine', 'Administrator'],
    ['mine', 'Administrator'],
  ]);
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('offers nobody to choose when there is another owner already', async () => {
  serveMembers(mock, [me(), ada('Owner'), membership({ membershipId: 'ben', displayName: 'Ben Asker' })]);
  renderScreen(<OrganizationOwnershipScreen />);

  expect(await screen.findByRole('button', { name: 'Step down' })).toBeTruthy();
  expect(screen.queryByText('Ben Asker')).toBeNull();
  expect(screen.queryByText('There is nobody to hand it to yet')).toBeNull();
});

it('does not let somebody without a name be chosen', async () => {
  serveMembers(mock, [me(), membership({ membershipId: 'gone', displayName: null })]);
  renderScreen(<OrganizationOwnershipScreen />);

  expect(await screen.findByText(/We cannot show their name, so they cannot be chosen\./)).toBeTruthy();
  fireEvent.press(screen.getByText('A member'));

  expect(screen.getByRole('button', { name: 'Choose who to hand it to' })).toBeTruthy();
});

it('says so when nobody else belongs', async () => {
  serveMembers(mock, [me()]);
  renderScreen(<OrganizationOwnershipScreen />);

  expect(await screen.findByText('There is nobody to hand it to yet')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /hand it/i })).toBeNull();
});

it('is not for an administrator who does not own it', async () => {
  serveMembers(mock, [me('Administrator'), ada('Owner')]);
  renderScreen(<OrganizationOwnershipScreen />);

  expect(await screen.findByText('You can’t hand this organisation over')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Step down' })).toBeNull();
  // Verifying who you are does not make you its owner.
  expect(screen.queryByText('Start verification')).toBeNull();
});
