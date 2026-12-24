/**
 * Handing an organisation over — 22 Dec 2026.
 *
 * It was two role changes, and whoever became the owner found out afterwards. Now they are asked,
 * and nothing changes until they accept. The notice about the offer opens this screen as well, so
 * it has to say the right thing to an owner, to whoever was asked, and to somebody who comes late.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore } from '@/store/auth';
import type { OrganizationMembershipWire, OwnershipOfferWire } from '@/types/community-life';
import OrganizationOwnershipScreen from '../community-life/org/ownership/[id]';
import {
  ME,
  MEMBERS,
  ORGANISATION,
  ORG_ID,
  membership,
  refusal,
  renderScreen,
  resetSession,
  serveMembers,
  signIn,
} from './support/community-life';

jest.setTimeout(60000);

const OFFERS = `${ORGANISATION}/ownership-offers`;
const OFFER = `${OFFERS}/offer-1`;

let mock: MockAdapter;
/** The last offer, as the server would tell this reader of it. */
let held: OwnershipOfferWire | null;

const me = (role: OrganizationMembershipWire['role'] = 'Owner') =>
  membership({ membershipId: 'mine', memberUserId: ME, displayName: 'Olive Owner', role });
const ada = (role: OrganizationMembershipWire['role'] = 'Member') =>
  membership({ membershipId: 'ada', displayName: 'Ada Admin', role });

/** In a year gone by, because a date in the year it is read in is written without its year. */
const offer = (over: Partial<OwnershipOfferWire> = {}): OwnershipOfferWire => ({
  offerId: 'offer-1',
  organizationId: ORG_ID,
  organizationName: 'Mauritian Association of Leeds',
  status: 'Offered',
  isForYou: false,
  offeredByName: 'Olive Owner',
  offeredToName: 'Ada Admin',
  message: null,
  declineReason: null,
  offeredAt: '2024-12-22T12:00:00+00:00',
  expiresAt: '2025-01-05T12:00:00+00:00',
  answeredAt: null,
  ...over,
});

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  held = null;
  mock.onGet(`${OFFERS}/latest`).reply(() => [200, { data: held }]);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: ORG_ID });
  jest.mocked(router.back).mockClear();
  jest.mocked(router.push).mockClear();
  signIn();
});

afterEach(() => {
  mock.restore();
  resetSession();
  useAuthStore.setState({ access: null });
});

const open = () => renderScreen(<OrganizationOwnershipScreen />);
const button = (name: string) => screen.getByRole('button', { name });
/** The last one drawn: an alert's or a sheet's, where the screen has one with the same words. */
const pressLast = (name: string) => fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
const posted = () =>
  mock.history.post.map((request) => [request.url, request.data ? JSON.parse(request.data) : null]);

/** Who may run an organisation, as the server says when it signs somebody in. */
const signInAs = (grantedFeatures: string[]) => useAuthStore.setState({ access: { grantedFeatures } as never });

describe('an owner', () => {
  async function chooseAda() {
    fireEvent.press(await screen.findByText('Ada Admin', {}, { timeout: 40000 }));
    fireEvent.press(button('Ask Ada Admin'));
    await screen.findByText('Ask Ada Admin to take it over?');
  }

  it('asks a member, who changes nothing until they accept', async () => {
    serveMembers(mock, [me(), ada()]);
    mock.onPost(OFFERS).reply(({ data }) => {
      held = offer({ message: JSON.parse(data).message });
      return [201, { data: held }];
    });
    open();

    await chooseAda();
    expect(screen.getByText(/They get a notice, and can accept or decline\./)).toBeTruthy();
    expect(posted()).toEqual([]);
    fireEvent.changeText(screen.getByLabelText('Message (optional)'), ' You know everybody here. ');
    fireEvent.press(button('Send the offer'));

    expect(
      await screen.findByText(
        'Ada Admin has been asked to take this organisation over, and can answer until 5 Jan 2025. Nothing changes unless they accept.'
      )
    ).toBeTruthy();
    expect(screen.getByText('“You know everybody here.”')).toBeTruthy();
    expect(posted()).toEqual([[OFFERS, { membershipId: 'ada', message: 'You know everybody here.' }]]);
    // Nobody's role changed, and nobody else can be chosen meanwhile.
    expect(mock.history.put).toEqual([]);
    expect(screen.queryByText('Ask Ada Admin to take it over?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ask Ada Admin' })).toBeNull();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('sees on the button what is missing until somebody is chosen', async () => {
    serveMembers(mock, [me(), ada()]);
    open();
    await screen.findByText('Ada Admin');

    expect(button('Choose who to ask').props.accessibilityState).toMatchObject({ disabled: true });
    // The reader is not somebody they can hand it to.
    expect(screen.queryByText('Olive Owner')).toBeNull();
  });

  it('reads in the sheet why an offer was refused, and keeps what they wrote', async () => {
    serveMembers(mock, [me(), ada()]);
    mock
      .onPost(OFFERS)
      .reply(400, refusal('community-life.ownership.offer-recipient-invalid', 'They are not a member any more.'));
    open();

    await chooseAda();
    fireEvent.changeText(screen.getByLabelText('Message (optional)'), 'Please.');
    fireEvent.press(button('Send the offer'));

    expect(await screen.findByText('They are not a member any more.')).toBeTruthy();
    expect(screen.getByLabelText('Message (optional)').props.value).toBe('Please.');
  });

  it('reads in the sheet that another owner was quicker, and behind it who was asked', async () => {
    serveMembers(mock, [me(), ada()]);
    mock.onPost(OFFERS).reply(() => {
      held = offer({ offeredToName: 'Ben Asker' });
      return [409, refusal('community-life.ownership.offer-already-open', 'Somebody is already being asked.')];
    });
    open();

    await chooseAda();
    fireEvent.press(button('Send the offer'));

    expect(await screen.findByText(/^Ben Asker has been asked to take this organisation over/)).toBeTruthy();
    expect(screen.getByText('Ask Ada Admin to take it over?')).toBeTruthy();
    expect(screen.getByText('Somebody is already being asked.')).toBeTruthy();
  });

  it('takes an offer back once they are sure, and can ask somebody else', async () => {
    held = offer();
    serveMembers(mock, [me(), ada()]);
    mock.onDelete(OFFER).reply(() => {
      held = null;
      return [200, {}];
    });
    open();

    fireEvent.press(await screen.findByRole('button', { name: 'Take the offer back' }, { timeout: 40000 }));
    await screen.findByText('Take this offer back?');
    expect(screen.getByText('Ada Admin can no longer accept it. Diaspora does not tell them.')).toBeTruthy();
    expect(mock.history.delete).toEqual([]);
    pressLast('Take it back');

    expect(await screen.findByText('Offer taken back')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Choose who to ask' })).toBeTruthy();
    expect(mock.history.delete).toHaveLength(1);
  });

  it('is told that it was too late to take the offer back', async () => {
    held = offer();
    serveMembers(mock, [me(), ada()]);
    mock.onDelete(OFFER).reply(() => {
      held = offer({ status: 'Declined', answeredAt: '2024-12-22T15:00:00+00:00' });
      return [409, refusal('community-life.ownership.offer-not-open', 'This offer is not open any more.')];
    });
    open();

    fireEvent.press(await screen.findByRole('button', { name: 'Take the offer back' }));
    await screen.findByText('Take this offer back?');
    pressLast('Take it back');

    expect(await screen.findByText('Not taken back')).toBeTruthy();
    expect(screen.getByText('This offer is not open any more.')).toBeTruthy();
    expect(await screen.findByText('Ada Admin declined on 22 Dec 2024.')).toBeTruthy();
  });

  it('reads why the last one said no, beside the members they can ask next', async () => {
    held = offer({
      status: 'Declined',
      declineReason: 'I am moving to Lyon.',
      message: 'You know everybody here.',
      answeredAt: '2024-12-23T12:00:00+00:00',
    });
    serveMembers(mock, [me(), ada(), membership({ membershipId: 'ben', displayName: 'Ben Asker' })]);
    open();

    expect(await screen.findByText('Ada Admin declined on 23 Dec 2024.')).toBeTruthy();
    expect(screen.getByText('“I am moving to Lyon.”')).toBeTruthy();
    // What the owner wrote then is not what came of it.
    expect(screen.queryByText('“You know everybody here.”')).toBeNull();
    expect(await screen.findByText('Ben Asker')).toBeTruthy();
  });

  it('is told when nobody answered in time', async () => {
    held = offer({ status: 'Expired' });
    serveMembers(mock, [me(), ada()]);
    open();

    expect(await screen.findByText('Ada Admin did not answer by 5 Jan 2025.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Choose who to ask' })).toBeTruthy();
  });

  it('only steps down when there is another owner already', async () => {
    const people = serveMembers(mock, [
      me(),
      ada('Owner'),
      membership({ membershipId: 'ben', displayName: 'Ben Asker' }),
    ]);
    mock.onPut(`${MEMBERS}/mine/role`).reply(() => {
      people[0].role = 'Administrator';
      return [200, { data: people[0] }];
    });
    open();

    expect(await screen.findByText(/^Ada Admin is an owner too, so you can step down\./)).toBeTruthy();
    expect(screen.queryByText('Ben Asker')).toBeNull();
    fireEvent.press(button('Step down'));
    await screen.findByText('Step down as an owner?');
    expect(mock.history.put).toEqual([]);
    pressLast('Step down');

    expect(await screen.findByText('You stepped down')).toBeTruthy();
    expect(screen.getByText('Ada Admin owns this organisation now. You are an administrator.')).toBeTruthy();
    expect(mock.history.put.map((request) => JSON.parse(request.data).role)).toEqual(['Administrator']);
    expect(router.back).toHaveBeenCalledTimes(1);
    // The list of owners is read again while this closes, and they are not in it.
    expect(screen.queryByText('There is no offer for you here')).toBeNull();
  });

  it('is told that they are still an owner when stepping down fails', async () => {
    serveMembers(mock, [me(), ada('Owner')]);
    mock.onPut(`${MEMBERS}/mine/role`).reply(503, {});
    open();

    fireEvent.press(await screen.findByRole('button', { name: 'Step down' }));
    await screen.findByText('Step down as an owner?');
    pressLast('Step down');

    expect(await screen.findByText('You are still an owner')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('cannot choose somebody without a name', async () => {
    serveMembers(mock, [me(), membership({ membershipId: 'gone', displayName: null })]);
    open();

    expect(await screen.findByText(/We cannot show their name, so they cannot be chosen\./)).toBeTruthy();
    fireEvent.press(screen.getByText('A member'));

    expect(button('Choose who to ask')).toBeTruthy();
  });

  it('is told so when nobody else belongs', async () => {
    serveMembers(mock, [me()]);
    open();

    expect(await screen.findByText('There is nobody to hand it to yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /ask/i })).toBeNull();
  });
});

describe('the member who was asked', () => {
  beforeEach(() => {
    held = offer({ isForYou: true, message: 'You know everybody here.' });
    // A closed list of members is closed to them as well.
    mock.onGet(MEMBERS).reply(403, refusal('platform.forbidden', 'You cannot see this.'));
  });

  it('reads what it means and accepts, once they are sure', async () => {
    const asked = 'Olive Owner has asked you to take it over. You can answer until 5 Jan 2025.';
    signInAs(['organizations.create']);
    mock.onPost(`${OFFER}/accept`).reply(() => {
      held = null;
      // It is theirs now, so the list of members opens to them.
      serveMembers(mock, [
        membership({ membershipId: 'ada', memberUserId: ME, displayName: 'Ada Admin', role: 'Owner' }),
        membership({ membershipId: 'olive', displayName: 'Olive Owner', role: 'Administrator' }),
      ]);
      return [200, {}];
    });
    open();

    expect(await screen.findByText('Mauritian Association of Leeds', {}, { timeout: 40000 })).toBeTruthy();
    expect(screen.getByText(asked)).toBeTruthy();
    expect(screen.getByText('“You know everybody here.”')).toBeTruthy();
    expect(screen.getByText(/You cannot leave until somebody else takes it over\./)).toBeTruthy();
    fireEvent.press(button('Accept'));
    await screen.findByText('Take over Mauritian Association of Leeds?');
    expect(posted()).toEqual([]);
    pressLast('Take it over');

    expect(await screen.findByText('You own Mauritian Association of Leeds now.')).toBeTruthy();
    expect(posted()).toEqual([[`${OFFER}/accept`, null]]);
    expect(router.back).toHaveBeenCalledTimes(1);
    // The offer is read again while this closes, and there is none. What they answered stays.
    await waitFor(() =>
      expect(mock.history.get.filter((request) => request.url === `${OFFERS}/latest`).length).toBeGreaterThan(1)
    );
    expect(screen.getByText(asked)).toBeTruthy();
    expect(screen.queryByText('There is no offer for you here')).toBeNull();
  });

  it('declines, knowing who reads the reason', async () => {
    mock.onPost(`${OFFER}/decline`).reply(() => {
      held = null;
      return [200, {}];
    });
    open();

    fireEvent.press(await screen.findByRole('button', { name: 'Decline' }));
    expect(await screen.findByText(/If you write a reason, its owner can read it\./)).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Reason (optional)'), 'I am moving to Lyon.');
    pressLast('Decline');

    expect(await screen.findByText('Olive Owner has been told.')).toBeTruthy();
    expect(posted()).toEqual([[`${OFFER}/decline`, { reason: 'I am moving to Lyon.' }]]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('is sent to verification before accepting can be refused, and can still decline', async () => {
    signInAs(['community.events.attend']);
    open();

    expect(await screen.findByText('Accepting needs a verified Diaspora account')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
    expect(button('Decline').props.accessibilityState).not.toMatchObject({ disabled: true });
    fireEvent.press(button('Verify now'));

    expect(router.push).toHaveBeenCalledWith('/verification/diaspora');
    expect(posted()).toEqual([]);
  });

  it('is offered verification when the platform refuses the account', async () => {
    mock.onPost(`${OFFER}/accept`).reply(403, refusal('platform.forbidden', 'Your account does not have access.'));
    open();

    fireEvent.press(await screen.findByRole('button', { name: 'Accept' }));
    await screen.findByText('Take over Mauritian Association of Leeds?');
    pressLast('Take it over');

    expect(await screen.findByText('Verification needed first')).toBeTruthy();
    expect(screen.getByText(/You can still accept until 5 Jan 2025\./)).toBeTruthy();
    pressLast('Verify now');

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/verification/diaspora'));
    expect(router.back).not.toHaveBeenCalled();
  });

  it('is told when the offer was taken back before they answered', async () => {
    mock.onPost(`${OFFER}/accept`).reply(() => {
      held = null;
      return [409, refusal('community-life.ownership.offer-not-open', 'This offer is not open any more.')];
    });
    open();

    fireEvent.press(await screen.findByRole('button', { name: 'Accept' }));
    await screen.findByText('Take over Mauritian Association of Leeds?');
    pressLast('Take it over');

    expect(await screen.findByText('Not accepted')).toBeTruthy();
    expect(screen.getByText('This offer is not open any more.')).toBeTruthy();
    expect(await screen.findByText('There is no offer for you here')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe('anybody else', () => {
  it('is told that there is no offer for them, and not to verify who they are', async () => {
    mock.onGet(MEMBERS).reply(403, refusal('platform.forbidden', 'You cannot see this.'));
    open();

    expect(await screen.findByText('There is no offer for you here')).toBeTruthy();
    expect(screen.queryByText('Start verification')).toBeNull();
  });

  it('is told the same as an administrator, who can see who owns it', async () => {
    serveMembers(mock, [me('Administrator'), ada('Owner')]);
    open();

    expect(await screen.findByText('There is no offer for you here')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Step down' })).toBeNull();
  });

  it('is not told that there is none when that could not be read', async () => {
    mock.onGet(`${OFFERS}/latest`).reply(500, {});
    mock.onGet(MEMBERS).reply(403, refusal('platform.forbidden', 'You cannot see this.'));
    open();

    expect(await screen.findByRole('button', { name: /try again/i })).toBeTruthy();
    expect(screen.queryByText('There is no offer for you here')).toBeNull();
  });
});
