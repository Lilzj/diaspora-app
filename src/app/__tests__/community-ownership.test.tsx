/**
 * Handing a community over — 23 Dec 2026.
 *
 * The owner could offer it and then learn nothing: not who was being asked, not until when, and not
 * that they had declined. The screen offered to take an offer back whether there was one or not. And
 * somebody who came back to an offer that had ended was told that the community keeps this from them.
 *
 * It opens from the notice about the offer, so it has to be right for both of them.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CommunityNoticesForYou } from '@/components/community-directory';
import { apiClient } from '@/lib/transport/apiClient';
import {
  noCommunityCapabilities,
  type CommunityCapabilities,
  type CommunityMember,
  type CommunityOwnershipOffer,
} from '@/types/community-directory';
import CommunityOwnershipScreen from '../community/[slug]/ownership';
import { ME, refusal, renderScreen, resetSession, signIn } from './support/community-life';

jest.setTimeout(60000);

const SLUG = 'nigerians-in-leeds';
const COMMUNITY = {
  id: '01a05770-33f2-7600-8000-0000000000c1',
  slug: SLUG,
  name: 'Nigerians in Leeds',
  type: 'Diaspora',
  status: 'Active',
  visibility: 'Public',
};
const OFFERS = `/communities/${SLUG}/ownership-offers`;
const MINE = '/communities/ownership-offers/mine';
const PAGE = 25;

let mock: MockAdapter;
/** The last offer, as the server tells the owner of it. */
let held: CommunityOwnershipOffer | null;
/** What the reader has been asked to take over. */
let asked: CommunityOwnershipOffer[];

/** In a year gone by, because a date in the year it is read in is written without its year. */
const offer = (over: Partial<CommunityOwnershipOffer> = {}): CommunityOwnershipOffer => ({
  id: '9c858901-8a57-4791-81fe-4c455b099bc9',
  communityId: COMMUNITY.id,
  communityName: COMMUNITY.name,
  communitySlug: SLUG,
  status: 'Offered',
  offeredBy: 'olive',
  offeredByName: 'Olive Owner',
  offeredTo: 'ada',
  offeredToName: 'Ada Admin',
  message: null,
  offeredAt: '2024-12-22T12:00:00+00:00',
  expiresAt: '2025-01-05T12:00:00+00:00',
  answeredAt: null,
  declineReason: null,
  ...over,
});

const person = (userId: string, displayName: string, roles: CommunityMember['roles'] = []): CommunityMember => ({
  userId,
  displayName,
  roles,
  visibility: 'CommunityOnly',
  joinedAt: null,
  isYou: userId === ME,
});
const olive = person(ME, 'Olive Owner', ['Owner', 'Administrator']);
const ada = person('ada', 'Ada Admin', ['Administrator', 'Moderator']);
const ben = person('ben', 'Ben Moderator', ['Moderator']);

/** The community's members, a page at a time and by role, the way the server lists them. */
function serveMembers(people: CommunityMember[]) {
  mock.onGet(`/communities/${SLUG}/members`).reply(({ params }) => {
    const found = people.filter((one) => !params.role || one.roles.includes(params.role));
    const start = Number(params.cursor ?? 0);
    const hasMore = found.length > start + PAGE;
    const items = found.slice(start, start + PAGE);
    return [200, { data: { items, hasMore, nextCursor: hasMore ? String(start + PAGE) : null } }];
  });
}

/** What the reader may do in this community, as the server says. */
const serveCapabilities = (held: Partial<CommunityCapabilities>) =>
  mock
    .onGet(`/communities/${COMMUNITY.id}/capabilities`)
    .reply(200, { data: { communityId: COMMUNITY.id, ...held } });

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  held = null;
  asked = [];
  mock.onGet(`/communities/${SLUG}`).reply(200, { data: COMMUNITY });
  mock.onGet(`${OFFERS}/latest`).reply(() => [200, { data: held }]);
  mock.onGet(MINE).reply(() => [200, { data: asked }]);
  jest.mocked(useLocalSearchParams).mockReturnValue({ slug: SLUG });
  jest.mocked(router.push).mockClear();
  signIn();
});

afterEach(() => {
  mock.restore();
  resetSession();
});

const open = () => renderScreen(<CommunityOwnershipScreen />);
/** The last one drawn: an alert's, where the screen has one with the same words. */
const pressLast = (name: string) => fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
const read = (url: string) => mock.history.get.filter((request) => request.url === url).length;

const BEING_ASKED =
  'Ada Admin has been asked to take this community over, and can answer until 5 Jan 2025. Nothing changes unless they accept.';
const NOTHING_HERE = 'There is no offer for you here';

describe('the owner', () => {
  beforeEach(() => serveCapabilities({ canTransferOwnership: true, canViewMembers: true }));

  const candidate = (name: string) => screen.findByLabelText(`Offer the community to ${name}`, {}, { timeout: 40000 });
  const listed = () => screen.queryAllByLabelText(/^Offer the community to /).map((row) => row.props.accessibilityLabel);

  async function askAda() {
    fireEvent.press(await candidate('Ada Admin'));
    fireEvent.press(screen.getByRole('button', { name: 'Send the offer' }));
    await screen.findByText('Offer this community to Ada Admin?');
    pressLast('Send the offer');
  }

  it('asks somebody who helps to run it, and reads who is being asked and until when', async () => {
    serveMembers([olive, ada, ben]);
    mock.onPost(OFFERS).reply(({ data }) => {
      held = offer({ message: JSON.parse(data).message });
      return [200, { data: held }];
    });
    open();

    fireEvent.press(await candidate('Ada Admin'));
    fireEvent.changeText(screen.getByLabelText('A note for Ada Admin (optional)'), ' You know everybody here. ');
    fireEvent.press(screen.getByRole('button', { name: 'Send the offer' }));
    await screen.findByText('Offer this community to Ada Admin?');
    expect(mock.history.post).toEqual([]);
    pressLast('Send the offer');

    expect(await screen.findByText(BEING_ASKED)).toBeTruthy();
    expect(screen.getByText('“You know everybody here.”')).toBeTruthy();
    // A toast is drawn a moment after the rest.
    expect(await screen.findByText('Offer sent')).toBeTruthy();
    expect(mock.history.post.map((request) => JSON.parse(request.data))).toEqual([
      { userId: 'ada', message: 'You know everybody here.' },
    ]);
    // One person at a time.
    expect(listed()).toEqual([]);
  });

  it('is not offered to take back an offer that nobody made', async () => {
    serveMembers([olive, ada]);
    open();
    await candidate('Ada Admin');

    expect(screen.queryByText(/take.*back/i)).toBeNull();
  });

  it('finds the moderators of a community that has grown since', async () => {
    const newest = Array.from({ length: PAGE + 5 }, (_, n) => person(`new-${n}`, `Newcomer ${n}`));
    serveMembers([...newest, ben, ada, olive]);
    open();
    await candidate('Ben Moderator');

    // Somebody with both roles is one person, and the reader is not somebody they can hand it to.
    expect(listed().sort()).toEqual(['Offer the community to Ada Admin', 'Offer the community to Ben Moderator']);
    expect(screen.queryByText('There is nobody here who could take it on yet.')).toBeNull();
  });

  it('is told what to do first when nobody helps to run it', async () => {
    serveMembers([olive, person('kemi', 'Kemi Member')]);
    open();

    expect(await screen.findByText('There is nobody here who could take it on yet.')).toBeTruthy();
    expect(listed()).toEqual([]);
  });

  it('takes the offer back once they are sure, and can ask somebody else', async () => {
    held = offer();
    serveMembers([olive, ada, ben]);
    mock.onDelete(OFFERS).reply(() => {
      held = null;
      return [200, { data: offer({ status: 'Withdrawn' }) }];
    });
    open();

    expect(await screen.findByText(BEING_ASKED, {}, { timeout: 40000 })).toBeTruthy();
    expect(listed()).toEqual([]);
    fireEvent.press(screen.getByRole('button', { name: 'Take the offer back' }));
    await screen.findByText('Take this offer back?');
    expect(screen.getByText('Ada Admin can no longer accept it. Diaspora does not tell them.')).toBeTruthy();
    expect(mock.history.delete).toEqual([]);
    pressLast('Take it back');

    expect(await screen.findByText('Offer taken back')).toBeTruthy();
    expect(await candidate('Ben Moderator')).toBeTruthy();
    expect(screen.queryByText(BEING_ASKED)).toBeNull();
  });

  it('is told that it was too late to take it back, and what the answer was', async () => {
    held = offer();
    serveMembers([olive, ada]);
    mock.onDelete(OFFERS).reply(() => {
      held = offer({ status: 'Declined', answeredAt: '2024-12-23T12:00:00+00:00' });
      return [409, refusal('communities.community.ownership.already-answered', 'This offer has been answered already.')];
    });
    open();

    fireEvent.press(await screen.findByRole('button', { name: 'Take the offer back' }));
    await screen.findByText('Take this offer back?');
    pressLast('Take it back');

    expect(await screen.findByText('Not taken back')).toBeTruthy();
    expect(screen.getByText('This offer has been answered already.')).toBeTruthy();
    expect(await screen.findByText('Ada Admin declined on 23 Dec 2024.')).toBeTruthy();
  });

  it('reads that somebody was asked from another phone, and who', async () => {
    serveMembers([olive, ada, ben]);
    mock.onPost(OFFERS).reply(() => {
      held = offer({ offeredTo: 'ben', offeredToName: 'Ben Moderator' });
      return [409, refusal('communities.community.ownership.already-open', 'Somebody is being asked already.')];
    });
    open();
    await askAda();

    expect(await screen.findByText('That was not sent')).toBeTruthy();
    expect(screen.getByText('Somebody is being asked already.')).toBeTruthy();
    expect(screen.getByText(/^Ben Moderator has been asked to take this community over/)).toBeTruthy();
  });

  it('reads that the last one declined, when and why, beside whom they can ask next', async () => {
    held = offer({
      status: 'Declined',
      answeredAt: '2024-12-23T12:00:00+00:00',
      declineReason: 'I am moving to Lyon.',
      message: 'You know everybody here.',
    });
    serveMembers([olive, ada, ben]);
    open();

    expect(await screen.findByText('Ada Admin declined on 23 Dec 2024.', {}, { timeout: 40000 })).toBeTruthy();
    expect(screen.getByText('“I am moving to Lyon.”')).toBeTruthy();
    // What the owner wrote then is not what came of it.
    expect(screen.queryByText('“You know everybody here.”')).toBeNull();
    expect(await candidate('Ben Moderator')).toBeTruthy();
  });

  it('reads that nobody answered in time', async () => {
    held = offer({ status: 'Expired' });
    serveMembers([olive, ada]);
    open();

    expect(await screen.findByText('Ada Admin did not answer by 5 Jan 2025.')).toBeTruthy();
    expect(await candidate('Ada Admin')).toBeTruthy();
  });

  it('chooses nobody while it is unknown whether somebody is being asked', async () => {
    mock.onGet(`${OFFERS}/latest`).reply(503, {});
    serveMembers([olive, ada]);
    open();

    expect(
      await screen.findByText('We could not check whether you have asked somebody already.', {}, { timeout: 40000 })
    ).toBeTruthy();
    expect(listed()).toEqual([]);

    mock.onGet(`${OFFERS}/latest`).reply(() => [200, { data: held }]);
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await candidate('Ada Admin')).toBeTruthy();
  });

  it('is not sent away when what they may do could not be checked', async () => {
    mock.onGet(`/communities/${COMMUNITY.id}/capabilities`).reply(503, {});
    open();

    expect(
      await screen.findByText('We could not check whether you can hand this community over.', {}, { timeout: 40000 })
    ).toBeTruthy();
    expect(screen.queryByText(NOTHING_HERE)).toBeNull();

    serveCapabilities({ canTransferOwnership: true, canViewMembers: true });
    serveMembers([olive, ada]);
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await candidate('Ada Admin')).toBeTruthy();
  });
});

describe('the member who was asked', () => {
  const DECISION = `/communities/ownership-offers/${offer().id}/decision`;

  beforeEach(() => serveCapabilities({ canViewMembers: true, canViewModerationQueue: true }));

  it('reads the offer and accepts, once they are sure', async () => {
    asked = [offer({ message: 'You know everybody here.' })];
    mock.onPost(DECISION).reply(() => {
      asked = [];
      return [200, { data: offer({ status: 'Accepted' }) }];
    });
    open();

    expect(await screen.findByText('Offered by Olive Owner · answer by 5 Jan 2025', {}, { timeout: 40000 })).toBeTruthy();
    expect(screen.getByText('“You know everybody here.”')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Accept Nigerians in Leeds'));
    await screen.findByText('Take over Nigerians in Leeds?');
    expect(mock.history.post).toEqual([]);
    pressLast('Accept');

    expect(await screen.findByText('You are now the owner of Nigerians in Leeds.')).toBeTruthy();
    expect(mock.history.post.map((request) => JSON.parse(request.data))).toEqual([{ accept: true }]);
    // What was offered to others is the owner's to read.
    expect(read(`${OFFERS}/latest`)).toBe(0);
  });

  it('is told why there is nothing to answer when they come too late', async () => {
    open();

    expect(await screen.findByText(NOTHING_HERE, {}, { timeout: 40000 })).toBeTruthy();
    expect(screen.getByText(/^It may have run out, been taken back, or been answered already\./)).toBeTruthy();
    expect(screen.queryByText('Not available to you')).toBeNull();
  });

  it('no longer sees an offer that was taken back while they read it', async () => {
    asked = [offer()];
    mock.onPost(DECISION).reply(() => {
      asked = [];
      return [409, refusal('communities.community.ownership.already-answered', 'This offer is closed.')];
    });
    open();

    fireEvent.press(await screen.findByLabelText('Accept Nigerians in Leeds'));
    await screen.findByText('Take over Nigerians in Leeds?');
    pressLast('Accept');

    expect(await screen.findByText('That did not go through')).toBeTruthy();
    expect(screen.getByText('This offer is closed.')).toBeTruthy();
    expect(await screen.findByText(NOTHING_HERE)).toBeTruthy();
  });

  it('is not told that there is no offer when that could not be read', async () => {
    mock.onGet(MINE).reply(503, {});
    open();

    expect(await screen.findByText('We could not read the offers waiting on you.')).toBeTruthy();
    expect(screen.queryByText(NOTHING_HERE)).toBeNull();
  });
});

describe('at the top of the community’s own page', () => {
  const visit = (held: Partial<CommunityCapabilities>) =>
    renderScreen(
      <CommunityNoticesForYou
        communityId={COMMUNITY.id}
        slug={SLUG}
        capabilities={{ ...noCommunityCapabilities(COMMUNITY.id), ...held }}
      />
    );

  it('whoever was asked finds the offer, because the notice about it can be missed', async () => {
    asked = [offer()];
    visit({ canViewModerationQueue: true });

    expect(await screen.findByText('You are asked to take this community over')).toBeTruthy();
    expect(screen.getByText('Olive Owner would like you to own it. You can answer until 5 Jan 2025.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'See the offer' }));
    expect(router.push).toHaveBeenCalledWith(`/community/${SLUG}/ownership`);
  });

  it('says nothing about another community', async () => {
    asked = [offer({ communityId: 'another' })];
    visit({ canViewModerationQueue: true });

    await waitFor(() => expect(read(MINE)).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('You are asked to take this community over')).toBeNull();
  });

  it('asks nothing for somebody who cannot have been asked', async () => {
    mock.onGet(`/communities/${SLUG}/deletion-request`).reply(200, {
      data: { id: 'close-1', status: 'AwaitingReview', communitySlug: SLUG },
    });
    visit({ canTransferOwnership: true, canViewModerationQueue: true, canRequestDeletion: true });

    // The owner reads about their request to close it here, as before.
    expect(await screen.findByText('Diaspora is reviewing your request to close this')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Open the request' }));
    expect(router.push).toHaveBeenCalledWith(`/community/${SLUG}/close`);
    expect(read(MINE)).toBe(0);
  });

  it('says nothing to a member who does not help to run it', async () => {
    asked = [offer()];
    visit({ canViewMembers: true });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mock.history.get).toEqual([]);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
