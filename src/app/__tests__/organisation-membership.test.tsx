/**
 * What an organisation's page says of the reader's own membership — 22 Dec 2026.
 *
 * "Accept" on an invitation asked to join. The server hands back a membership that is already
 * waiting exactly as it was, so accepting never did anything. Nor was an invited person offered it:
 * the page read the organisation's own answer, which mentions current members only, and told them
 * that an administrator adds members.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
import type { OrganizationWire, OwnershipOfferWire } from '@/types/community-life';
import {
  ME,
  MEMBERS,
  MINE,
  ORG_ID,
  ORGANISATION,
  listOf,
  membership,
  refusal,
  renderScreen,
  resetSession,
  serveMembers,
  serveMine,
  signIn,
} from './support/community-life';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({ id: '7c1e0f9a-2b7c-4d1a-9a55-0b6d2f4e4f1c' }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

// eslint-disable-next-line import/first
import OrgProfileScreen from '../community-life/org/[id]';

// The first render loads the whole page through real hooks.
jest.setTimeout(60000);

const NAME = 'Mauritian Association of Leeds';
const INVITED = membership({
  memberUserId: ME,
  status: 'Invited',
  role: 'Volunteer',
  requestMessage: 'Come and help us.',
  joinedAt: null,
});
const DECISION = `${MEMBERS}/${INVITED.membershipId}/decision`;

let mock: MockAdapter;
let consoleError: jest.SpyInstance;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.mocked(router.push).mockClear();
  signIn();
});

afterEach(() => {
  mock.restore();
  consoleError.mockRestore();
  resetSession();
});

/** The organisation as somebody who does not belong to it reads it. */
const organisation = (over: Partial<OrganizationWire> = {}) => ({
  data: {
    organizationId: ORG_ID,
    name: NAME,
    summary: 'Bringing Mauritians in Leeds together',
    status: 'Published',
    membershipPolicy: 'InviteOnly',
    acceptsMembership: true,
    viewerMembershipStatus: null,
    viewerMembershipRole: null,
    statistics: { memberCount: 41, publishedEventCount: 0 },
    revision: 2,
    ...over,
  } satisfies OrganizationWire,
});

async function openPage() {
  mock.onGet('/community-life/events').reply(200, { data: { items: [], nextCursor: null, hasMore: false } });
  // Whatever else the page asks for: it has no membership programme.
  mock.onAny().reply(404, {});
  renderScreen(<OrgProfileScreen />);
  await screen.findAllByText(NAME, {}, { timeout: 40000 });
}

const button = (name: string) => screen.getByRole('button', { name });
const posted = () => mock.history.post.map((request) => ({ url: request.url, body: JSON.parse(request.data) }));

/**
 * An invitation, and what the server says of it once the reader has answered.
 *
 * An answered invitation leaves the top of the page for its usual place, and the card reads the list
 * again there. While this list went on saying "Invited", the card came back, and now and then it did
 * so before a test had looked (23 Dec 2026).
 */
function serveInvitation() {
  const [invitation] = serveMine(mock, [{ ...INVITED }]);
  mock.onPost(DECISION).reply(({ data }) => {
    invitation.status = JSON.parse(data).approve ? 'Active' : 'Rejected';
    return [200, { data: invitation }];
  });
}

describe('an invitation', () => {
  it('is accepted through the route that answers one, and the page shows a member', async () => {
    mock.onGet(ORGANISATION).replyOnce(200, organisation());
    serveInvitation();
    mock
      .onGet(ORGANISATION)
      .reply(200, organisation({ viewerMembershipStatus: 'Active', viewerMembershipRole: 'Volunteer' }));
    await openPage();

    expect(await screen.findByText('You have been invited')).toBeTruthy();
    expect(screen.getByText('You have been asked to join this organisation as a volunteer.')).toBeTruthy();
    expect(screen.getByText('“Come and help us.”')).toBeTruthy();
    expect(screen.queryByText('By invitation')).toBeNull();

    fireEvent.press(button('Accept'));

    await waitFor(() => expect(button('Leave')).toBeTruthy());
    expect(screen.getAllByText('You are a member').length).toBeGreaterThan(0);
    expect(screen.queryByText('You have been invited')).toBeNull();
    expect(posted()).toEqual([{ url: DECISION, body: { approve: true } }]);
  });

  // Whoever opened a link came for this, and the card is otherwise at the foot of one tab.
  it('is at the top of the page while it waits, whichever tab is open', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation());
    mock.onGet(MINE).reply(200, listOf([INVITED]));
    await openPage();

    // Once: not at its usual place as well.
    expect(await screen.findAllByText('You have been invited')).toHaveLength(1);
    fireEvent.press(screen.getByText('Gallery'));

    expect(button('Accept')).toBeTruthy();
  });

  it('is declined once the reader is sure, and is no longer offered', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation());
    serveInvitation();
    await openPage();
    await screen.findByText('You have been invited');

    fireEvent.press(button('Decline'));
    await screen.findByText('Decline this invitation?');
    expect(posted()).toEqual([]);
    fireEvent.press(screen.getAllByRole('button', { name: 'Decline' }).at(-1)!);

    expect(await screen.findByText('Invitation declined')).toBeTruthy();
    expect(screen.queryByText('You have been invited')).toBeNull();
    expect(screen.getByText('By invitation')).toBeTruthy();
    expect(posted()).toEqual([{ url: DECISION, body: { approve: false } }]);
  });

  it('says why an answer was refused, and goes on offering it', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation());
    mock.onGet(MINE).reply(200, listOf([INVITED]));
    mock
      .onPost(DECISION)
      .reply(
        409,
        refusal('community-life.membership.not-pending', 'That membership is not waiting on a decision.')
      );
    await openPage();
    await screen.findByText('You have been invited');

    fireEvent.press(button('Accept'));

    expect(await screen.findByText('Not accepted')).toBeTruthy();
    expect(screen.getByText('That membership is not waiting on a decision.')).toBeTruthy();
    expect(screen.getByText('You have been invited')).toBeTruthy();
    expect(screen.queryByText('You are a member')).toBeNull();
  });

  it('is not mistaken for none when it cannot be read', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation({ membershipPolicy: 'Open' }));
    // Every time, not once: a read nobody answered is tried again before the page hears of it.
    mock.onGet(MINE).networkError();
    await openPage();

    expect(
      await screen.findByText('We could not check whether you have asked to join or been invited.')
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull();

    mock.onGet(MINE).reply(200, listOf([INVITED]));
    fireEvent.press(button('Check again'));

    expect(await screen.findByText('You have been invited')).toBeTruthy();
  });
});

describe('a request to join', () => {
  const REQUESTED = membership({ memberUserId: ME, status: 'Requested', joinedAt: null });
  const MY_REQUEST = `${MEMBERS}/me/request`;

  /** Takes the request on the page back, having said that they are sure. */
  async function takeBack() {
    fireEvent.press(await screen.findByRole('button', { name: 'Take back request' }));
    await screen.findByText('Take back your request?');
    expect(mock.history.delete).toEqual([]);
    fireEvent.press(button('Take it back'));
  }

  it('is shown as waiting when the page is opened again', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation({ membershipPolicy: 'RequestToJoin' }));
    mock.onGet(MINE).reply(200, listOf([REQUESTED]));
    await openPage();

    expect(await screen.findByText('Request sent')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask to join' })).toBeNull();
  });

  it('is sent, and the page then says it is waiting', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation({ membershipPolicy: 'RequestToJoin' }));
    const mine = serveMine(mock, []);
    mock.onPost(MEMBERS).reply(() => {
      mine.push(REQUESTED);
      return [201, { data: REQUESTED }];
    });
    await openPage();

    fireEvent.press(await screen.findByRole('button', { name: 'Ask to join' }));

    expect(await screen.findByText('An administrator will decide.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask to join' })).toBeNull();
    expect(screen.getByText('An administrator is deciding. You will get a notice either way.')).toBeTruthy();
  });

  it('is taken back once the reader is sure, who can then ask again', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation({ membershipPolicy: 'RequestToJoin' }));
    const [request] = serveMine(mock, [{ ...REQUESTED }]);
    mock.onDelete(MY_REQUEST).reply(() => {
      request.status = 'Left';
      return [200, { data: null }];
    });
    await openPage();

    await takeBack();

    expect(await screen.findByText('Request taken back')).toBeTruthy();
    expect(screen.queryByText('Request sent')).toBeNull();
    expect(button('Ask to join')).toBeTruthy();
    expect(mock.history.delete.map(({ url }) => url)).toEqual([MY_REQUEST]);
  });

  // The page says "Request sent" until it reads the membership again, so the answer may be there already.
  it.each([
    { answer: 'Active', offered: 'Leave' },
    { answer: 'Rejected', offered: 'Ask to join' },
  ] as const)('is not taken back once it is answered, and the page shows it: $answer', async ({ answer, offered }) => {
    mock.onGet(ORGANISATION).reply(200, organisation({ membershipPolicy: 'RequestToJoin' }));
    const [request] = serveMine(mock, [{ ...REQUESTED }]);
    mock.onDelete(MY_REQUEST).reply(() => {
      request.status = answer;
      return [
        409,
        refusal('community-life.membership.request-answered', 'That request is not waiting for an answer any more.'),
      ];
    });
    await openPage();

    await takeBack();

    expect(await screen.findByText('Not taken back')).toBeTruthy();
    expect(screen.getByText('That request is not waiting for an answer any more.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: offered })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Take back request' })).toBeNull();
  });

  it('is still there when nobody answers', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation({ membershipPolicy: 'RequestToJoin' }));
    serveMine(mock, [REQUESTED]);
    mock.onDelete(MY_REQUEST).networkError();
    await openPage();

    await takeBack();

    expect(await screen.findByText('Not taken back')).toBeTruthy();
    expect(
      screen.getByText('That could not be completed just now. Open the page again in a moment to check.')
    ).toBeTruthy();
    expect(button('Take back request')).toBeTruthy();
  });
});

describe('a member who was asked to take it over', () => {
  const LATEST = `${ORGANISATION}/ownership-offers/latest`;
  const asked = {
    offerId: 'offer-1',
    organizationId: ORG_ID,
    organizationName: NAME,
    status: 'Offered',
    isForYou: true,
    offeredByName: 'Olive Owner',
    offeredAt: '2024-12-22T12:00:00+00:00',
    expiresAt: '2025-01-05T12:00:00+00:00',
  } satisfies OwnershipOfferWire;

  beforeEach(() => {
    mock
      .onGet(ORGANISATION)
      .reply(200, organisation({ viewerMembershipStatus: 'Active', viewerMembershipRole: 'Member' }));
  });

  it('finds the offer on the page, and can still leave', async () => {
    mock.onGet(LATEST).reply(200, { data: asked });
    await openPage();

    expect(await screen.findByText('You are asked to take it over')).toBeTruthy();
    expect(
      screen.getByText('Olive Owner would like you to own this organisation. You can answer until 5 Jan 2025.')
    ).toBeTruthy();
    expect(button('Leave')).toBeTruthy();
    fireEvent.press(button('See the offer'));

    expect(router.push).toHaveBeenCalledWith(`/community-life/org/ownership/${ORG_ID}`);
  });

  it('sees the page as before when that cannot be read', async () => {
    mock.onGet(LATEST).reply(500, {});
    await openPage();

    await waitFor(() => expect(mock.history.get.some((request) => request.url === LATEST)).toBe(true));
    expect(screen.queryByText('You are asked to take it over')).toBeNull();
    expect(button('Leave')).toBeTruthy();
  });
});

describe('whoever runs the organisation', () => {
  it('sees how many people are waiting, and can go to them', async () => {
    mock
      .onGet(ORGANISATION)
      .reply(200, organisation({ viewerMembershipStatus: 'Active', viewerMembershipRole: 'Administrator' }));
    serveMembers(mock, [
      membership({ membershipId: 'm-1', status: 'Requested' }),
      membership({ membershipId: 'm-2', status: 'Requested' }),
      // Not somebody an administrator can answer.
      membership({ membershipId: 'm-3', status: 'Invited' }),
    ]);
    await openPage();

    expect(await screen.findByText('2 people waiting to join')).toBeTruthy();
    fireEvent.press(screen.getByText('Members and requests'));

    expect(router.push).toHaveBeenCalledWith(`/community-life/org/members/${ORG_ID}`);
  });

  it('can go and invite people', async () => {
    mock
      .onGet(ORGANISATION)
      .reply(200, organisation({ viewerMembershipStatus: 'Active', viewerMembershipRole: 'Administrator' }));
    await openPage();

    fireEvent.press(screen.getByText('Invite people'));

    expect(router.push).toHaveBeenCalledWith(`/community-life/org/invitations/${ORG_ID}`);
  });

  it('is not sent to invite anybody to a draft, which the server refuses', async () => {
    mock
      .onGet(ORGANISATION)
      .reply(
        200,
        organisation({ status: 'Draft', viewerMembershipStatus: 'Active', viewerMembershipRole: 'Owner' })
      );
    await openPage();

    expect(screen.getByText('Members and requests')).toBeTruthy();
    expect(screen.queryByText('Invite people')).toBeNull();
  });

  it('is not told that nobody is waiting when the requests cannot be read', async () => {
    mock
      .onGet(ORGANISATION)
      .reply(200, organisation({ viewerMembershipStatus: 'Active', viewerMembershipRole: 'Owner' }));
    mock.onGet(MEMBERS).reply(500, {});
    await openPage();

    expect(screen.getByText('Members and requests')).toBeTruthy();
    await waitFor(() => expect(mock.history.get.some((request) => request.url === MEMBERS)).toBe(true));
    expect(screen.queryByText('Nobody is waiting to join')).toBeNull();
  });

  it('can go and hand it over when they own it', async () => {
    mock
      .onGet(ORGANISATION)
      .reply(200, organisation({ viewerMembershipStatus: 'Active', viewerMembershipRole: 'Owner' }));
    await openPage();

    expect(screen.queryByRole('button', { name: 'Leave' })).toBeNull();
    fireEvent.press(button('Hand it over'));

    expect(router.push).toHaveBeenCalledWith(`/community-life/org/ownership/${ORG_ID}`);
  });

  it('is nobody else', async () => {
    mock
      .onGet(ORGANISATION)
      .reply(200, organisation({ viewerMembershipStatus: 'Active', viewerMembershipRole: 'Member' }));
    await openPage();

    expect(button('Leave')).toBeTruthy();
    expect(screen.queryByText('Members and requests')).toBeNull();
    expect(screen.queryByText('Invite people')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hand it over' })).toBeNull();
  });
});
