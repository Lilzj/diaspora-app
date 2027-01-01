/**
 * An organiser moves an event they have created — 26 Dec 2026.
 *
 * The form that changes an event offered neither its date, its times and its timezone nor its
 * place, and did not say so. Whoever had to move one by an hour could only cancel it and make
 * another, and lost everybody who had said they were coming.
 *
 * The real screen, hooks and API client, on a server that holds one event and keeps what it is
 * sent. The event is in Mauritius, which is not where this runs, so a form that took this device's
 * clock for the event's would show it.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { DatePickerInput } from '@/components/DatePickerInput';
import { apiClient } from '@/lib/transport/apiClient';
import EditEventScreen from '../community-life/event/edit/[id]';
import { newClient, refusal, renderScreen, resetSession, signIn, Surroundings } from './support/community-life';
import { ANSWER_LOST, NEVER_ARRIVED, press, readAndClose, type } from './support/drafts';
import { EVENT, EVENT_ID, serveEvent, type HeldEvent } from './support/one-event';

// A photo is chosen and uploaded at once. What is of interest here is what a save does with it.
jest.mock('@/hooks/photo-source', () => ({
  usePhotoSource: () => ({
    ask: (_title: string, pick: (source: string) => void) => pick('library'),
    launch: () => Promise.resolve([{ uri: 'file://lunch.jpg' }]),
  }),
}));
jest.mock('@/lib/api/media-api', () => ({
  ...jest.requireActual('@/lib/api/media-api'),
  uploadDirect: () => Promise.resolve({ mediaId: 'photo-1' }),
}));

// The first render loads a whole screen through real hooks.
jest.setTimeout(60000);

const SCHEDULE = `POST ${EVENT}/schedule`;
const LOCATION = `POST ${EVENT}/location`;
const CONTENT = `PATCH ${EVENT}`;
const READ = `GET ${EVENT}`;
const PHOTO = `POST ${EVENT}/media`;

let mock: MockAdapter;
let server: ReturnType<typeof serveEvent>;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: EVENT_ID });
  // Whoever organises it lives in another country than the one it is in.
  signIn({ residenceCountry: 'GB' });
});

afterEach(() => {
  mock.restore();
  resetSession();
  onlineManager.setOnline(true);
  jest.clearAllMocks();
});

async function open(over: Partial<HeldEvent> = {}) {
  server = serveEvent(mock, over);
  mock.onGet('/community-life/catalogue').reply(200, {
    data: { eventCategories: [{ key: 'networking', name: 'Networking' }, { key: 'wedding', name: 'Wedding' }] },
  });
  mock.onAny().reply(404, {});
  renderScreen(<EditEventScreen />);
  await screen.findByRole('button', { name: 'Save changes' }, { timeout: 40000 });
}

const going = (goingCount: number) => ({
  capacity: { maximum: 40, goingCount, interestedCount: 0, waitlistCount: 0, isFull: false },
});
const NOBODY_GOING = going(0);

const schedule = (startsAt: string, endsAt: string, timeZoneId: string, over = {}) => ({
  schedule: { startsAt, endsAt, timeZoneId, registrationDeadline: null, checkInOpensAt: null, ...over },
});

const valueOf = (label: string) => screen.getByLabelText(label).props.value;
const requests = () => server.sent.map(({ request }) => request);
const save = () => press('Save changes');

/** The form has closed, and said that everything is saved. */
async function isSaved() {
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  expect(await screen.findByText('Event updated')).toBeOnTheScreen();
}

type DateField = 'Date' | 'End date';
const dateField = (name: DateField) =>
  screen.UNSAFE_getAllByType(DatePickerInput).find(({ props }) => props.label.startsWith(name))!;
/** The day it holds. How that is written is up to the picker. */
const dateIn = (name: DateField) => dateField(name).props.value;

/** Opens the calendar of this field, and presses a day in it. */
function chooseDay(name: DateField, day: string, turn?: 'Next month' | 'Previous month') {
  const [, shown] = within(dateField(name)).getAllByText(/./);
  fireEvent.press(shown);
  if (turn) press(turn);
  fireEvent.press(screen.getByText(day));
}

async function chooseTown(from: string, to: string) {
  press(`City: ${from}. Change`);
  fireEvent.changeText(screen.getByPlaceholderText('Search for your town'), to);
  fireEvent.press(await screen.findByText(`Use “${to}”`));
  await screen.findByRole('button', { name: `City: ${to}. Change` });
}

describe('the form that changes an event', () => {
  it('starts from what the event says, on the clock of the place it is in', async () => {
    await open();

    expect(dateIn('Date')).toBe('2027-03-12');
    expect(valueOf('Start time')).toBe('12:00');
    expect(valueOf('End time')).toBe('15:00');
    expect(screen.getByText('Indian/Mauritius')).toBeOnTheScreen();
    expect(screen.getByText("The timezone the event has now. It is not this device's.")).toBeOnTheScreen();

    expect(screen.getByRole('button', { name: 'City: Rose Hill. Change' })).toBeOnTheScreen();
    expect(valueOf('Area / neighborhood')).toBe('Plaines Wilhems');
    expect(valueOf('Address line')).toBe('12 Royal Road');
    expect(valueOf('Nearby landmark')).toBe('Opposite the bus station');
    expect(screen.getByText('This event is in Mauritius. Its country cannot be changed here.')).toBeOnTheScreen();

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });
});

describe('another day or time', () => {
  it('moves the event by an hour, and sends nothing else', async () => {
    await open(NOBODY_GOING);

    type('Start time', '13:00');
    type('End time', '16:00');
    save();

    await isSaved();
    expect(server.sent).toEqual([
      {
        request: SCHEDULE,
        body: {
          startsAt: '2027-03-12T09:00:00.000Z',
          endsAt: '2027-03-12T12:00:00.000Z',
          timeZoneId: 'Indian/Mauritius',
          baseRevision: 4,
        },
      },
    ]);
  });

  it('keeps the time on the clock when the event is moved over a clock change', async () => {
    // Six in the evening in London, in winter.
    await open({
      ...NOBODY_GOING,
      ...schedule('2027-03-20T18:00:00+00:00', '2027-03-20T21:00:00+00:00', 'Europe/London'),
    });

    chooseDay('Date', '3', 'Next month');
    save();

    await isSaved();
    expect(valueOf('Start time')).toBe('18:00');
    expect(server.held().schedule).toMatchObject({
      startsAt: '2027-04-03T17:00:00+00:00',
      endsAt: '2027-04-03T20:00:00+00:00',
    });
  });

  it('ends a night at the time it says, on the night the clocks change', async () => {
    // From ten in the evening to three in the morning.
    await open({
      ...NOBODY_GOING,
      ...schedule('2027-03-20T22:00:00+00:00', '2027-03-21T03:00:00+00:00', 'Europe/London'),
    });
    expect(screen.getByText('The next day')).toBeOnTheScreen();

    chooseDay('Date', '27');
    save();

    await isSaved();
    expect(server.held().schedule).toMatchObject({
      startsAt: '2027-03-27T22:00:00+00:00',
      endsAt: '2027-03-28T02:00:00+00:00',
    });
  });

  it('leaves the start alone when only the end is moved', async () => {
    // The clock says half past one twice on this night. The event starts the first time.
    await open({
      ...NOBODY_GOING,
      ...schedule('2027-10-31T00:30:00+00:00', '2027-10-31T05:00:00+00:00', 'Europe/London'),
    });
    expect(valueOf('Start time')).toBe('01:30');

    type('End time', '06:00');
    save();

    await isSaved();
    expect(server.held().schedule).toMatchObject({
      startsAt: '2027-10-31T00:30:00+00:00',
      endsAt: '2027-10-31T06:00:00+00:00',
    });
  });

  it('puts the same times on another clock', async () => {
    await open(NOBODY_GOING);

    press('Change the timezone this event is saved in');
    type('Timezone identifier', 'Europe/London');
    press('Use this timezone');
    expect(screen.getByText('You chose this.')).toBeOnTheScreen();
    save();

    await isSaved();
    expect(server.held().schedule).toMatchObject({
      startsAt: '2027-03-12T12:00:00+00:00',
      endsAt: '2027-03-12T15:00:00+00:00',
      timeZoneId: 'Europe/London',
    });
  });

  it('has nothing to save when the same is written in another way', async () => {
    await open(schedule('2027-03-12T05:30:00+00:00', '2027-03-12T11:00:00+00:00', 'Indian/Mauritius'));
    expect(valueOf('Start time')).toBe('09:30');

    type('Start time', '9:30');
    type('Title', 'Independence Day lunch ');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('takes the last day along when an event of two days starts on another', async () => {
    await open({
      ...NOBODY_GOING,
      ...schedule('2027-03-12T08:00:00+00:00', '2027-03-13T11:00:00+00:00', 'Indian/Mauritius'),
    });

    chooseDay('Date', '19');
    expect(dateIn('End date')).toBe('2027-03-20');
    // A longer one now, so the next start is only a start.
    chooseDay('End date', '21');
    chooseDay('Date', '18');
    save();

    await isSaved();
    expect(server.held().schedule).toMatchObject({
      startsAt: '2027-03-18T08:00:00+00:00',
      endsAt: '2027-03-21T11:00:00+00:00',
    });
  });

  it('keeps the deadline for signing up and the time the doors open, as long before it as they were', async () => {
    await open({
      ...NOBODY_GOING,
      ...schedule('2027-03-12T08:00:00+00:00', '2027-03-12T11:00:00+00:00', 'Indian/Mauritius', {
        registrationDeadline: '2027-03-10T20:00:00+00:00',
        checkInOpensAt: '2027-03-12T07:30:00+00:00',
      }),
    });

    chooseDay('Date', '19');
    save();

    await isSaved();
    expect(server.held().schedule).toMatchObject({
      registrationDeadline: '2027-03-17T20:00:00+00:00',
      checkInOpensAt: '2027-03-19T07:30:00+00:00',
    });
  });

  it('never leaves a deadline after the end', async () => {
    await open({
      ...NOBODY_GOING,
      ...schedule('2027-03-12T08:00:00+00:00', '2027-03-12T11:00:00+00:00', 'Indian/Mauritius', {
        registrationDeadline: '2027-03-12T10:30:00+00:00',
      }),
    });

    type('End time', '14:00');
    save();

    await isSaved();
    expect(server.held().schedule).toMatchObject({
      endsAt: '2027-03-12T10:00:00+00:00',
      registrationDeadline: '2027-03-12T10:00:00+00:00',
    });
  });

  it.each([
    ['25:00', 'Write the times in hours and minutes, like 18:30.'],
    ['16h', 'Write the times in hours and minutes, like 18:30.'],
  ])('will not send %s for a time', async (time, words) => {
    await open();
    type('End time', time);

    expect(screen.getByText(words)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('will not send an end before the start', async () => {
    await open({
      ...NOBODY_GOING,
      ...schedule('2027-03-12T08:00:00+00:00', '2027-03-14T11:00:00+00:00', 'Indian/Mauritius'),
    });
    chooseDay('End date', '11');

    expect(screen.getByText('The end has to be after the start.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('offers no other time where this device cannot tell what time it is', async () => {
    await open({
      ...NOBODY_GOING,
      ...schedule('2027-03-12T08:00:00+00:00', '2027-03-12T11:00:00+00:00', 'Mars/Olympus_Mons'),
    });

    expect(
      screen.getByText(
        'This device does not know the timezone of this event, Mars/Olympus_Mons, so its date and time cannot be changed here.'
      )
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('Start time')).not.toBeOnTheScreen();

    type('Address line', '4 Main Road');
    save();
    await isSaved();
    expect(requests()).toEqual([LOCATION]);
  });
});

describe('another place', () => {
  /** With everything an event can have that this form does not show. */
  const FULL: Partial<HeldEvent> = {
    ...NOBODY_GOING,
    attendanceMode: 'Hybrid',
    location: {
      countryCode: 'MU',
      regionName: 'Plaines Wilhems',
      cityName: 'Rose Hill',
      neighborhoodName: 'Stanley',
      neighborhoodAreaId: 'area-stanley',
    },
    venue: {
      name: 'Community hall',
      addressLine1: '12 Royal Road',
      addressLine2: 'First floor',
      landmark: 'Opposite the bus station',
      postalCode: '71368',
      latitude: -20.24,
      longitude: 57.47,
      onlineUrl: 'https://example.org/lunch',
    },
  };

  it('moves the event to another address, and loses nothing that it does not show', async () => {
    await open(FULL);
    expect(valueOf('Area / neighborhood')).toBe('Stanley');

    type('Address line', '4 Main Road');
    save();

    await isSaved();
    expect(requests()).toEqual([LOCATION]);
    expect(server.sent[0].body).toMatchObject({ baseRevision: 4 });
    expect(server.held()).toMatchObject({
      location: FULL.location,
      venue: { ...FULL.venue, addressLine1: '4 Main Road' },
    });
  });

  it('moves it to another town, and leaves the area and the pin of the old one behind', async () => {
    await open(FULL);

    await chooseTown('Rose Hill', 'Curepipe');
    expect(valueOf('Area / neighborhood')).toBe('');
    type('Venue name', 'Town hall');
    save();

    await isSaved();
    expect(server.held()).toMatchObject({
      // The country it is in, and not the one of whoever moves it.
      location: { countryCode: 'MU', cityName: 'Curepipe', regionName: null, neighborhoodAreaId: null },
      venue: { name: 'Town hall', latitude: null, longitude: null, onlineUrl: 'https://example.org/lunch' },
    });
  });

  it('keeps an area that was typed for the new town', async () => {
    await open(FULL);

    type('Area / neighborhood', 'Floreal');
    await chooseTown('Rose Hill', 'Curepipe');
    save();

    await isSaved();
    expect(server.held().location).toMatchObject({ cityName: 'Curepipe', regionName: 'Floreal', neighborhoodName: null });
  });

  it('asks for somewhere to be', async () => {
    await open();
    type('Address line', '');
    expect(screen.queryByText(/^Still needed/)).not.toBeOnTheScreen();

    type('Nearby landmark', ' ');
    expect(screen.getByText('Still needed: Address line')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('asks for no address of an event that is online', async () => {
    const nowhere = { ...FULL.venue!, name: null, addressLine1: null, addressLine2: null, landmark: null, postalCode: null };
    await open({ ...NOBODY_GOING, attendanceMode: 'Online', venue: nowhere });

    expect(screen.getByText('This event is online, so it has no address.')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Address line')).not.toBeOnTheScreen();

    type('End time', '16:00');
    save();
    await isSaved();
    expect(requests()).toEqual([SCHEDULE]);
  });
});

describe('before people who are going are told', () => {
  it('says how many there are, that they are told, and that their places stay', async () => {
    await open();
    type('End time', '16:00');
    save();

    expect(await screen.findByText('Save the new date and time?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        '3 people are going, and they keep their places. They will be told that the event has changed, and have to open it to see how. Nobody is told twice within an hour.'
      )
    ).toBeOnTheScreen();
    expect(server.sent).toEqual([]);

    press('Save and tell them');
    await isSaved();
    expect(requests()).toEqual([SCHEDULE]);
  });

  it('sends nothing on "Not yet", and keeps what was filled in', async () => {
    await open();
    type('Address line', '4 Main Road');
    save();
    await screen.findByText('Save the new place?');
    press('Not yet');

    await waitFor(() => expect(screen.queryByText('Save the new place?')).not.toBeOnTheScreen());
    expect(server.sent).toEqual([]);
    expect(valueOf('Address line')).toBe('4 Main Road');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });

  it('counts them when it is saved, and not when the form was opened', async () => {
    await open(NOBODY_GOING);
    server.change(going(1));
    type('End time', '16:00');
    type('Address line', '4 Main Road');
    save();

    expect(await screen.findByText('Save the new date, time and place?')).toBeOnTheScreen();
    expect(screen.getByText(/^1 person is going, and they keep their place\. /)).toBeOnTheScreen();
  });

  it('says so when there are more of them than are told', async () => {
    await open(going(612));
    type('End time', '16:00');
    save();

    await screen.findByText('Save the new date and time?');
    expect(
      screen.getByText(/^612 people are going, and they keep their places\. The first 500 people who answered will be told /)
    ).toBeOnTheScreen();
  });

  it.each<[string, Partial<HeldEvent>, () => void]>([
    ['of a draft, which nobody sees', { status: 'Draft' }, () => type('End time', '16:00')],
    ['of an event that nobody is going to', NOBODY_GOING, () => type('End time', '16:00')],
    ['of new words, which nobody is told about', {}, () => type('Title', 'Lunch for everybody')],
  ])('does not ask %s', async (_, over, change) => {
    await open(over);
    change();
    save();
    await isSaved();
  });
});

describe('saving more than one thing', () => {
  it('sends each part to its own route, against what the one before it left', async () => {
    await open(NOBODY_GOING);

    type('Title', 'Big  lunch ');
    press('Category: Networking. Change');
    fireEvent.press(await screen.findByText('Wedding'));
    type('Places (optional)', '');
    type('End time', '16:00');
    type('Address line', '4 Main Road');
    save();

    await isSaved();
    expect(server.sent.map(({ request, body }) => [request, body.baseRevision])).toEqual([
      [SCHEDULE, 4],
      [LOCATION, 5],
      [CONTENT, 6],
      [CONTENT, 7],
      [`PUT ${EVENT}/capacity`, 8],
    ]);
    expect(server.held()).toMatchObject({
      title: 'Big  lunch',
      categoryKey: 'wedding',
      capacity: { maximum: null },
      schedule: { endsAt: '2027-03-12T12:00:00+00:00' },
      venue: { addressLine1: '4 Main Road' },
    });
  });

  it('saves once when it is pressed twice before the button is drawn as busy', async () => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    act(() => {
      save();
      save();
    });

    await isSaved();
    expect(requests()).toEqual([SCHEDULE]);
  });

  it('says how it went to somebody who has left the form, and takes them nowhere', async () => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    let isAnswered = () => {};
    server.next(SCHEDULE, new Promise<void>((resolve) => (isAnswered = resolve)));
    save();
    await waitFor(() => expect(requests()).toEqual([SCHEDULE]));
    screen.rerender(<Surroundings queries={newClient()}>{null}</Surroundings>);
    isAnswered();

    expect(await screen.findByText('Event updated')).toBeOnTheScreen();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('says what is saved and what is not, and the next press sends the rest', async () => {
    await open(NOBODY_GOING);
    server.next(LOCATION, [400, refusal('community-life.location.unknown', 'We do not operate in that country yet.')]);

    type('End time', '16:00');
    type('Address line', '4 Main Road');
    type('Title', 'Big lunch');
    save();

    expect(
      await screen.findByText(
        'Saved: the date and time. Not saved: the place and the title. We do not operate in that country yet. Save again to send the rest.'
      )
    ).toBeOnTheScreen();
    await readAndClose('Not everything was saved');
    expect(router.back).not.toHaveBeenCalled();
    expect(valueOf('Address line')).toBe('4 Main Road');
    expect(valueOf('Title')).toBe('Big lunch');

    save();
    await isSaved();
    expect(requests()).toEqual([SCHEDULE, LOCATION, LOCATION, CONTENT]);
  });

  it('lets a part that was saved be changed again, and does not take it for somebody else’s', async () => {
    await open(NOBODY_GOING);
    server.next(LOCATION, [400, refusal('community-life.location.unknown', 'We do not operate in that country yet.')]);
    type('End time', '16:00');
    type('Address line', '4 Main Road');
    save();
    await readAndClose('Not everything was saved');

    type('End time', '17:00');
    save();

    await isSaved();
    expect(server.held()).toMatchObject({
      schedule: { endsAt: '2027-03-12T13:00:00+00:00' },
      venue: { addressLine1: '4 Main Road' },
    });
  });
});

describe('a press that does not save', () => {
  it('gives the server’s reason, and keeps everything that was filled in', async () => {
    await open(NOBODY_GOING);
    chooseDay('Date', '1', 'Previous month');
    server.next(SCHEDULE, [400, refusal('community-life.schedule.in-past', 'That event would already be over.')]);
    save();

    expect(await screen.findByText('That event would already be over.')).toBeOnTheScreen();
    await readAndClose('Not saved');
    expect(dateIn('Date')).toBe('2027-02-01');
    expect(router.back).not.toHaveBeenCalled();
  });

  it.each([
    ['was lost', ANSWER_LOST, 1],
    ['never came, because the press never arrived', NEVER_ARRIVED, 2],
  ] as const)('does not call it a failure when the answer %s, and moves the event once', async (_, what, times) => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    server.next(SCHEDULE, what);
    save();

    expect(
      await screen.findByText('No answer came back. Check your connection and save again. It cannot be saved twice.')
    ).toBeOnTheScreen();
    expect(screen.queryByText('Not saved')).not.toBeOnTheScreen();
    await readAndClose('We cannot tell whether it was saved');
    expect(valueOf('End time')).toBe('16:00');

    save();
    await isSaved();
    expect(requests()).toEqual(Array(times).fill(SCHEDULE));
    expect(server.held()).toMatchObject({ schedule: { endsAt: '2027-03-12T12:00:00+00:00' }, revision: 5 });
  });

  it('takes a time that was typed after a lost answer', async () => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    server.next(SCHEDULE, ANSWER_LOST);
    save();
    await readAndClose('We cannot tell whether it was saved');

    type('End time', '17:00');
    save();

    await isSaved();
    expect(server.held().schedule.endsAt).toBe('2027-03-12T13:00:00+00:00');
  });

  it('takes the time that it had, typed again after a lost answer', async () => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    server.next(SCHEDULE, ANSWER_LOST);
    save();
    await readAndClose('We cannot tell whether it was saved');

    // What the form knew of the event last. It has moved since, so there is something to save.
    type('End time', '15:00');
    save();

    await isSaved();
    expect(server.held().schedule.endsAt).toBe('2027-03-12T11:00:00+00:00');
  });

  it('puts a photo on once when the answer was lost, and shows it once', async () => {
    await open(NOBODY_GOING);
    press('Add a photo');
    await screen.findByRole('button', { name: 'Remove this new photo' });
    server.next(PHOTO, ANSWER_LOST);
    save();
    await readAndClose('We cannot tell whether it was saved');

    save();
    await isSaved();
    expect(requests()).toEqual([PHOTO]);
    expect(screen.getByRole('button', { name: 'Remove this photo' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Remove this new photo' })).not.toBeOnTheScreen();
  });

  it('has the other pages read the event again as soon as it may have changed', async () => {
    const readAgain = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    await open(NOBODY_GOING);
    type('End time', '16:00');

    server.next(SCHEDULE, [400, refusal('community-life.schedule.in-past', 'That event would already be over.')]);
    save();
    await readAndClose('Not saved');
    expect(readAgain).not.toHaveBeenCalled();

    server.next(SCHEDULE, ANSWER_LOST);
    save();
    await readAndClose('We cannot tell whether it was saved');
    expect(readAgain).toHaveBeenCalledTimes(1);

    // This press finds that it was saved after all.
    save();
    await isSaved();
    expect(readAgain).toHaveBeenCalledTimes(2);
    readAgain.mockRestore();
  });

  it('says what is saved when the answer to the next part is lost', async () => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    type('Address line', '4 Main Road');
    server.next(LOCATION, NEVER_ARRIVED);
    save();

    expect(
      await screen.findByText(
        'Saved: the date and time. No answer came back about the rest. Check your connection and save again. It cannot be saved twice.'
      )
    ).toBeOnTheScreen();
    expect(screen.getByText('We cannot tell whether all of it was saved')).toBeOnTheScreen();
  });

  it('sends nothing without a connection, and says so', async () => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    server.next(READ, NEVER_ARRIVED);
    save();

    expect(
      await screen.findByText('Check your connection and try again. What you filled in is still here.')
    ).toBeOnTheScreen();
    await readAndClose('Not saved');
    expect(server.sent).toEqual([]);
    expect(valueOf('End time')).toBe('16:00');
  });

  it.each([
    ['Cancelled', 'A cancelled event cannot be changed.'],
    ['Completed', 'This event has already happened, so it cannot be changed.'],
  ])('sends nothing once the event is %s', async (status, words) => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    server.change({ status });
    save();

    expect(await screen.findByText(words)).toBeOnTheScreen();
    await readAndClose('Not saved');
    expect(server.sent).toEqual([]);
  });
});

describe('an event that somebody else has changed', () => {
  it('shows what they wrote, and sends nothing before it is seen', async () => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    server.change({ title: 'Lunch for Independence Day' });
    save();

    expect(
      await screen.findByText(
        'Somebody changed the title after you opened this form, which now shows the change. Nothing was saved yet. Look it over, and save again.'
      )
    ).toBeOnTheScreen();
    await readAndClose('This event has changed');
    expect(server.sent).toEqual([]);
    expect(valueOf('Title')).toBe('Lunch for Independence Day');
    expect(valueOf('End time')).toBe('16:00');

    save();
    await isSaved();
    expect(server.sent.map(({ request, body }) => [request, body.baseRevision])).toEqual([[SCHEDULE, 5]]);
  });

  it('keeps what was typed for the same thing, and says that it replaces theirs', async () => {
    await open(NOBODY_GOING);
    type('Address line', '4 Main Road');
    server.change({ venue: { ...server.held().venue, addressLine1: '1 Church Street' } });
    save();

    expect(
      await screen.findByText(
        'Somebody changed the place after you opened this form. What you filled in for the place is still here, and replaces theirs when you save again. Nothing was saved yet.'
      )
    ).toBeOnTheScreen();
    await readAndClose('This event has changed');
    expect(valueOf('Address line')).toBe('4 Main Road');

    save();
    await isSaved();
    expect(server.held().venue.addressLine1).toBe('4 Main Road');
  });

  it('is not held up by a change that this form does not show', async () => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    server.change({ visibility: 'Members' });
    save();
    await isSaved();
  });

  it('says so when it happens in the middle of a save', async () => {
    await open(NOBODY_GOING);
    type('End time', '16:00');
    let isAnswered = () => {};
    server.next(SCHEDULE, new Promise<void>((resolve) => (isAnswered = resolve)));
    save();
    await waitFor(() => expect(requests()).toEqual([SCHEDULE]));
    server.change({ title: 'Lunch for Independence Day' });
    isAnswered();

    expect(
      await screen.findByText('The event was changed while you were saving. Save again to see what it says now.')
    ).toBeOnTheScreen();
    await readAndClose('Not saved');
  });
});

describe('an event that is read again while the form is open', () => {
  /** The connection comes back, and the app reads again what is on the screen. */
  async function readAgain() {
    const read = mock.history.get.length;
    act(() => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(mock.history.get.length).toBeGreaterThan(read));
    await act(async () => {});
  }

  it('keeps what was typed when it has changed', async () => {
    await open(NOBODY_GOING);
    type('Title', 'Big lunch');
    server.change({ summary: 'Lunch in the garden' });
    await readAgain();

    expect(valueOf('Title')).toBe('Big lunch');
  });

  it('keeps what was typed when it cannot be read', async () => {
    await open(NOBODY_GOING);
    type('Title', 'Big lunch');
    server.next(READ, NEVER_ARRIVED);
    await readAgain();

    expect(valueOf('Title')).toBe('Big lunch');
  });
});

describe('one date of a repeating event', () => {
  const DATE = { ...NOBODY_GOING, seriesId: 'series-1' } as unknown as Partial<HeldEvent>;

  it('offers only what the form for that date does not, and leads there', async () => {
    await open(DATE);

    for (const label of ['Title', 'Summary', 'Start time', 'Address line', 'Places (optional)', 'Email (optional)']) {
      expect(screen.queryByLabelText(label)).not.toBeOnTheScreen();
    }
    expect(screen.UNSAFE_queryAllByType(DatePickerInput)).toEqual([]);
    expect(screen.getByTestId('event-edit-category')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add a photo' })).toBeOnTheScreen();
    expect(
      screen.getByText('This is one date of a repeating event. Its category, price and photos are changed here.')
    ).toBeOnTheScreen();

    press('Open this date');
    expect(router.push).toHaveBeenLastCalledWith(`/community-life/occurrence/${EVENT_ID}`);
    press('Open the series');
    expect(router.push).toHaveBeenLastCalledWith('/community-life/series/series-1');
  });

  it('saves the price, and is not held up by a change to what it does not show', async () => {
    await open(DATE);
    fireEvent(screen.getByRole('switch', { name: 'People pay to come' }), 'valueChange', true);
    server.change({ title: 'Another title' });
    save();

    await isSaved();
    expect(server.sent).toEqual([{ request: CONTENT, body: { isFree: false, entryPrice: 0, baseRevision: 5 } }]);
  });
});
