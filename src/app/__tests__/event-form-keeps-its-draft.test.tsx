/**
 * The form that creates an event goes on with the draft it has saved — 25 Dec 2026.
 *
 * "Save draft" created the event, forgot it and left the form open. Whoever went on was refused at
 * the end, "You have already created that event.", and what they had filled in since was lost with
 * the form. And it always made a single event, so the draft of a weekly one was a single one too.
 *
 * The real screen, hooks and API client, on a server that keeps what it is sent.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { dateWords } from '@/lib/domain/date-words';
import { apiClient } from '@/lib/transport/apiClient';
import { useCommunityContextStore } from '@/store/community-context';
import { defaultScheduleDate } from '@/utils/calendar-date';
import CreateEventScreen from '../community-life/event/create';
import { refusal, renderScreen, resetSession, signIn } from './support/community-life';
import {
  ANSWER_LOST,
  finish,
  goTo,
  NEVER_ARRIVED,
  press,
  readAndClose,
  saveDraft,
  serveDrafts,
  turnOn,
  type,
} from './support/drafts';

jest.mock('@/components/ImagePickerInput', () => jest.requireActual('./support/photo-field'));

// A form of six steps, on a screen that loads through real hooks.
jest.setTimeout(90000);

const TITLE = 'Independence Day lunch';
const THIS_DEVICE = 'Change the timezone this event is saved in';

let mock: MockAdapter;
let server: ReturnType<typeof serveDrafts>;

/** What the server answers about somebody's communities. They belong to one, and may post in it. */
const LEEDS = {
  data: {
    memberships: [
      {
        communityId: 'c-1',
        state: 'Member',
        isPrimary: true,
        roles: [],
        capabilities: { communityId: 'c-1', canPostToCommunity: true },
        visibility: 'Private',
      },
    ],
    primaryCommunityId: 'c-1',
    fetchedAt: '2026-12-25T09:00:00Z',
  },
};
const IN_NONE = { data: { memberships: [], primaryCommunityId: null, fetchedAt: '2026-12-25T09:00:00Z' } };

const community = {
  id: 'c-1',
  slug: 'leeds',
  name: 'Leeds Mauritians',
  type: 'NationalDiaspora',
  status: 'Active',
  visibility: 'Public',
  origin: { countryCode: null, countryName: null },
  identity: { iconName: 'people' },
};

let communities: [number, unknown];

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  server = serveDrafts(mock);
  communities = [200, IN_NONE];
  mock.onGet('/communities/me/memberships').reply(() => communities);
  mock.onGet('/communities').reply(200, {
    data: { items: [{ community, membershipState: 'Member', isPrimary: true }], nextCursor: null, hasMore: false },
  });
  mock.onGet('/community-life/catalogue').reply(200, {
    data: { eventCategories: [{ key: 'networking', name: 'Networking' }, { key: 'wedding', name: 'Wedding' }] },
  });
  mock.onAny().reply(404, {});
  // The form is for verified members, and files what they make under their country.
  signIn({ accountState: 'DiasporaVerified', residenceCountry: 'MU' });
});

afterEach(() => {
  mock.restore();
  resetSession();
  useCommunityContextStore.getState().reset();
  jest.clearAllMocks();
});

async function open() {
  renderScreen(<CreateEventScreen />);
  await screen.findByRole('button', { name: 'Continue' }, { timeout: 40000 });
}

/**
 * Fills in what the form asks for up to the address, without which there is nothing to save yet,
 * and stays there. The times are Port Louis's, four hours ahead of the instants that are sent.
 */
async function fillIn({ repeats = false } = {}) {
  await open();
  goTo('Event title');
  type('Event title', TITLE);
  type('One-line summary', 'Lunch for everybody from home');
  type('Description', 'Bring a dish.');
  goTo('Start time');
  if (repeats) turnOn('Repeats');
  goTo('Address line');
  press(THIS_DEVICE);
  type('Timezone identifier', 'Indian/Mauritius');
  press('Save');
  type('Address line', '12 Royal Road');
}

/** The 15th of the month after the one the form starts on. */
function chooseAnotherDay(): string {
  const [year, month] = defaultScheduleDate().split('-').map(Number);
  fireEvent.press(screen.getByText(dateWords(defaultScheduleDate())));
  press('Next month');
  fireEvent.press(screen.getByText('15'));
  return month === 12 ? `${year + 1}-01-15` : `${year}-${String(month + 1).padStart(2, '0')}-15`;
}

/** The one event there is. Fails when there are two, or none. */
function theOnly() {
  expect(server.events).toHaveLength(1);
  return server.events[0];
}

describe('going on after "Save draft"', () => {
  it('finishes, and what was filled in since is in that draft', async () => {
    await fillIn();
    await saveDraft();

    goTo('Email address');
    type('Email address', 'hello@example.org');
    turnOn('Charge on the door');
    finish();

    expect(await screen.findByText('Event created')).toBeOnTheScreen();
    expect(theOnly()).toMatchObject({
      title: TITLE,
      description: 'Bring a dish.',
      startsAt: `${defaultScheduleDate()}T14:00:00.000Z`,
      isFree: false,
      contact: { email: 'hello@example.org' },
      venue: { addressLine1: '12 Royal Road' },
    });

    press('Open it');
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(`/community-life/event/${server.events[0].id}`)
    );
  });

  it('moves the draft to another day, time and place, which its page cannot', async () => {
    await fillIn();
    await saveDraft();

    type('Address line', '4 Roundhay Road');
    type('Nearby landmark', 'Opposite the park');
    goTo('Start time', 'Back');
    type('Start time', '10:30');
    type('End time', '12:00');
    const day = chooseAnotherDay();
    finish();

    await screen.findByText('Event created');
    expect(theOnly()).toMatchObject({
      startsAt: `${day}T06:30:00.000Z`,
      endsAt: `${day}T08:00:00.000Z`,
      timeZoneId: 'Indian/Mauritius',
      venue: { addressLine1: '4 Roundhay Road', landmark: 'Opposite the park' },
    });
  });

  it('changes its title and kind, and does not make a second event', async () => {
    await fillIn();
    await saveDraft();

    goTo('Event title', 'Back');
    type('Event title', 'Wedding of the year');
    type('Description', '');
    press('Back');
    fireEvent.press(screen.getByRole('button', { name: /^Event type: / }));
    fireEvent.press(await screen.findByText('Wedding'));
    await saveDraft();

    expect(theOnly()).toMatchObject({ title: 'Wedding of the year', categoryKey: 'wedding' });
    expect(theOnly()).not.toHaveProperty('description');
  });

  it('sends nothing again when nothing was changed', async () => {
    await fillIn();
    await saveDraft();
    await saveDraft();

    expect(server.requests).toEqual(['POST events']);
  });

  it('puts another cover on it, and takes off the one that was removed', async () => {
    await fillIn();
    goTo('Event title', 'Back');
    type('Cover image', 'cover-1');
    await saveDraft();
    expect(theOnly().photos).toEqual({ Cover: 'cover-1' });

    type('Cover image', 'cover-2');
    await saveDraft();
    expect(theOnly().photos).toEqual({ Cover: 'cover-2' });

    type('Cover image', '');
    await saveDraft();
    expect(theOnly()).not.toHaveProperty('photos');
  });

  it('says what only this form can change, and offers its page', async () => {
    await fillIn();
    press('Save draft');

    expect(
      await screen.findByText(
        'Nobody else can see it yet. You can keep filling it in here. Its date, time and place can only be changed here, not on its page.'
      )
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Keep filling in' })).toBeOnTheScreen();

    press('Open it');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/community-life/event/${theOnly().id}`));
  });
});

describe('a press that does not save', () => {
  it('says why, and the next one sends only what is left', async () => {
    await fillIn();
    await saveDraft();
    server.next('PATCH events/event-1', [400, refusal('community-life.contact.invalid', 'That is not an email address.')]);

    goTo('Email address');
    type('Email address', 'hello');
    goTo('Start time', 'Back');
    type('Start time', '10:30');
    finish();
    expect(await screen.findByText('That is not an email address.')).toBeOnTheScreen();
    await readAndClose('Not saved');

    goTo('Email address', 'Back');
    expect(screen.getByLabelText('Email address').props.value).toBe('hello');
    type('Email address', 'hello@example.org');
    finish();

    await screen.findByText('Event created');
    expect(server.requests).toEqual([
      'POST events',
      'POST events/event-1/schedule',
      'PATCH events/event-1',
      'PATCH events/event-1',
    ]);
    expect(theOnly()).toMatchObject({
      startsAt: `${defaultScheduleDate()}T06:30:00.000Z`,
      contact: { email: 'hello@example.org' },
    });
  });

  it('keeps the draft when it is the kind of event that is no longer there', async () => {
    const GONE = 'That event category does not exist.';
    await fillIn();
    await saveDraft();
    server.next('PATCH events/event-1', [404, refusal('community-life.event-category.not-found', GONE)]);

    goTo('Event title', 'Back');
    type('Event title', 'Lunch');
    press('Save draft');
    expect(await screen.findByText(GONE)).toBeOnTheScreen();
    await readAndClose('Not saved');

    await saveDraft();
    expect(theOnly().title).toBe('Lunch');
  });

  it.each([
    ['is lost', ANSWER_LOST],
    ['never came, because the press never arrived', NEVER_ARRIVED],
  ] as const)('makes one event when the answer to the first press %s', async (_, what) => {
    await fillIn();
    // The server keeps one space between the words of a title, so this is not what it answers with.
    goTo('Event title', 'Back');
    type('Event title', 'Independence Day  lunch');
    goTo('Address line');
    server.next('POST events', what);
    press('Save draft');
    expect(
      await screen.findByText('No answer came back. Check your connection and try again. It cannot be saved twice.')
    ).toBeOnTheScreen();
    await readAndClose('We cannot tell whether it was saved');

    type('Address line', '4 Roundhay Road');
    await saveDraft();

    expect(theOnly()).toMatchObject({ title: TITLE, venue: { addressLine1: '4 Roundhay Road' } });
  });

  it('leaves alone their other draft of that title, on another day', async () => {
    const other = {
      id: 'event-0',
      status: 'Draft',
      title: TITLE,
      summary: 'Lunch for everybody from home',
      startsAt: '2027-03-12T14:00:00.000Z',
      venue: { addressLine1: '1 High Street' },
    };
    server.events.push(other);
    await fillIn();
    server.next('POST events', NEVER_ARRIVED);
    press('Save draft');
    await readAndClose('We cannot tell whether it was saved');

    await saveDraft();

    expect(server.events).toHaveLength(2);
    expect(server.events[0]).toEqual(other);
  });

  it('makes a new draft once somebody knows that theirs was removed', async () => {
    await fillIn();
    await saveDraft();
    server.events.length = 0;

    type('Address line', '4 Roundhay Road');
    press('Save draft');
    expect(
      await screen.findByText('Your details are still here, and the next save makes a new draft.')
    ).toBeOnTheScreen();
    await readAndClose('This draft has been removed');

    await saveDraft();
    expect(theOnly().venue).toEqual({ addressLine1: '4 Roundhay Road' });
  });
});

describe('the draft of an event that repeats', () => {
  const QUESTION = 'Save this as a series?';

  it('is a series, and the way on is its page', async () => {
    await fillIn({ repeats: true });
    press('Save draft');

    await screen.findByText(QUESTION);
    expect(
      screen.getByText(
        'After that you go on with it on its page. Its kind, its first date, how often it repeats, its timezone and whether it is free cannot be changed there.'
      )
    ).toBeOnTheScreen();
    expect(server.requests).toEqual([]);

    press('Save the series');
    expect(
      await screen.findByText('Every week on Thursday. Saved as a draft — nobody else can see it yet.')
    ).toBeOnTheScreen();
    expect(server.events).toEqual([]);
    expect(server.series).toEqual([
      expect.objectContaining({
        title: TITLE,
        startDate: defaultScheduleDate(),
        recurrence: { frequency: 'Weekly', interval: 1, endKind: 'Never' },
        publish: false,
      }),
    ]);
    // At once, so that nobody can make a second one from here.
    expect(router.replace).toHaveBeenCalledWith('/community-life/series/series-1');
  });

  it('is not saved when somebody would rather go on first', async () => {
    await fillIn({ repeats: true });
    press('Save draft');
    await screen.findByText(QUESTION);

    press('Keep filling in');
    await waitFor(() => expect(screen.queryByText(QUESTION)).not.toBeOnTheScreen());

    goTo('Email address');
    type('Email address', 'hello@example.org');
    finish();
    await screen.findByText('Series created');
    expect(server.series).toEqual([expect.objectContaining({ contact: { email: 'hello@example.org' } })]);
    expect(router.replace).toHaveBeenCalledWith('/community-life/series/series-1');
  });

  it('is saved without a question on the last step, where everything has been seen', async () => {
    await fillIn({ repeats: true });
    while (!screen.queryByRole('button', { name: 'Publish' })) press('Continue');

    press('Save draft');

    await screen.findByText('Series created');
    expect(server.series).toHaveLength(1);
  });

  it('says where to look when no answer came, since a series can be made twice', async () => {
    await fillIn({ repeats: true });
    server.next('POST events/series', ANSWER_LOST);
    finish();

    expect(await screen.findByText('We cannot tell whether it was saved')).toBeOnTheScreen();
    expect(
      screen.getByText('No answer came back. Look for it among the drafts of your series before you try again, or there may be two.')
    ).toBeOnTheScreen();
    expect(router.replace).not.toHaveBeenCalled();

    press('See my series');
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/community-life/series'));
  });

  it('takes the place of the single event that was saved before', async () => {
    await fillIn();
    await saveDraft();

    goTo('Start time', 'Back');
    turnOn('Repeats');
    expect(screen.getByText('The series takes the place of the one-time event you saved.')).toBeOnTheScreen();
    finish();

    await screen.findByText('Series created');
    expect(server.series).toHaveLength(1);
    expect(server.events).toEqual([]);
    // The series first: whatever goes wrong in between, there is something to go on with.
    expect(server.requests).toEqual(['POST events', 'POST events/series', 'DELETE events/event-1']);
  });

  it('says that the cover will not be on it, which a series has no place for', async () => {
    await fillIn({ repeats: true });
    goTo('Event title', 'Back');
    type('Cover image', 'cover-1');
    press('Continue');

    expect(
      screen.getByText('A repeating event cannot have a cover image yet, so the one you chose will not be on it.')
    ).toBeOnTheScreen();
  });

  it('says so when that single event is still there', async () => {
    await fillIn();
    await saveDraft();
    server.next('DELETE events/event-1', [500, {}]);

    goTo('Start time', 'Back');
    turnOn('Repeats');
    finish();

    expect(
      await screen.findByText(/The one-time event you saved before may still be there\. You can remove it on its page\.$/)
    ).toBeOnTheScreen();
    press('Open that event');
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/community-life/event/event-1'));
  });
});

describe('the community it is posted in, which is settled by the first save', () => {
  const OPTIONAL =
    'Optional. It will be listed in that community’s events, hosted by you. You can choose one until the event is first saved.';

  it('is asked before anything can be saved', async () => {
    communities = [200, LEEDS];
    await open();

    expect(await screen.findByText(OPTIONAL)).toBeOnTheScreen();
    fireEvent.press(await screen.findByRole('radio', { name: 'Leeds Mauritians' }));
    goTo('Event title');
    type('Event title', TITLE);
    type('One-line summary', 'Lunch for everybody from home');
    type('Description', 'Bring a dish.');
    goTo('Address line');
    type('Address line', '12 Royal Road');
    await saveDraft();
    expect(theOnly().communityId).toBe('c-1');

    // And after it the form says what was settled, and offers no choice that would change nothing.
    while (!screen.queryByRole('button', { name: 'Publish' })) press('Continue');
    expect(
      screen.getByText(
        'Saved in Leeds Mauritians, and that cannot be changed any more. To post it somewhere else, remove this draft on its page and create the event again.'
      )
    ).toBeOnTheScreen();
    expect(screen.queryByRole('radio')).toBeNull();
    press('Publish');
    expect(await screen.findByText(/^Saved as a draft in Leeds Mauritians/)).toBeOnTheScreen();
  });

  it('is none once it was saved without one', async () => {
    communities = [200, LEEDS];
    await fillIn();
    await saveDraft();
    while (!screen.queryByRole('button', { name: 'Publish' })) press('Continue');

    expect(
      screen.getByText(
        'Saved without a community, and that cannot be changed any more. To post it in one, remove this draft on its page and create the event again.'
      )
    ).toBeOnTheScreen();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('is the one that was sent, when that answer was lost and the choice was changed since', async () => {
    communities = [200, LEEDS];
    await fillIn();
    goTo('Event title', 'Back');
    press('Back');
    fireEvent.press(await screen.findByRole('radio', { name: 'Leeds Mauritians' }));
    goTo('Address line');
    server.next('POST events', ANSWER_LOST);
    press('Save draft');
    await readAndClose('We cannot tell whether it was saved');

    while (!screen.queryByRole('button', { name: 'Publish' })) press('Continue');
    fireEvent.press(screen.getByRole('radio', { name: 'Don’t post in a community' }));
    await saveDraft();

    expect(theOnly().communityId).toBe('c-1');
    expect(screen.getByText(/^Saved in Leeds Mauritians, and that cannot be changed any more\./)).toBeOnTheScreen();
  });

  it('is not asked of somebody who is in none, and the last step says why', async () => {
    await fillIn();
    goTo('Event title', 'Back');
    press('Back');
    expect(screen.queryByText('Post in community')).toBeNull();

    goTo('Address line');
    while (!screen.queryByRole('button', { name: 'Publish' })) press('Continue');
    expect(
      screen.getByText(
        'You are not a current member of a community you can post in, so this event will be yours alone.'
      )
    ).toBeOnTheScreen();
  });

  it('is not "none" when nobody could say', async () => {
    communities = [500, {}];
    await open();

    const panel = await screen.findByTestId('community-unavailable-error');
    expect(screen.queryByText(/You are not a current member/)).toBeNull();

    communities = [200, LEEDS];
    fireEvent.press(within(panel).getByRole('button'));
    expect(await screen.findByRole('radio', { name: 'Leeds Mauritians' })).toBeOnTheScreen();
  });

  it('is said to be none as soon as the event repeats', async () => {
    communities = [200, LEEDS];
    await open();
    fireEvent.press(await screen.findByRole('radio', { name: 'Leeds Mauritians' }));
    goTo('Event title');
    type('Event title', TITLE);
    type('One-line summary', 'Lunch for everybody from home');
    type('Description', 'Bring a dish.');
    goTo('Start time');

    turnOn('Repeats');

    expect(
      screen.getByText('A repeating event cannot be posted in a community yet, so it will not be in Leeds Mauritians.')
    ).toBeOnTheScreen();
  });
});

it('saves one press at a time', async () => {
  await fillIn();
  while (!screen.queryByRole('button', { name: 'Publish' })) press('Continue');
  let arrive: (value?: unknown) => void = () => undefined;
  server.next('POST events', new Promise((resolve) => (arrive = resolve)));

  press('Save draft');

  await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled());
  arrive();
  await readAndClose('Draft saved');

  goTo('Address line', 'Back');
  type('Address line', '4 Roundhay Road');
  server.next('POST events/event-1/location', new Promise((resolve) => (arrive = resolve)));
  finish();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled());
  arrive();
  await readAndClose('Event created');
  expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
});
