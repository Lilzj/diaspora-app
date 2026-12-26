/**
 * Who is waiting to join an organisation, and answering them — 22 Dec 2026.
 *
 * People who asked to join were told "An administrator is deciding", and no screen listed the
 * request, so nobody could answer it.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
import type { OrganizationMembershipWire } from '@/types/community-life';
import OrganizationPeopleScreen from '../community-life/org/members/[id]';
import {
  ME,
  MEMBERS,
  ORG_ID,
  listOf,
  membership,
  refusal,
  renderScreen,
  resetSession,
  serveMembers,
  signIn,
} from './support/community-life';

jest.setTimeout(60000);

const DECISION = new RegExp(`^${MEMBERS}/([^/]+)/decision$`);
const NOBODY = 'Nobody is waiting';

let mock: MockAdapter;

const everybody = () => [
  membership({ membershipId: 'mine', memberUserId: ME, displayName: 'Olive Owner', role: 'Owner' }),
  membership({ membershipId: 'ada', displayName: 'Ada Admin', role: 'Administrator' }),
  membership({
    membershipId: 'ben',
    displayName: 'Ben Asker',
    status: 'Requested',
    joinedAt: null,
    requestMessage: 'I moved to Leeds in May.',
  }),
  membership({ membershipId: 'mina', displayName: 'Mina Member', status: 'Requested', joinedAt: null }),
];

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: ORG_ID });
  signIn();
});

afterEach(() => {
  mock.restore();
  resetSession();
});

/** Answers a decision as the server does, and changes the person it was about. */
function takeDecisions(people: OrganizationMembershipWire[]) {
  mock.onPost(DECISION).reply(({ url, data }) => {
    const person = people.find((entry) => entry.membershipId === DECISION.exec(url ?? '')?.[1])!;
    person.status = JSON.parse(data).approve ? 'Active' : 'Rejected';
    return [200, { data: person }];
  });
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const decisions = () => mock.history.post.map((request) => JSON.parse(request.data));

/** The button in the sheet, drawn after the rows, whose own buttons read "Decline" too. */
const confirmDecline = () => fireEvent.press(screen.getAllByRole('button', { name: 'Decline' }).at(-1)!);

it('lists who is waiting, by name, with what they wrote', async () => {
  serveMembers(mock, everybody());
  renderScreen(<OrganizationPeopleScreen />);

  expect(await screen.findByText('Ben Asker', {}, { timeout: 40000 })).toBeTruthy();
  expect(screen.getByText('“I moved to Leeds in May.”')).toBeTruthy();
  expect(screen.getByText('Mina Member')).toBeTruthy();
  // The members are on the other list.
  expect(screen.queryByText('Ada Admin')).toBeNull();
});

it('approves somebody, who then belongs', async () => {
  const people = serveMembers(mock, everybody());
  takeDecisions(people);
  renderScreen(<OrganizationPeopleScreen />);
  await screen.findByText('Ben Asker');

  press('Approve Ben Asker');

  expect(await screen.findByText('Ben Asker is a member now.')).toBeTruthy();
  expect(screen.queryByText('Ben Asker')).toBeNull();
  expect(screen.getByText('Mina Member')).toBeTruthy();
  expect(decisions()).toEqual([{ approve: true }]);

  fireEvent.press(screen.getByText('Members'));
  expect(await screen.findByText('Ben Asker')).toBeTruthy();
  expect(screen.getByText('Olive Owner (you)')).toBeTruthy();
  // Belonging is not a request: there is nothing to answer.
  expect(screen.queryByRole('button', { name: 'Approve Ben Asker' })).toBeNull();
});

it('declines somebody with a reason, and says first that they will read it', async () => {
  const people = serveMembers(mock, everybody());
  takeDecisions(people);
  renderScreen(<OrganizationPeopleScreen />);
  await screen.findByText('Ben Asker');

  press('Decline Ben Asker');
  expect(await screen.findByText(/Diaspora tells them, and sends them your reason word for word/)).toBeTruthy();
  expect(decisions()).toEqual([]);
  fireEvent.changeText(screen.getByLabelText('Reason (optional)'), ' We only take people who live in Leeds. ');
  confirmDecline();

  expect(await screen.findByText('Declined')).toBeTruthy();
  expect(screen.queryByText('Ben Asker')).toBeNull();
  expect(screen.queryByText('Decline this request?')).toBeNull();
  // Without `shareReason` the server keeps the reason to itself.
  expect(decisions()).toEqual([
    { approve: false, reason: 'We only take people who live in Leeds.', shareReason: true },
  ]);
});

it('needs no reason, as the server needs none', async () => {
  const people = serveMembers(mock, everybody());
  takeDecisions(people);
  renderScreen(<OrganizationPeopleScreen />);
  await screen.findByText('Mina Member');

  press('Decline Mina Member');
  await screen.findByText('Decline this request?');
  confirmDecline();

  expect(await screen.findByText('Declined')).toBeTruthy();
  expect(decisions()).toEqual([{ approve: false, shareReason: true }]);
});

describe('another administrator answered first', () => {
  const ANSWERED = 'That membership is not waiting on a decision.';

  beforeEach(() => {
    const people = serveMembers(mock, everybody());
    mock.onPost(DECISION).reply(() => {
      people.find((person) => person.membershipId === 'ben')!.status = 'Active';
      return [409, refusal('community-life.membership.not-pending', ANSWERED)];
    });
  });

  it('says so on approving, and the list catches up', async () => {
    renderScreen(<OrganizationPeopleScreen />);
    await screen.findByText('Ben Asker');

    press('Approve Ben Asker');

    expect(await screen.findByText('Not approved')).toBeTruthy();
    expect(screen.getByText(ANSWERED)).toBeTruthy();
    expect(screen.queryByText('Ben Asker')).toBeNull();
  });

  it('says so in the sheet on declining, and keeps what was typed', async () => {
    renderScreen(<OrganizationPeopleScreen />);
    await screen.findByText('Ben Asker');

    press('Decline Ben Asker');
    await screen.findByText('Decline this request?');
    fireEvent.changeText(screen.getByLabelText('Reason (optional)'), 'Not local.');
    confirmDecline();

    expect(await screen.findByText(ANSWERED)).toBeTruthy();
    expect(screen.getByDisplayValue('Not local.')).toBeTruthy();
    expect(screen.queryByText('Declined')).toBeNull();
  });

  it('says so on the screen when the sheet was closed before the answer came', async () => {
    renderScreen(<OrganizationPeopleScreen />);
    await screen.findByText('Ben Asker');

    press('Decline Ben Asker');
    await screen.findByText('Decline this request?');
    confirmDecline();
    fireEvent.press(screen.getByTestId('overlay-close'));

    expect(await screen.findByText('Not declined')).toBeTruthy();
    expect(screen.getByText(ANSWERED)).toBeTruthy();
    expect(screen.queryByText('Decline this request?')).toBeNull();
  });
});

it('says nobody is waiting only once that was read', async () => {
  // Every time, not once: a read nobody answered is tried again before the screen hears of it.
  mock.onGet(MEMBERS).networkError();
  renderScreen(<OrganizationPeopleScreen />);

  expect(await screen.findByText('No connection.', {}, { timeout: 40000 })).toBeTruthy();
  expect(screen.queryByText(NOBODY)).toBeNull();

  mock.onGet(MEMBERS).reply(200, listOf([]));
  fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText(NOBODY)).toBeTruthy();
  // Whoever follows a notice here may find nobody, and this is why.
  expect(
    screen.getByText(/You get a notice when somebody does\. A request disappears once it is answered or taken back\./)
  ).toBeTruthy();
});

describe('somebody who does not run it', () => {
  const REFUSED = 'You can’t see who has asked to join';

  it('is refused in this screen’s words, not the wallet’s', async () => {
    mock
      .onGet(MEMBERS)
      .reply(403, refusal('community-life.organization.not-member', 'You are not a member of that organization.'));
    renderScreen(<OrganizationPeopleScreen />);

    expect(await screen.findByText(REFUSED, {}, { timeout: 40000 })).toBeTruthy();
    expect(screen.queryByText('Start verification')).toBeNull();
  });

  it('is told which list was refused, when their role goes while the page is open', async () => {
    serveMembers(mock, []);
    renderScreen(<OrganizationPeopleScreen />);
    expect(await screen.findByText(NOBODY)).toBeTruthy();

    mock
      .onGet(MEMBERS)
      .reply(403, refusal('community-life.organization.not-member', 'You are not a member of that organization.'));
    fireEvent.press(screen.getByText('Members'));

    expect(await screen.findByText('You can’t see this organisation’s members')).toBeTruthy();
    expect(screen.queryByText(REFUSED)).toBeNull();
  });

  it('is not shown the members as people waiting, which is what the server answers them', async () => {
    mock.onGet(MEMBERS).reply(200, listOf(everybody().filter((person) => person.status === 'Active')));
    renderScreen(<OrganizationPeopleScreen />);

    expect(await screen.findByText(REFUSED)).toBeTruthy();
    expect(screen.queryByText('Ada Admin')).toBeNull();
  });
});

it('names nobody it cannot name', async () => {
  serveMembers(mock, [membership({ membershipId: 'gone', displayName: null, status: 'Requested', joinedAt: null })]);
  renderScreen(<OrganizationPeopleScreen />);

  expect(await screen.findByText('A member')).toBeTruthy();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Approve A member' })).toBeTruthy());
  expect(screen.queryByText(/[0-9a-f]{8}-/)).toBeNull();
});
