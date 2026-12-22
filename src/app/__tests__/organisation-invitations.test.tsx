/**
 * Inviting people into an organisation, each with a private link — 22 Dec 2026.
 *
 * Nobody could be invited: the server wanted the person's identifier, and nothing in the app finds
 * one. An administrator now makes a link and sends it themselves.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { Share } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
import type { InvitationLinkWire } from '@/lib/api/organization-invitations';
import OrganizationInvitationsScreen from '../community-life/org/invitations/[id]';
import OrganizationPeopleScreen from '../community-life/org/members/[id]';
import {
  MEMBERS,
  ORG_ID,
  ORGANISATION,
  membership,
  refusal,
  renderScreen,
  resetSession,
  serveMembers,
  signIn,
} from './support/community-life';

jest.setTimeout(60000);

const LINKS = `${ORGANISATION}/invitation-links`;
const CODE = '0123456789abcdef0123456789abcdef';
const LINK = `https://diaspora-api.fly.dev/open/community-life/invitation?code=${CODE}`;
const NOBODY = 'No open invitations';

const link = (over: Partial<InvitationLinkWire> = {}): InvitationLinkWire => ({
  linkId: 'link-ama',
  organizationId: ORG_ID,
  label: 'Ama from the choir',
  createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  createdByName: 'Olive Owner',
  expiresAt: '2026-12-29T09:00:00+00:00',
  ...over,
});

let mock: MockAdapter;
let share: jest.SpyInstance;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet(ORGANISATION).reply(200, { data: { organizationId: ORG_ID, name: 'Leeds Mauritians' } });
  share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: ORG_ID });
  jest.mocked(router.push).mockClear();
  signIn();
});

afterEach(() => {
  mock.restore();
  share.mockRestore();
  resetSession();
});

/** Answers as the server does: what is made or cancelled is in the next list, or gone from it. */
function serveLinks(links: InvitationLinkWire[]) {
  mock.onGet(LINKS).reply(() => [200, { data: { items: [...links] } }]);
  mock.onPost(LINKS).reply(({ data }) => {
    const made = link({ linkId: `link-${links.length + 1}`, label: JSON.parse(data).label ?? null });
    links.unshift(made);
    return [201, { data: { ...made, code: CODE } }];
  });
  mock.onDelete(new RegExp(`^${LINKS}/`)).reply(({ url }) => {
    const [cancelled] = links.splice(
      links.findIndex(({ linkId }) => url!.endsWith(`/${linkId}`)),
      1
    );
    return [200, { data: { ...cancelled, cancelledAt: new Date().toISOString() } }];
  });
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const deleted = () => mock.history.delete.map(({ url }) => url);

/** The button in the question, drawn after the rows. */
const confirm = (name: string) => fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);

it('makes a link for one person, and hands it to the phone to be sent', async () => {
  serveLinks([]);
  serveMembers(mock, []);
  renderScreen(<OrganizationInvitationsScreen />);
  await screen.findByText(NOBODY, {}, { timeout: 40000 });

  fireEvent.changeText(screen.getByLabelText('Who is it for? (optional)'), ' Ama from the choir ');
  press('Make a link');

  expect(await screen.findByText(LINK)).toBeTruthy();
  expect(screen.getByText('The link for Ama from the choir')).toBeTruthy();
  // The one chance to send it: the list knows that there is a link, and not what it is.
  expect(screen.getByText(/It works once, until 29 Dec.*\. Diaspora cannot show it again\./)).toBeTruthy();
  expect(JSON.parse(mock.history.post[0].data)).toEqual({ label: 'Ama from the choir' });

  press('Share the link');
  expect(share).toHaveBeenCalledWith({
    message: `You are invited to join Leeds Mauritians on Diaspora: ${LINK}`,
  });

  expect(await screen.findByText('Not opened yet')).toBeTruthy();
  expect(screen.queryByText(NOBODY)).toBeNull();
});

it('needs no name for it, and makes one link after another', async () => {
  serveLinks([]);
  serveMembers(mock, []);
  renderScreen(<OrganizationInvitationsScreen />);
  await screen.findByText(NOBODY);

  press('Make a link');
  expect(await screen.findByText('Your link')).toBeTruthy();
  expect(JSON.parse(mock.history.post[0].data)).toEqual({});
  expect(await screen.findByText('A link with no name')).toBeTruthy();

  press('Make another');
  expect(screen.queryByText(LINK)).toBeNull();
  expect(screen.getByRole('button', { name: 'Make a link' })).toBeTruthy();
});

it('lists the links nobody has opened, and the people who have not answered', async () => {
  serveLinks([link(), link({ linkId: 'link-2', label: null, createdByName: null })]);
  serveMembers(mock, [
    membership({ membershipId: 'ben', displayName: 'Ben Invited', status: 'Invited', joinedAt: null }),
    // Neither is an open invitation.
    membership({ membershipId: 'mina', displayName: 'Mina Member' }),
    membership({ membershipId: 'rae', displayName: 'Rae Requested', status: 'Requested', joinedAt: null }),
  ]);
  renderScreen(<OrganizationInvitationsScreen />);

  expect(await screen.findByText('Ama from the choir')).toBeTruthy();
  expect(screen.getByText(/^Made 3 hours ago by Olive Owner, ends 29 Dec/)).toBeTruthy();
  expect(screen.getByText(/^Made 3 hours ago, ends 29 Dec/)).toBeTruthy();
  expect(screen.getByText('Ben Invited')).toBeTruthy();
  expect(screen.queryByText('Mina Member')).toBeNull();
  expect(screen.queryByText('Rae Requested')).toBeNull();
  // Once each, above the first of its list.
  expect(screen.getAllByText('Not opened yet')).toHaveLength(1);
  expect(screen.getAllByText('Opened, and not answered yet')).toHaveLength(1);
});

it('cancels a link once the administrator is sure', async () => {
  serveLinks([link()]);
  serveMembers(mock, []);
  renderScreen(<OrganizationInvitationsScreen />);
  await screen.findByText('Ama from the choir');

  press('Cancel link: Ama from the choir');
  expect(await screen.findByText('Cancel the link for Ama from the choir?')).toBeTruthy();
  expect(screen.getByText('Whoever has it cannot use it any more.')).toBeTruthy();
  expect(deleted()).toEqual([]);
  confirm('Cancel link');

  expect(await screen.findByText('Link cancelled')).toBeTruthy();
  expect(screen.getByText(NOBODY)).toBeTruthy();
  expect(deleted()).toEqual([`${LINKS}/link-ama`]);
});

it('takes a cancelled link off the screen, where it could still be shared', async () => {
  serveLinks([]);
  serveMembers(mock, []);
  renderScreen(<OrganizationInvitationsScreen />);
  await screen.findByText(NOBODY);
  press('Make a link');
  await screen.findByText(LINK);

  fireEvent.press(await screen.findByRole('button', { name: 'Cancel link: A link with no name' }));
  await screen.findByText('Cancel this link?');
  confirm('Cancel link');

  expect(await screen.findByRole('button', { name: 'Make a link' })).toBeTruthy();
  expect(screen.queryByText(LINK)).toBeNull();
});

it('takes back the invitation of somebody who opened a link', async () => {
  serveLinks([]);
  const people = serveMembers(mock, [
    membership({ membershipId: 'ben', displayName: 'Ben Invited', status: 'Invited', joinedAt: null }),
  ]);
  mock.onDelete(`${MEMBERS}/ben/invitation`).reply(() => {
    people[0].status = 'Rejected';
    return [200, { data: people[0] }];
  });
  renderScreen(<OrganizationInvitationsScreen />);
  await screen.findByText('Ben Invited');

  press('Cancel invitation: Ben Invited');
  expect(await screen.findByText('Cancel the invitation for Ben Invited?')).toBeTruthy();
  expect(screen.getByText('They cannot join with it any more. Diaspora does not tell them.')).toBeTruthy();
  confirm('Cancel invitation');

  expect(await screen.findByText(NOBODY)).toBeTruthy();
  expect(screen.queryByText('Ben Invited')).toBeNull();
  expect(deleted()).toEqual([`${MEMBERS}/ben/invitation`]);
});

describe('when it is refused', () => {
  it('gives the server’s reason, and keeps what was typed', async () => {
    serveMembers(mock, []);
    mock.onGet(LINKS).reply(200, { data: { items: [] } });
    const reason = 'An organization can invite 50 people in a day. Try again tomorrow.';
    mock.onPost(LINKS).reply(409, refusal('community-life.invitation.too-many', reason));
    renderScreen(<OrganizationInvitationsScreen />);
    await screen.findByText(NOBODY);

    fireEvent.changeText(screen.getByLabelText('Who is it for? (optional)'), 'Ama');
    press('Make a link');

    expect(await screen.findByText('No link to share')).toBeTruthy();
    expect(screen.getByText(reason)).toBeTruthy();
    expect(screen.getByDisplayValue('Ama')).toBeTruthy();
  });

  // The link may exist, and its address was in the answer that did not come.
  it('says what to do about a link nobody was shown, when there was no answer', async () => {
    const links: InvitationLinkWire[] = [];
    serveMembers(mock, []);
    mock.onGet(LINKS).reply(() => [200, { data: { items: [...links] } }]);
    mock.onPost(LINKS).reply(() => {
      links.push(link({ label: null }));
      return Promise.reject(new Error('Network Error'));
    });
    renderScreen(<OrganizationInvitationsScreen />);
    await screen.findByText(NOBODY);

    press('Make a link');

    expect(await screen.findByText(/If there is a new link in the list below, cancel it and make another/)).toBeTruthy();
    expect(await screen.findByText('A link with no name')).toBeTruthy();
  });

  it('shows what became of a link somebody opened in the meantime', async () => {
    const links = [link()];
    const reason = 'Somebody has already opened that link, so it cannot be cancelled.';
    const people = serveMembers(mock, []);
    mock.onGet(LINKS).reply(() => [200, { data: { items: [...links] } }]);
    mock.onDelete(`${LINKS}/link-ama`).reply(() => {
      links.length = 0;
      people.push(membership({ membershipId: 'ama', displayName: 'Ama Owusu', status: 'Invited', joinedAt: null }));
      return [409, refusal('community-life.invitation.link-opened', reason)];
    });
    renderScreen(<OrganizationInvitationsScreen />);
    await screen.findByText('Ama from the choir');

    press('Cancel link: Ama from the choir');
    await screen.findByText('Cancel the link for Ama from the choir?');
    confirm('Cancel link');

    expect(await screen.findByText(reason)).toBeTruthy();
    expect(await screen.findByText('Ama Owusu')).toBeTruthy();
    expect(screen.queryByText('Ama from the choir')).toBeNull();
  });

  it('tells somebody who does not run the organisation who can', async () => {
    mock.onGet(LINKS).reply(403, refusal('community-life.organization.admin-required', 'Not for you.'));
    mock.onGet(MEMBERS).reply(403, refusal('community-life.organization.admin-required', 'Not for you.'));
    renderScreen(<OrganizationInvitationsScreen />);

    expect(await screen.findByText('You can’t invite people to this organisation')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Make a link' })).toBeNull();
  });
});

it('is reached from the members screen', async () => {
  serveMembers(mock, []);
  renderScreen(<OrganizationPeopleScreen />);
  await act(async () => undefined);

  press('Invite people');

  expect(router.push).toHaveBeenCalledWith(`/community-life/org/invitations/${ORG_ID}`);
});
