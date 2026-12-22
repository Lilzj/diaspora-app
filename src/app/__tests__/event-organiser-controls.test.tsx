/**
 * Who is offered the buttons that run an event — 22 Dec 2026.
 *
 * The server takes a change from whoever organises an event, and from anybody whose role covers
 * events in the organisation behind it. Each screen had its own idea of that. One date of a series
 * offered "Cancel just this date" to every visitor where an organisation ran it, and to nobody, its
 * organiser included, where a person did. The series offered "Cancel the whole series" to
 * everybody. A one-off event kept its controls, and its edit form, from the organiser's colleagues.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/lib/transport/apiClient';
import { ME, ORG_ID, refusal, renderScreen, resetSession, signIn } from './support/community-life';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  // The event, the series or the date a screen was opened on.
  useLocalSearchParams: () => ({ id: '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e' }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

/* eslint-disable import/first */
import EventDetailScreen from '../community-life/event/[id]';
import EditEventScreen from '../community-life/event/edit/[id]';
import OccurrenceScreen from '../community-life/occurrence/[id]';
import SeriesDetailScreen from '../community-life/series/[id]';
/* eslint-enable import/first */

// The first render loads a whole screen through real hooks.
jest.setTimeout(60000);

const ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e';
const SERIES_ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d01';
const EVENTS = '/community-life/events';
const EVENT = `${EVENTS}/${ID}`;
const ROLE = `/communities/organizations/${ORG_ID}/capabilities`;
const TITLE = 'Tuesday drop-in';

const COULD_NOT_CHECK = 'We could not check whether you can manage this event';
const NOT_YOURS = 'You can only edit your own events';

/** Who organises it, as the server says it of an event and of a series alike. */
const organisedBy = (organizerUserId: string, organizationId: string | null = null) => ({
  organizerUserId,
  organizationId,
  organizationName: organizationId ? 'Mauritian Association of Leeds' : null,
  hostName: 'Kwame Mensah',
  isOrganizerVerified: false,
});
type Organiser = ReturnType<typeof organisedBy>;

const SOMEBODY = '9b0c7a52-14c5-4c0f-8a55-2f0f7a1f0b11';
const A_PERSON = organisedBy(SOMEBODY);
const AN_ORGANISATION = organisedBy(SOMEBODY, ORG_ID);

/** What the server answers about a role there. An Organizer is the least that runs events. */
const role = (name: 'Organizer' | 'Moderator' | 'Volunteer' | null) => ({
  data: {
    organizationId: ORG_ID,
    role: name,
    canManageMembers: false,
    canApproveMembers: false,
    canManageTiers: false,
    canManageEvents: name === 'Organizer',
    canManageCampaigns: false,
    canManageVolunteers: name === 'Organizer',
    canManagePolls: name === 'Organizer' || name === 'Moderator',
    canPublishAnnouncements: name === 'Organizer' || name === 'Moderator',
    canViewAnalytics: name === 'Organizer',
    canViewFinancials: false,
  },
});

const LOCATION = { countryCode: 'GB', cityName: 'Leeds', displayName: 'Leeds' };
const VENUE = { name: 'Civic Hall', addressLine1: 'Calverley Street' };
const CAPACITY = { maximum: 40, goingCount: 3, interestedCount: 0, waitlistCount: 0, remainingPlaces: 37, isFull: false };

const event = (organiser: Organiser, status = 'Published') => ({
  data: {
    eventId: ID,
    title: TITLE,
    summary: 'Tea, and help with forms.',
    description: 'Tea, and help with forms. Everybody is welcome.',
    categoryKey: 'community-meeting',
    categoryName: 'Community meeting',
    schedule: {
      startsAt: '2027-03-02T18:00:00+00:00',
      endsAt: '2027-03-02T20:00:00+00:00',
      timeZoneId: 'Europe/London',
    },
    location: LOCATION,
    venue: VENUE,
    capacity: CAPACITY,
    isFree: true,
    status,
    visibility: 'Public',
    revision: 3,
    ...organiser,
  },
});

const series = (organiser: Organiser, status = 'Published') => ({
  data: {
    seriesId: SERIES_ID,
    title: TITLE,
    slug: 'tuesday-drop-in',
    summary: 'Tea, and help with forms.',
    categoryKey: 'community-meeting',
    recurrence: {
      frequency: 'Weekly',
      interval: 1,
      byWeekday: [2],
      byMonthDay: [],
      endKind: 'Never',
      exceptions: [],
      description: 'Every Tuesday',
    },
    startDate: '2027-03-02',
    startTime: '18:00:00',
    durationMinutes: 120,
    timeZoneId: 'Europe/London',
    attendanceMode: 'InPerson',
    location: LOCATION,
    venue: VENUE,
    status,
    visibility: 'Public',
    nextOccurrence: null,
    occurrenceCount: 10,
    completedCount: 0,
    cancelledOccurrenceCount: 0,
    revision: 1,
    createdAt: '2026-12-01T09:00:00+00:00',
    ...organiser,
  },
});

/** One date. It names its series, and nobody who organises it. */
const DATE = {
  data: {
    occurrenceId: ID,
    seriesId: SERIES_ID,
    sequence: 1,
    title: TITLE,
    slug: 'tuesday-drop-in-1',
    startsAt: '2027-03-02T18:00:00+00:00',
    endsAt: '2027-03-02T20:00:00+00:00',
    timeZoneId: 'Europe/London',
    localDate: '2027-03-02',
    status: 'Scheduled',
    eventStatus: 'Published',
    location: LOCATION,
    capacity: CAPACITY,
    isNext: true,
    revision: 1,
  },
};

const NO_DATES = { data: { items: [], nextCursor: null, hasMore: false } };

let mock: MockAdapter;
let consoleError: jest.SpyInstance;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn();
});

afterEach(() => {
  mock.restore();
  consoleError.mockRestore();
  resetSession();
});

async function open(Screen: React.ComponentType, serve: () => void) {
  serve();
  // Whatever else a screen asks for is not there.
  mock.onAny().reply(404, {});
  renderScreen(<Screen />);
}

const drawn = () => screen.findAllByText(TITLE, {}, { timeout: 40000 });
const button = (name: string) => screen.findByRole('button', { name });
const timesAsked = () => mock.history.get.filter((request) => request.url === ROLE).length;

/** None of them turns up, watched for long enough that an answer on its way has been drawn. */
async function expectNone(names: string[]) {
  const anyOfThem = new RegExp(`^(?:${names.join('|')})$`);
  await expect(screen.findAllByRole('button', { name: anyOfThem }, { timeout: 500 })).rejects.toThrow();
}

const SCREENS = [
  {
    name: 'a series',
    Screen: SeriesDetailScreen,
    serve: (organiser: Organiser, status?: string) => {
      mock.onGet(`${EVENTS}/series/${ID}`).reply(200, series(organiser, status));
      mock.onGet(`${EVENTS}/series/${ID}/occurrences`).reply(200, NO_DATES);
    },
    controls: ['Edit this series', 'Cancel the whole series'],
    publish: 'Publish this series',
  },
  {
    name: 'one date of a series',
    Screen: OccurrenceScreen,
    serve: (organiser: Organiser) => {
      mock.onGet(`${EVENTS}/occurrences/${ID}`).reply(200, DATE);
      mock.onGet(`${EVENTS}/series/${SERIES_ID}`).reply(200, series(organiser));
    },
    controls: ['Manage attendees', 'Cancel just this date'],
  },
  {
    name: 'a one-off event',
    Screen: EventDetailScreen,
    serve: (organiser: Organiser, status?: string) => void mock.onGet(EVENT).reply(200, event(organiser, status)),
    controls: [
      'See who is coming and check people in',
      'Change how many places this event has',
      'Edit this event',
      'Remove this event',
    ],
    publish: 'Publish this event',
  },
];

describe.each(SCREENS)('$name', ({ Screen, serve, controls }) => {
  it.each([
    ['a visitor to an organisation', null],
    ['a volunteer, who may check people in and not change the event', 'Volunteer'],
    ['a moderator', 'Moderator'],
  ] as const)('offers none of it to %s', async (_who, name) => {
    mock.onGet(ROLE).reply(200, role(name));
    await open(Screen, () => serve(AN_ORGANISATION));
    await drawn();

    await expectNone(controls);
    expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
    // Or nothing above was about their role.
    expect(timesAsked()).toBe(1);
  });

  it('offers none of it to a visitor when a person organises it', async () => {
    await open(Screen, () => serve(A_PERSON));
    await drawn();

    await expectNone(controls);
    expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
    expect(timesAsked()).toBe(0);
  });

  it.each([
    ['for themself', organisedBy(ME)],
    ['for an organisation', organisedBy(ME, ORG_ID)],
  ])('offers all of it to the person who organises it %s, and asks about no role', async (_whom, organiser) => {
    await open(Screen, () => serve(organiser));
    await drawn();

    for (const name of controls) expect(await button(name)).toBeTruthy();
    expect(timesAsked()).toBe(0);
  });

  it('offers all of it to a colleague whose role covers events', async () => {
    mock.onGet(ROLE).reply(200, role('Organizer'));
    await open(Screen, () => serve(AN_ORGANISATION));
    await drawn();

    for (const name of controls) expect(await button(name)).toBeTruthy();
  });

  it('says it could not check when their role is not read, and asks again', async () => {
    // Every time, not once: a read nobody answered is tried again before the screen hears of it.
    mock.onGet(ROLE).networkError();
    await open(Screen, () => serve(AN_ORGANISATION));
    await drawn();

    expect(await screen.findByText(COULD_NOT_CHECK)).toBeTruthy();
    await expectNone(controls);

    mock.onGet(ROLE).reply(200, role('Organizer'));
    fireEvent.press(await button('Try again'));

    for (const name of controls) expect(await button(name)).toBeTruthy();
    expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
  });

  it('takes a refusal for an answer', async () => {
    // An account that may not ask about roles yet has none.
    mock.onGet(ROLE).reply(403, refusal('platform.forbidden', 'You do not have permission to do that.'));
    await open(Screen, () => serve(AN_ORGANISATION));
    await drawn();

    await expectNone(controls);
    expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
    expect(timesAsked()).toBe(1);
  });

  it('asks nothing about somebody who is not signed in', async () => {
    resetSession();
    await open(Screen, () => serve(AN_ORGANISATION));
    await drawn();

    await expectNone(controls);
    expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
    expect(timesAsked()).toBe(0);
  });
});

describe('one date of a series, when its series was not read', () => {
  const SERIES = `${EVENTS}/series/${SERIES_ID}`;
  const unread = () => {
    mock.onGet(`${EVENTS}/occurrences/${ID}`).reply(200, DATE);
    mock.onGet(SERIES).networkError();
  };

  it('does not know who organises it, says so, and reads the series again', async () => {
    await open(OccurrenceScreen, unread);
    await drawn();

    expect(await screen.findByText(COULD_NOT_CHECK)).toBeTruthy();

    mock.onGet(SERIES).reply(200, series(organisedBy(ME)));
    fireEvent.press(await button('Try again'));

    expect(await button('Cancel just this date')).toBeTruthy();
    expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
  });

  it('says nothing about it to somebody who is not signed in', async () => {
    resetSession();
    await open(OccurrenceScreen, unread);
    await drawn();

    await expect(screen.findByText(COULD_NOT_CHECK, {}, { timeout: 500 })).rejects.toThrow();
  });
});

describe.each(SCREENS.flatMap((entry) => (entry.publish ? [entry] : [])))('a draft of $name', (entry) => {
  const { Screen, serve, publish } = entry;

  it('can be published by a colleague, who is not told that only they can see it', async () => {
    mock.onGet(ROLE).reply(200, role('Organizer'));
    await open(Screen, () => serve(AN_ORGANISATION, 'Draft'));
    await drawn();

    expect(await button(publish)).toBeTruthy();
    expect(screen.getByText(/Only your organisation’s organisers can see this/)).toBeTruthy();
    expect(screen.queryByText(/Only you can see this/)).toBeNull();
  });

  it('is seen by nobody else when a person organises it, and says so', async () => {
    await open(Screen, () => serve(organisedBy(ME), 'Draft'));
    await drawn();

    expect(await button(publish)).toBeTruthy();
    expect(screen.getByText(/Only you can see this/)).toBeTruthy();
  });

  it('is not offered to be published by staff, who can open it and cannot change it', async () => {
    mock.onGet(ROLE).reply(200, role(null));
    await open(Screen, () => serve(AN_ORGANISATION, 'Draft'));
    await drawn();

    await expectNone([publish]);
    expect(screen.queryByText(/can see this/)).toBeNull();
  });
});

describe('a colleague on a one-off event', () => {
  // They may run it, and are still not the person who organises it.
  it('can write to the organiser, who cannot write to themself', async () => {
    mock.onGet(ROLE).reply(200, role('Organizer'));
    await open(EventDetailScreen, () => mock.onGet(EVENT).reply(200, event(AN_ORGANISATION)));
    await drawn();

    expect(await button('Edit this event')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Message organizer' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Report this event to community moderators' })).toBeNull();
  });
});

describe('the form that edits an event', () => {
  const edit = (organiser: Organiser) => open(EditEventScreen, () => mock.onGet(EVENT).reply(200, event(organiser)));

  it.each([
    ['the person who organises it', organisedBy(ME), null],
    ['a colleague whose role covers events', AN_ORGANISATION, 'Organizer'],
  ] as const)('opens for %s', async (_who, organiser, name) => {
    mock.onGet(ROLE).reply(200, role(name));
    await edit(organiser);

    expect(await screen.findByDisplayValue(TITLE, {}, { timeout: 40000 })).toBeTruthy();
    expect(screen.queryByText(NOT_YOURS)).toBeNull();
  });

  it.each([
    ['a visitor, when a person organises it', A_PERSON, null],
    ['a volunteer', AN_ORGANISATION, 'Volunteer'],
  ] as const)('stays shut for %s', async (_who, organiser, name) => {
    mock.onGet(ROLE).reply(200, role(name));
    await edit(organiser);

    expect(await screen.findByText(NOT_YOURS, {}, { timeout: 40000 })).toBeTruthy();
    expect(screen.queryByDisplayValue(TITLE)).toBeNull();
  });

  it('refuses nobody before their role is known', async () => {
    let answer: (reply: [number, unknown]) => void = () => undefined;
    mock.onGet(ROLE).reply(() => new Promise((resolve) => (answer = resolve)));
    await edit(AN_ORGANISATION);
    await waitFor(() => expect(timesAsked()).toBe(1), { timeout: 40000 });

    expect(screen.queryByText(NOT_YOURS)).toBeNull();
    answer([200, role('Organizer')]);

    expect(await screen.findByDisplayValue(TITLE)).toBeTruthy();
  });

  it('says it could not check when their role is not read, and asks again', async () => {
    mock.onGet(ROLE).networkError();
    await edit(AN_ORGANISATION);

    expect(
      await screen.findByText('We could not check whether you can edit this event', {}, { timeout: 40000 })
    ).toBeTruthy();
    expect(screen.queryByText(NOT_YOURS)).toBeNull();

    mock.onGet(ROLE).reply(200, role('Organizer'));
    fireEvent.press(await button('Try again'));

    expect(await screen.findByDisplayValue(TITLE)).toBeTruthy();
  });
});
