/**
 * Removing somebody from an organisation, and bringing them back — 22 Dec 2026.
 *
 * Somebody removed can neither join again nor be invited, so the list of the people who were
 * removed is the only way back, and Remove is not offered without it.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
import type { OrganizationMembershipWire } from '@/types/community-life';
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

jest.setTimeout(60000);

const PERSON = new RegExp(`^${MEMBERS}/([^/]+)$`);
const RESTORE = new RegExp(`^${MEMBERS}/([^/]+)/restore$`);

let mock: MockAdapter;

const everybody = () => [
  membership({ membershipId: 'mine', memberUserId: ME, displayName: 'Olive Owner', role: 'Owner' }),
  membership({ membershipId: 'femi', displayName: 'Femi Founder', role: 'Owner' }),
  membership({ membershipId: 'ada', displayName: 'Ada Admin', role: 'Administrator' }),
  membership({ membershipId: 'ben', displayName: 'Ben Member' }),
];

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet(CAPABILITIES).reply(200, role('Owner'));
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: ORG_ID });
  signIn();
});

afterEach(() => {
  mock.restore();
  resetSession();
});

/** Removes and brings back as the server does: the role stays, and the date they left comes and goes. */
function takeChanges(people: OrganizationMembershipWire[]) {
  const settle = (
    route: RegExp,
    url: string | undefined,
    over: Partial<OrganizationMembershipWire>
  ): [number, { data: OrganizationMembershipWire }] => {
    const person = people.find((entry) => entry.membershipId === route.exec(url ?? '')?.[1])!;
    return [200, { data: Object.assign(person, over) }];
  };
  mock
    .onDelete(PERSON)
    .reply(({ url }) => settle(PERSON, url, { status: 'Removed', endedAt: new Date().toISOString() }));
  mock.onPost(RESTORE).reply(({ url }) => settle(RESTORE, url, { status: 'Active', endedAt: null }));
}

// By its label: a role query also matches the word drawn, and every row's button says Remove.
const press = (name: string) => fireEvent.press(screen.getByLabelText(name));
const show = (list: string) => fireEvent.press(screen.getByRole('radio', { name: list }));
const sent = () => [...mock.history.delete, ...mock.history.post].map((request) => request.url);

/** Opens the screen on its members. It opens on who is waiting. */
async function openMembers() {
  renderScreen(<OrganizationPeopleScreen />);
  await screen.findByText('Nobody is waiting', {}, { timeout: 40000 });
  show('Members');
}

it('asks first, and says what it means for them', async () => {
  takeChanges(serveMembers(mock, everybody()));
  await openMembers();
  await screen.findByText('Ben Member');

  press('Remove Ben Member');

  expect(await screen.findByText('Remove Ben Member?')).toBeTruthy();
  expect(
    screen.getByText(/Diaspora does not tell them, and they cannot join again by themselves\./)
  ).toBeTruthy();
  expect(screen.getByText(/An administrator can bring them back from the Removed list\./)).toBeTruthy();

  press('Cancel');
  await waitFor(() => expect(screen.queryByText('Remove Ben Member?')).not.toBeOnTheScreen());
  expect(screen.getByText('Ben Member')).toBeTruthy();
  expect(sent()).toEqual([]);
});

it('removes somebody, who is brought back from the Removed list in the role they held', async () => {
  takeChanges(serveMembers(mock, everybody()));
  await openMembers();
  await screen.findByText('Ada Admin');

  press('Remove Ada Admin');
  await screen.findByText('Remove Ada Admin?');
  press('Remove');

  expect(await screen.findByText('Ada Admin is not a member any more.')).toBeTruthy();
  expect(screen.queryByText('Ada Admin')).toBeNull();
  expect(screen.getByText('Ben Member')).toBeTruthy();

  show('Removed');
  expect(await screen.findByText('Ada Admin')).toBeTruthy();
  expect(screen.getByText('Administrator · removed just now')).toBeTruthy();

  press('Bring back Ada Admin');
  expect(await screen.findByText('Ada Admin is a member again, and will be told.')).toBeTruthy();
  expect(await screen.findByText('Nobody has been removed')).toBeTruthy();

  show('Members');
  expect(await screen.findByText('Ada Admin')).toBeTruthy();
  expect(screen.getByText(/^Administrator · joined /)).toBeTruthy();
  expect(sent()).toEqual([`${MEMBERS}/ada`, `${MEMBERS}/ada/restore`]);
});

it('offers it for nobody the server would not let go: an owner, or the reader', async () => {
  serveMembers(mock, everybody());
  await openMembers();
  await screen.findByText('Olive Owner (you)');

  const offered = screen
    .getAllByRole('button', { name: /^Remove / })
    .map((button) => button.props.accessibilityLabel);

  expect(offered).toEqual(['Remove Ada Admin', 'Remove Ben Member']);
});

it('gives the server’s reason when it refuses, and keeps the person', async () => {
  const REASON = 'You cannot remove somebody whose role is above your own.';
  serveMembers(mock, everybody());
  mock.onDelete(PERSON).reply(403, refusal('community-life.membership.outranks-caller', REASON));
  await openMembers();
  await screen.findByText('Ada Admin');

  press('Remove Ada Admin');
  await screen.findByText('Remove Ada Admin?');
  press('Remove');

  expect(await screen.findByText('Not removed')).toBeTruthy();
  expect(screen.getByText(REASON)).toBeTruthy();
  expect(screen.getByText('Ada Admin')).toBeTruthy();
});

it('says what is wrong when the reader’s account was restricted meanwhile, not that nobody answered', async () => {
  serveMembers(mock, everybody());
  mock
    .onDelete(PERSON)
    .reply(
      403,
      refusal('Platform.Auth.Forbidden', 'Missing required permission: community-life:membership:manage.')
    );
  await openMembers();
  await screen.findByText('Ada Admin');

  press('Remove Ada Admin');
  await screen.findByText('Remove Ada Admin?');
  press('Remove');

  expect(
    await screen.findByText(
      'This takes a verified account without a restriction. The Trust Centre shows how yours stands.'
    )
  ).toBeTruthy();
  expect(screen.queryByText(/try again/)).toBeNull();
});

it('does not claim to know what happened when nobody answered', async () => {
  serveMembers(mock, everybody());
  mock.onDelete(PERSON).networkError();
  await openMembers();
  await screen.findByText('Ben Member');

  press('Remove Ben Member');
  await screen.findByText('Remove Ben Member?');
  press('Remove');

  expect(await screen.findByText('Not removed')).toBeTruthy();
  expect(screen.getByText(/If they are still in this list, try again\./)).toBeTruthy();
  expect(sent()).toEqual([`${MEMBERS}/ben`]);
});

it('says so when another administrator brought them back first, and the list catches up', async () => {
  const REASON = 'That person is not removed. Somebody may have brought them back already.';
  const people = serveMembers(mock, [
    membership({ membershipId: 'ben', displayName: 'Ben Member', status: 'Removed' }),
  ]);
  mock.onPost(RESTORE).reply(() => {
    people[0].status = 'Active';
    return [409, refusal('community-life.membership.not-removed', REASON)];
  });
  await openMembers();
  show('Removed');
  await screen.findByText('Ben Member');

  press('Bring back Ben Member');

  expect(await screen.findByText('Not brought back')).toBeTruthy();
  expect(screen.getByText(REASON)).toBeTruthy();
  expect(screen.queryByText('Ben Member')).toBeNull();
});

it('names nobody it cannot name', async () => {
  serveMembers(mock, [membership({ membershipId: 'gone', displayName: null })]);
  await openMembers();
  await screen.findByText('A member');

  press('Remove A member');

  expect(await screen.findByText('Remove this member?')).toBeTruthy();
});

it('tells somebody who does not run it which list they may not see', async () => {
  // Where members may see each other, the server answers them with the members and no refusal.
  mock.onGet(CAPABILITIES).reply(200, role('Member'));
  mock
    .onGet(MEMBERS)
    .reply(({ params }) => [200, listOf(params.status === 'Requested' ? [] : everybody())]);
  await openMembers();
  await screen.findByText('Ada Admin');

  show('Removed');

  expect(await screen.findByText('You can’t see who was removed')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Bring back Ada Admin' })).toBeNull();
});
