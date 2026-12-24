/**
 * "Edit this date" — 24 Dec 2026.
 *
 * One date of a repeating event could be called off and not changed. The event's own form changed it
 * until the next save of the series put it back.
 *
 * The way from one screen to the next is Expo Router's own here, as in `event-series-edit.test.tsx`.
 * Only the network is stubbed. What it holds changes when the app saves, by the rules the server was
 * seen to follow on a temporary database.
 */
// First, to keep the stand-in `jest.setup.js` has for it. The router's test helper would put an
// empty module there, and no toast can be drawn with that.
import 'react-native-reanimated';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { apiClient } from '@/lib/transport/apiClient';
import type { SeriesWire, UpdateEventSeriesRequest } from '@/lib/api/community-programme-api';
import { ME, newClient, refusal, resetSession, signIn, Surroundings } from './support/community-life';
import EditDateScreen from '../community-life/occurrence/edit/[id]';
import OccurrenceScreen from '../community-life/occurrence/[id]';

jest.unmock('expo-router');

// The first render draws a whole screen through real hooks.
jest.setTimeout(60000);

const ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e';
const NEXT_ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9f';
const SERIES_ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d01';
const PAGE = `/community-life/occurrence/${ID}`;
const FORM = `/community-life/occurrence/edit/${ID}`;
const EVENT = `/community-life/events/${ID}`;
const SERIES = `/community-life/events/series/${SERIES_ID}`;
const TITLE = 'Tuesday drop-in';

/** Far enough ahead to be still to come whenever this runs. A Tuesday, in winter, in London. */
const at = (time: string, minutes = 0) =>
  new Date(Date.parse(`2035-03-06T${time}:00Z`) + minutes * 60_000).toISOString();

/** What a series and a date of it say alike. */
const both = {
  title: TITLE,
  slug: 'tuesday-drop-in',
  summary: 'Tea, and help with forms.',
  description: 'Tea, and help with forms. Everybody is welcome.',
  categoryKey: 'community-meeting',
  organizationId: null,
  organizationName: null,
  organizerUserId: ME,
  hostName: 'Kwame Mensah',
  isOrganizerVerified: false,
  attendanceMode: 'InPerson',
  location: { countryCode: 'GB', regionName: 'Holbeck', cityName: 'Leeds', displayName: 'Leeds' },
  venue: {
    name: null as string | null,
    addressLine1: '1 High Street',
    addressLine2: null,
    landmark: 'By the bridge',
    postalCode: null as string | null,
    latitude: 53.8,
    longitude: -1.55,
    onlineUrl: null,
  },
  contact: {
    phone: '+447700900123',
    whatsApp: '+447700900124',
    email: 'host@example.org',
    website: 'https://example.org',
    contactName: 'Ada',
  },
  status: 'Published',
  visibility: 'Public',
  createdAt: '2026-10-20T09:00:00+00:00',
};

const seriesAsCreated: SeriesWire = {
  ...both,
  seriesId: SERIES_ID,
  recurrence: {
    frequency: 'Weekly',
    interval: 1,
    byWeekday: [2],
    byMonthDay: [],
    endKind: 'Never',
    exceptions: [],
    description: 'Every week on Tuesday',
  },
  startDate: '2035-01-02',
  startTime: '19:00:00',
  durationMinutes: 120,
  timeZoneId: 'Europe/London',
  capacity: 40,
  nextOccurrence: null,
  occurrenceCount: 34,
  completedCount: 9,
  cancelledOccurrenceCount: 0,
  revision: 7,
};

/** One date of it, as the server writes the event it also is. */
const dateAsCreated = {
  ...both,
  eventId: ID,
  seriesId: SERIES_ID as string | null,
  occurrenceStatus: 'Scheduled',
  schedule: { startsAt: at('19:00'), endsAt: at('21:00'), timeZoneId: 'Europe/London' },
  originalStartsAt: null as string | null,
  capacity: { maximum: 40, goingCount: 12, interestedCount: 0, waitlistCount: 0, remainingPlaces: 28, isFull: false },
  isFree: true,
  revision: 3,
};

let queries: QueryClient;

const routes = {
  _layout: () => (
    <Surroundings queries={queries}>
      <Stack screenOptions={{ headerShown: false }} />
    </Surroundings>
  ),
  'community-life/occurrence/[id]': OccurrenceScreen,
  'community-life/occurrence/edit/[id]': EditDateScreen,
};

let mock: MockAdapter;
let consoleError: jest.SpyInstance;
/** What the server holds. */
let series: SeriesWire;
let date: typeof dateAsCreated;
/** A date once changed on its own. The server keeps this and shows it to nobody. */
let isException: boolean;

/** The date as its own page reads it. */
const occurrence = () => ({
  occurrenceId: date.eventId,
  seriesId: date.seriesId,
  sequence: 10,
  title: date.title,
  slug: date.slug,
  ...date.schedule,
  localDate: date.schedule.startsAt.slice(0, 10),
  status: date.occurrenceStatus,
  eventStatus: date.status,
  originalStartsAt: date.originalStartsAt,
  location: date.location,
  capacity: date.capacity,
  isNext: false,
  revision: date.revision,
});

const CHANGED_SINCE = refusal(
  'community-life.revision.conflict',
  'Somebody else changed this while you were editing. Reload and try again.'
);

/** Takes a save by the server's own rules. */
function take({ scope, occurrenceId, baseRevision, ...changes }: UpdateEventSeriesRequest): [number, object] {
  const { title = date.title, startTime, durationMinutes, ...rest } = changes;
  const isTimed = startTime !== undefined || durationMinutes !== undefined;

  if (scope === 'ThisAndFuture') {
    if (baseRevision !== series.revision) return [409, CHANGED_SINCE];
    series = { ...series, title, revision: series.revision + 1 };
    if (isException) return [200, { data: series }];
  } else {
    // The version is checked for the time and again for the rest, and the first has moved it on.
    const checks = Number(isTimed) + Number('title' in changes || Object.keys(rest).length > 0);
    if (baseRevision !== undefined && (baseRevision !== date.revision || checks > 1)) return [409, CHANGED_SINCE];
    isException = true;
  }

  date = { ...date, title, revision: date.revision + 1 };
  if (isTimed) {
    // Without a start it is the one the series has, whatever the date's own was.
    const start = startTime ?? series.startTime.slice(0, 5);
    date.schedule = { ...date.schedule, startsAt: at(start), endsAt: at(start, durationMinutes ?? 120) };
    if (scope === 'ThisOccurrence') {
      date.originalStartsAt = dateAsCreated.schedule.startsAt;
      date.occurrenceStatus = 'Rescheduled';
    }
  }
  return [200, { data: series }];
}

beforeEach(() => {
  series = seriesAsCreated;
  date = dateAsCreated;
  isException = false;
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn({ residenceCountry: 'GB' });
  queries = newClient();

  mock = new MockAdapter(apiClient);
  mock.onGet(EVENT).reply(() => [200, { data: date }]);
  mock.onGet(SERIES).reply(() => [200, { data: series }]);
  mock.onGet(`/community-life/events/occurrences/${ID}`).reply(() => [200, { data: occurrence() }]);
  mock.onPut(SERIES).reply(({ data }) => take(JSON.parse(data)));
});

afterEach(() => {
  onlineManager.setOnline(true);
  mock.restore();
  consoleError.mockRestore();
  resetSession();
});

/** Opens the app at an address. Whatever else a screen asks for is not there. */
async function open(address: string) {
  mock.onAny().reply(404, {});
  await renderRouter(routes, { initialUrl: address });
}

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);

/** The form, with the title it is filled in with. */
const filledIn = (title = TITLE) => screen.findByDisplayValue(title);

async function openForm() {
  await open(FORM);
  await filledIn();
}

/** Types a title, saves, and answers the question. */
async function save(title: string, answer = 'Just this date') {
  type('Title', title);
  await press('Save changes');
  await press(answer);
}

const saves = () => mock.history.put.map((request) => ({ to: request.url, body: JSON.parse(request.data) }));

/** Nothing is sent, watched for long enough that an answer has been acted on. */
const expectNothingSent = () =>
  expect(waitFor(() => expect(saves()).not.toEqual([]), { timeout: 500 })).rejects.toThrow();

describe('"Edit this date" on the page of a date', () => {
  it('opens a form filled in with what that date says, and not with what its series says', async () => {
    date = {
      ...dateAsCreated,
      title: 'Drop-in with a solicitor',
      summary: 'Bring your papers.',
      description: 'Bring your papers. A solicitor is here from eight.',
      schedule: { ...dateAsCreated.schedule, startsAt: at('20:00'), endsAt: at('21:30') },
      location: { ...both.location, regionName: 'Beeston' },
      venue: { ...both.venue, name: 'Civic Hall', addressLine1: '2 Low Street', landmark: 'Opposite the market' },
      capacity: { ...dateAsCreated.capacity, maximum: 25 },
      contact: { ...both.contact, phone: '+447700900199', website: 'https://solicitor.example.org' },
    };
    await open(PAGE);
    await press('Edit this date');

    expect(await filledIn('Drop-in with a solicitor')).toBeTruthy();
    for (const [label, value] of [
      ['Summary', 'Bring your papers.'],
      ['Description (optional)', 'Bring your papers. A solicitor is here from eight.'],
      ['Starts', '20:00'],
      ['Ends', '21:30'],
      ['Venue name', 'Civic Hall'],
      ['Address', '2 Low Street'],
      ['Landmark (optional)', 'Opposite the market'],
      ['Area (optional)', 'Beeston'],
      ['Places (optional)', '25'],
      ['Phone (optional)', '+447700900199'],
      ['WhatsApp (optional)', '+447700900124'],
      ['Email (optional)', 'host@example.org'],
      ['Website (optional)', 'https://solicitor.example.org'],
    ]) {
      expect([label, screen.getByLabelText(label).props.value]).toEqual([label, value]);
    }
    expect(screen.getByRole('button', { name: 'Town: Leeds. Change' })).toBeTruthy();
    // The day is said, and there is no field for it.
    expect(screen.getByText('Tue 6 Mar 2035')).toBeTruthy();
  });

  it.each([
    ['Just this date', 'ThisOccurrence', dateAsCreated.revision, 'Date updated'],
    ['This date and later', 'ThisAndFuture', seriesAsCreated.revision, 'Dates updated'],
  ])('saves a change once, for the dates that were chosen: %s', async (answer, scope, baseRevision, done) => {
    await open(PAGE);
    await press('Edit this date');
    await filledIn();

    type('Title', 'Drop-in with a solicitor');
    await press('Save changes');
    // It asks which dates it is for before anything goes.
    expect(await screen.findByText('Which dates is this for?')).toBeTruthy();
    expect(saves()).toEqual([]);
    await press(answer);

    // Back on the page of the date, which says what the server says now.
    expect(await screen.findByText(done)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    expect(screen.getAllByText('Drop-in with a solicitor')).not.toEqual([]);
    expect(saves()).toEqual([
      { to: SERIES, body: { scope, occurrenceId: ID, baseRevision, title: 'Drop-in with a solicitor' } },
    ]);
    // Not through the event's own form, which the next save of the series would undo.
    expect(mock.history.patch).toEqual([]);
  });

  it.each([
    ['has begun', () => void (date.schedule = { ...date.schedule, startsAt: '2026-03-03T19:00:00.000Z' })],
    ['was called off', () => void (date.occurrenceStatus = 'Cancelled')],
  ])('is not there on one that %s', async (_what, change) => {
    date = { ...dateAsCreated };
    change();
    await open(PAGE);

    // The buttons are drawn together, once the page knows who runs it.
    expect(await screen.findByRole('button', { name: 'Manage attendees' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit this date' })).toBeNull();
  });
});

describe('the form that edits a date', () => {
  it('sends nothing when the answer is not yet', async () => {
    await openForm();
    await save('Drop-in with a solicitor', 'Not yet');

    await expectNothingSent();
    expect(await filledIn('Drop-in with a solicitor')).toBeTruthy();
  });

  it('changes the time and the words of one date in one save, and its page says what the time was', async () => {
    await open(PAGE);
    await press('Edit this date');
    await filledIn();
    type('Starts', '20:00');
    type('Ends', '22:00');
    await save('Drop-in with a solicitor');

    expect(await screen.findByText('Date updated')).toBeTruthy();
    // No version. The server would check it twice, and refuse this.
    expect(saves().map(({ body }) => body)).toEqual([
      { scope: 'ThisOccurrence', occurrenceId: ID, title: 'Drop-in with a solicitor', startTime: '20:00' },
    ]);
    expect(await screen.findByText(/This was originally at 19:00\./)).toBeTruthy();
    expect(screen.queryByText(/originally 6 Mar/)).toBeNull();
  });

  it('keeps the start of a date that was moved when only its end changes', async () => {
    date = {
      ...dateAsCreated,
      schedule: { ...dateAsCreated.schedule, startsAt: at('20:00'), endsAt: at('22:00') },
      originalStartsAt: at('19:00'),
      occurrenceStatus: 'Rescheduled',
    };
    await openForm();
    type('Ends', '21:30');
    await press('Save changes');
    await press('Change it');

    expect(await screen.findByText('Date updated')).toBeTruthy();
    expect(saves().map(({ body }) => body)).toEqual([
      { scope: 'ThisOccurrence', occurrenceId: ID, baseRevision: 3, startTime: '20:00', durationMinutes: 90 },
    ]);
    expect(date.schedule).toMatchObject({ startsAt: at('20:00'), endsAt: at('21:30') });
  });

  it('says what each answer does, and who is told', async () => {
    await openForm();
    type('Title', 'Drop-in with a solicitor');
    await press('Save changes');

    expect(await screen.findByText(/“Just this date” changes this one alone\./)).toBeTruthy();
    expect(screen.getByText(/“This date and later” changes the series, and every date from this one on/)).toBeTruthy();
    expect(screen.getByText(/Nobody is told, because the time and the place stay the same\./)).toBeTruthy();
    await press('Not yet');

    type('Starts', '18:30');
    await press('Save changes');
    expect(await screen.findByText(/Everybody going is told that it has changed\./)).toBeTruthy();
  });

  it('can only be for this date when it already differs from its series', async () => {
    date = { ...dateAsCreated, title: 'Drop-in with a solicitor' };
    await open(FORM);
    await filledIn('Drop-in with a solicitor');
    type('Title', 'Drop-in with two solicitors');
    await press('Save changes');

    expect(await screen.findByText('Change just this date?')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'This date and later' })).toBeNull();
    await press('Change it');
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0].body).toMatchObject({ scope: 'ThisOccurrence', title: 'Drop-in with two solicitors' });
  });

  it('says so when the server left this date out of a change to the later ones, and changes it too', async () => {
    // Changed on its own once and then back, so nothing shows it.
    isException = true;
    await openForm();
    await save('Drop-in with a solicitor', 'This date and later');

    expect(await screen.findByText('This date was left out')).toBeTruthy();
    expect(screen.queryByText('Dates updated')).toBeNull();
    await press('Change it too');

    expect(await screen.findByText('Date updated')).toBeTruthy();
    expect(saves().map(({ body }) => body)).toEqual([
      { scope: 'ThisAndFuture', occurrenceId: ID, baseRevision: 7, title: 'Drop-in with a solicitor' },
      { scope: 'ThisOccurrence', occurrenceId: ID, baseRevision: 3, title: 'Drop-in with a solicitor' },
    ]);
  });

  it('takes nobody off the next screen when the save takes longer than they do', async () => {
    let answer = () => {};
    mock.onPut(SERIES).reply(
      ({ data }) => new Promise((resolve) => (answer = () => resolve(take(JSON.parse(data)))))
    );
    await open(PAGE);
    await press('Edit this date');
    await filledIn();
    await save('Drop-in with a solicitor');
    await waitFor(() => expect(saves()).toHaveLength(1));

    await press('Go back');
    act(() => router.push(`/community-life/occurrence/${NEXT_ID}`));
    answer();

    expect(await screen.findByText('Date updated')).toBeTruthy();
    expect(screen).toHavePathname(`/community-life/occurrence/${NEXT_ID}`);
  });

  it('has no address for a date that is online', async () => {
    date = { ...dateAsCreated, attendanceMode: 'Online' };
    await openForm();

    expect(screen.getByText('This date is online, so it has no address.')).toBeTruthy();
    expect(screen.queryByLabelText('Address')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Town/ })).toBeNull();
  });
});

describe('a save that did not go through', () => {
  it('says why it was refused, in the server’s words, and keeps what was typed', async () => {
    const REASON = 'That event has been cancelled.';
    mock.onPut(SERIES).reply(409, refusal('community-life.event.cancelled', REASON));
    await openForm();
    await save('Drop-in with a solicitor');

    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(screen.getByText(REASON)).toBeTruthy();
    await press('OK');
    expect(await filledIn('Drop-in with a solicitor')).toBeTruthy();
    expect(screen).toHavePathname(FORM);
  });

  it.each(['Just this date', 'This date and later'])(
    'says that somebody else changed the date first, sends nothing, and opens it again: %s',
    async (answer) => {
      await openForm();
      type('Starts', '20:00');
      date = { ...dateAsCreated, title: 'Drop-in, now upstairs', revision: 4 };
      await save('Drop-in with a solicitor', answer);

      expect(await screen.findByText('This date has changed')).toBeTruthy();
      expect(saves()).toEqual([]);
      await press('Open it again');
      expect(await filledIn('Drop-in, now upstairs')).toBeTruthy();
      expect(screen.getByLabelText('Starts').props.value).toBe('19:00');
    }
  );

  it('says the same when the server is the one to notice', async () => {
    await openForm();
    series = { ...seriesAsCreated, revision: 8 };
    await save('Drop-in with a solicitor', 'This date and later');

    expect(await screen.findByText('This date has changed')).toBeTruthy();
    expect(screen.queryByText('Not saved')).toBeNull();
    await press('Keep editing');
    expect(await filledIn('Drop-in with a solicitor')).toBeTruthy();
  });

  it('says that one nobody answered may have been saved, and does not save it a second time', async () => {
    // It got there, and the answer did not get back.
    mock.onPut(SERIES).reply(({ data }) => {
      take(JSON.parse(data));
      return Promise.reject(Object.assign(new Error('Network Error'), { isAxiosError: true }));
    });
    await openForm();
    await save('Drop-in with a solicitor');

    expect(await screen.findByText('We cannot tell whether it was saved')).toBeTruthy();
    expect(screen.queryByText('Not saved')).toBeNull();
    await press('OK');

    await press('Save changes');
    await press('Just this date');
    expect(await screen.findByText(/an earlier save of yours went through after all/)).toBeTruthy();
    expect(saves()).toHaveLength(1);
  });

  it('says that nothing was saved when there is no connection to begin with', async () => {
    await openForm();
    mock.onGet(EVENT).networkError();
    // The phone knows it. A save is otherwise held then, and sent when there is a connection.
    onlineManager.setOnline(false);
    await save('Drop-in with a solicitor');

    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(screen.getByText('Check your connection and try again. What you typed is still here.')).toBeTruthy();
    expect(saves()).toEqual([]);
  });
});

describe('a date with no form', () => {
  it('says that nobody answered, not that it is gone, and reads it again', async () => {
    mock.onGet(EVENT).networkError();
    await open(FORM);

    expect(await screen.findByText('Could not open this date')).toBeTruthy();
    expect(screen.queryByText('Date not found')).toBeNull();

    mock.onGet(EVENT).reply(200, { data: date });
    await press('Try again');
    expect(await filledIn()).toBeTruthy();
  });

  it.each([
    ['that is not there', () => void mock.onGet(EVENT).reply(404, refusal('community-life.event.not-found', 'Gone.'))],
    ['of no series, which has a form of its own', () => void (date = { ...dateAsCreated, seriesId: null })],
  ])('says so of one %s', async (_which, change) => {
    change();
    await open(FORM);

    expect(await screen.findByText('Date not found')).toBeTruthy();
  });

  it.each([
    ['has begun', { schedule: { ...dateAsCreated.schedule, startsAt: '2026-03-03T19:00:00.000Z' } }, /already begun/],
    ['was called off', { occurrenceStatus: 'Cancelled' }, /was called off/],
    ['somebody else organises', {}, /organised by someone else/],
  ])('says why one that %s cannot be changed', async (what, change, sentence) => {
    date = { ...dateAsCreated, ...change };
    if (what.startsWith('somebody')) series = { ...seriesAsCreated, organizerUserId: 'somebody-else' };
    await open(FORM);

    expect(await screen.findByText(sentence)).toBeTruthy();
    expect(screen.queryByLabelText('Title')).toBeNull();
  });
});
