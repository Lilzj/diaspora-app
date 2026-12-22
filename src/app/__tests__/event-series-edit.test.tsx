/**
 * "Edit this series" — 22 Dec 2026.
 *
 * It opened the form for a new series, with nothing filled in, and saving made a second one beside
 * the first. Whoever had said they were coming to the first was told nothing.
 *
 * The way from one screen to the next is Expo Router's own here, so a button leads where it leads in
 * the app. Only the network is stubbed, and what it holds changes when the app saves.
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
import type { SeriesWire } from '@/lib/api/community-programme-api';
import {
  ME,
  newClient,
  ORG_ID,
  refusal,
  resetSession,
  role,
  signIn,
  Surroundings,
} from './support/community-life';
import CreateSeriesScreen from '../community-life/series/create';
import EditSeriesScreen from '../community-life/series/edit/[id]';
import SeriesDetailScreen from '../community-life/series/[id]';

jest.unmock('expo-router');

// The first render draws a whole screen through real hooks.
jest.setTimeout(60000);

const ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d01';
const PAGE = `/community-life/series/${ID}`;
const FORM = `/community-life/series/edit/${ID}`;
const SERIES = `/community-life/events/series/${ID}`;
const ROLE = `/communities/organizations/${ORG_ID}/capabilities`;
const TITLE = 'Tuesday drop-in';

/** A series as the server writes one, organised by whoever holds the phone. */
const asCreated: SeriesWire = {
  seriesId: ID,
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
  recurrence: {
    frequency: 'Weekly',
    interval: 1,
    byWeekday: [2],
    byMonthDay: [],
    endKind: 'Never',
    until: null,
    count: null,
    exceptions: [],
    description: 'Every week on Tuesday',
  },
  startDate: '2026-10-27',
  startTime: '19:00:00',
  durationMinutes: 120,
  timeZoneId: 'Europe/London',
  attendanceMode: 'InPerson',
  location: { countryCode: 'GB', regionName: 'Holbeck', cityName: 'Leeds', displayName: 'Leeds' },
  venue: {
    name: null,
    addressLine1: '1 High Street',
    addressLine2: null,
    landmark: 'By the bridge',
    postalCode: null,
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
  capacity: 40,
  status: 'Published',
  visibility: 'Public',
  nextOccurrence: null,
  occurrenceCount: 34,
  completedCount: 9,
  cancelledOccurrenceCount: 0,
  revision: 7,
  createdAt: '2026-10-20T09:00:00+00:00',
};

let queries: QueryClient;

const routes = {
  _layout: () => (
    <Surroundings queries={queries}>
      <Stack screenOptions={{ headerShown: false }} />
    </Surroundings>
  ),
  'community-life/series/[id]': SeriesDetailScreen,
  'community-life/series/create': CreateSeriesScreen,
  'community-life/series/edit/[id]': EditSeriesScreen,
};

let mock: MockAdapter;
let consoleError: jest.SpyInstance;
/** What the server holds. */
let held: SeriesWire;

beforeEach(() => {
  held = asCreated;
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn({ residenceCountry: 'GB' });
  queries = newClient();

  mock = new MockAdapter(apiClient);
  mock.onGet(SERIES).reply(() => [200, { data: held }]);
  mock.onGet(`${SERIES}/occurrences`).reply(200, { data: { items: [], nextCursor: null, hasMore: false } });
  mock.onPut(SERIES).reply(({ data }) => {
    const { title = held.title } = JSON.parse(data) as { title?: string };
    held = { ...held, title, revision: held.revision + 1 };
    return [200, { data: held }];
  });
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

/** The form, with the title it is filled in with. */
const filledIn = (title = TITLE) => screen.findByDisplayValue(title);

async function openForm() {
  await open(FORM);
  await filledIn();
}

/** Types a title, saves, and answers the question. */
async function save(title: string) {
  fireEvent.changeText(screen.getByLabelText('Title'), title);
  await press('Save changes');
  await press('Change them');
}

const saves = () => mock.history.put.map((request) => ({ to: request.url, body: JSON.parse(request.data) }));

describe('"Edit this series" on the page of a series', () => {
  it('opens a form filled in with what the series says now', async () => {
    await open(PAGE);
    await press('Edit this series');

    expect(await filledIn()).toBeTruthy();
    for (const [label, value] of [
      ['Summary', 'Tea, and help with forms.'],
      ['Description (optional)', 'Tea, and help with forms. Everybody is welcome.'],
      ['Starts', '19:00'],
      ['Ends', '21:00'],
      ['Address', '1 High Street'],
      ['Landmark (optional)', 'By the bridge'],
      ['Area (optional)', 'Holbeck'],
      ['Places per date (optional)', '40'],
      ['Phone (optional)', '+447700900123'],
      ['WhatsApp (optional)', '+447700900124'],
      ['Email (optional)', 'host@example.org'],
      ['Website (optional)', 'https://example.org'],
    ]) {
      expect([label, screen.getByLabelText(label).props.value]).toEqual([label, value]);
    }
    expect(screen.getByRole('button', { name: 'Town: Leeds. Change' })).toBeTruthy();
  });

  it('changes that series, once, for every date still to come, and makes no second one', async () => {
    await open(PAGE);
    await press('Edit this series');
    await filledIn();

    fireEvent.changeText(screen.getByLabelText('Title'), 'Wednesday drop-in');
    await press('Save changes');
    // It asks which dates it is for before anything goes.
    expect(await screen.findByText('Change every date still to come?')).toBeTruthy();
    expect(saves()).toEqual([]);
    await press('Change them');

    // Back on the page of the series, which says what the server says now.
    expect(await screen.findByText('Series updated')).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    expect(screen.getAllByRole('header', { name: 'Wednesday drop-in' })).not.toEqual([]);
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(saves()).toEqual([
      { to: SERIES, body: { scope: 'EntireSeries', baseRevision: 7, title: 'Wednesday drop-in' } },
    ]);
    expect(mock.history.post).toEqual([]);
  });
});

describe('the form that edits a series', () => {
  it('sends nothing when the answer is not yet', async () => {
    await openForm();
    fireEvent.changeText(screen.getByLabelText('Title'), 'Wednesday drop-in');
    await press('Save changes');
    await press('Not yet');

    // Long enough for an answer to have been acted on.
    await expect(waitFor(() => expect(saves()).not.toEqual([]), { timeout: 500 })).rejects.toThrow();
    expect(await filledIn('Wednesday drop-in')).toBeTruthy();
  });

  it('has nothing to save until something is changed, and says what is still needed', async () => {
    await openForm();
    const button = () => screen.getByRole('button', { name: 'Save changes' });

    expect(button()).toBeDisabled();

    fireEvent.changeText(screen.getByLabelText('Title'), '');
    expect(screen.getByText('Still needed: Title')).toBeTruthy();
    expect(button()).toBeDisabled();

    fireEvent.changeText(screen.getByLabelText('Title'), 'Wednesday drop-in');
    expect(button()).toBeEnabled();

    fireEvent.changeText(screen.getByLabelText('Starts'), 'seven');
    expect(screen.getByText('Write the times in hours and minutes, like 18:30.')).toBeTruthy();
    expect(button()).toBeDisabled();
  });

  it('says that people going are told, when the time changes', async () => {
    await openForm();
    fireEvent.changeText(screen.getByLabelText('Ends'), '20:30');
    await press('Save changes');

    expect(await screen.findByText(/Everybody going is told that it has changed\./)).toBeTruthy();
    await press('Change them');

    await waitFor(() =>
      expect(saves()).toEqual([
        { to: SERIES, body: { scope: 'EntireSeries', baseRevision: 7, durationMinutes: 90 } },
      ])
    );
  });

  it('leaves the old area and the old pin behind when the town changes', async () => {
    await openForm();
    await press('Town: Leeds. Change');
    fireEvent.changeText(screen.getByPlaceholderText('Search for your town'), 'York');
    fireEvent.press(await screen.findByText('Use “York”'));

    expect(await screen.findByRole('button', { name: 'Town: York. Change' })).toBeTruthy();
    expect(screen.getByLabelText('Area (optional)').props.value).toBe('');
    await press('Save changes');
    await press('Change them');

    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0].body).toEqual({
      scope: 'EntireSeries',
      baseRevision: 7,
      countryCode: 'GB',
      cityName: 'York',
      regionName: '',
      venue: { ...asCreated.venue, latitude: null, longitude: null },
    });
  });

  it('keeps what is being typed when the series is read again behind it', async () => {
    await openForm();
    fireEvent.changeText(screen.getByLabelText('Title'), 'Wednesday drop-in');

    held = { ...asCreated, title: 'Tuesday lunch', capacity: 60, revision: 9 };
    // What a phone does when its connection comes back.
    act(() => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    // Long enough for the answer to have been drawn.
    const isReplaced = () => expect(screen.getByLabelText('Title').props.value).toBe('Tuesday lunch');
    await expect(waitFor(isReplaced, { timeout: 500 })).rejects.toThrow();
    expect(mock.history.get.filter((request) => request.url === SERIES)).toHaveLength(2);

    await press('Save changes');
    await press('Change them');
    await waitFor(() => expect(saves()).toHaveLength(1));
    // Still against the version it was filled in from: the server can tell that it has changed, and
    // the 60 places somebody else gave it are not put back to 40.
    expect(saves()[0].body).toEqual({ scope: 'EntireSeries', baseRevision: 7, title: 'Wednesday drop-in' });
  });

  it('takes nobody off the next screen when the save takes longer than they do', async () => {
    let answer = () => {};
    mock.onPut(SERIES).reply(() => new Promise((resolve) => (answer = () => resolve([200, { data: held }]))));
    await open(PAGE);
    await press('Edit this series');
    await filledIn();
    await save('Wednesday drop-in');
    await waitFor(() => expect(saves()).toHaveLength(1));

    await press('Go back');
    act(() => router.push('/community-life/series/create'));
    answer();

    expect(await screen.findByText('Series updated')).toBeTruthy();
    expect(screen).toHavePathname('/community-life/series/create');
  });

  it('shows the parts of an address that another form gave it', async () => {
    held = { ...asCreated, venue: { ...asCreated.venue, name: 'Civic Hall', postalCode: 'LS1 1AA' } };
    await openForm();

    expect(screen.getByLabelText('Venue name').props.value).toBe('Civic Hall');
    expect(screen.getByLabelText('Postcode').props.value).toBe('LS1 1AA');
    expect(screen.queryByLabelText('Address line 2')).toBeNull();
  });

  it('has no address for a series that is online', async () => {
    held = { ...asCreated, attendanceMode: 'Online', venue: { onlineUrl: 'https://meet.example.org/a' } };
    await openForm();

    expect(screen.queryByLabelText('Address')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Town/ })).toBeNull();
  });
});

describe('a save that did not go through', () => {
  it('says why it was refused, in the server’s words, and keeps what was typed', async () => {
    const REASON = 'That repeating event has finished or been called off.';
    mock.onPut(SERIES).reply(409, refusal('community-life.series.terminal', REASON));
    await openForm();
    await save('Wednesday drop-in');

    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(screen.getByText(REASON)).toBeTruthy();
    await press('OK');
    expect(await filledIn('Wednesday drop-in')).toBeTruthy();
    expect(screen).toHavePathname(FORM);
  });

  describe('because the series changed first', () => {
    const changeFirst = async () => {
      mock
        .onPut(SERIES)
        .reply(
          409,
          refusal(
            'community-life.revision.conflict',
            'Somebody else changed this while you were editing. Reload and try again.'
          )
        );
      await openForm();
      held = { ...asCreated, title: 'Tuesday lunch', revision: 9 };
      await save('Wednesday drop-in');
      expect(await screen.findByText('This series has changed')).toBeTruthy();
    };

    it('says so, and opens it again as it is now', async () => {
      await changeFirst();
      await press('Open it again');

      expect(await filledIn('Tuesday lunch')).toBeTruthy();
      // And a change made to that one is a change to that one.
      mock.onPut(SERIES).reply(200, { data: held });
      await save('Thursday lunch');
      await waitFor(() => expect(saves()).toHaveLength(2));
      expect(saves()[1].body).toEqual({ scope: 'EntireSeries', baseRevision: 9, title: 'Thursday lunch' });
    });

    it('keeps what was typed for somebody who would rather copy it first', async () => {
      await changeFirst();
      await press('Keep editing');

      expect(await filledIn('Wednesday drop-in')).toBeTruthy();
    });

    it('keeps what was typed when nobody answers the second reading', async () => {
      await changeFirst();
      mock.onGet(SERIES).networkError();
      await press('Open it again');

      expect(await screen.findByText('Could not open it again')).toBeTruthy();
      await press('OK');
      expect(await filledIn('Wednesday drop-in')).toBeTruthy();
    });
  });

  it('says that one nobody answered may have been saved', async () => {
    mock.onPut(SERIES).networkError();
    await openForm();
    // The phone knows it has no connection. A save is otherwise held then, and sent when there is one.
    onlineManager.setOnline(false);
    await save('Wednesday drop-in');

    expect(await screen.findByText('We cannot tell whether it was saved')).toBeTruthy();
    expect(screen.queryByText('Not saved')).toBeNull();
    await press('OK');
    expect(await filledIn('Wednesday drop-in')).toBeTruthy();
  });
});

describe('a series that could not be opened', () => {
  it('says that nobody answered, not that it is gone, and reads it again', async () => {
    mock.onGet(SERIES).networkError();
    await open(FORM);

    expect(await screen.findByText('Could not open this series')).toBeTruthy();
    expect(screen.queryByText('Series not found')).toBeNull();

    mock.onGet(SERIES).reply(200, { data: held });
    await press('Try again');
    expect(await filledIn()).toBeTruthy();
  });

  it('says that one is not there', async () => {
    mock
      .onGet(SERIES)
      .reply(404, refusal('community-life.series.not-found', 'That repeating event does not exist, or you cannot see it.'));
    await open(FORM);

    expect(await screen.findByText('Series not found')).toBeTruthy();
  });

  it.each([
    ['Completed', 'This series has finished, so it cannot be changed.'],
    ['Cancelled', 'This series was called off, so it cannot be changed.'],
  ])('says why one that is %s cannot be changed', async (status, sentence) => {
    held = { ...asCreated, status };
    await open(FORM);

    expect(await screen.findByText(sentence)).toBeTruthy();
    expect(screen.queryByLabelText('Title')).toBeNull();
  });
});

describe('who may edit a series', () => {
  const NOT_YOURS = 'You can only edit your own events';
  const UNCHECKED = 'We could not check whether you can edit this series';
  const anOrganisations = { ...asCreated, organizerUserId: '9b0c7a52-14c5-4c0f-8a55-2f0f7a1f0b11', organizationId: ORG_ID };

  it('opens for a colleague whose role covers events', async () => {
    held = anOrganisations;
    mock.onGet(ROLE).reply(200, role('Organizer'));
    await openForm();

    expect(screen.queryByText(NOT_YOURS)).toBeNull();
  });

  it('stays shut for a volunteer', async () => {
    held = anOrganisations;
    mock.onGet(ROLE).reply(200, role('Volunteer'));
    await open(FORM);

    expect(await screen.findByText(NOT_YOURS)).toBeTruthy();
    expect(screen.queryByLabelText('Title')).toBeNull();
  });

  it('says it could not check when their role is not read, and asks again', async () => {
    held = anOrganisations;
    mock.onGet(ROLE).networkError();
    await open(FORM);

    expect(await screen.findByText(UNCHECKED)).toBeTruthy();
    expect(screen.queryByText(NOT_YOURS)).toBeNull();

    mock.onGet(ROLE).reply(200, role('Organizer'));
    await press('Try again');
    expect(await filledIn()).toBeTruthy();
  });
});

it('makes a new series only on the form for a new one, whatever its address says', async () => {
  await open(`/community-life/series/create?seriesId=${ID}`);

  expect(await screen.findByText('New recurring event')).toBeTruthy();
  expect(screen.queryByText('Edit series')).toBeNull();
});
