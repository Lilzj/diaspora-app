/**
 * Community Life's forms and guest list say why the server refused — 22 Dec 2026.
 *
 * Both forms looked for the reason on the transport's own error. What they catch is the module's,
 * which keeps it elsewhere, so it was never found: "You already run an organization with that name."
 * became "The organisation could not be created." The guest list did show its reason, because it
 * made its own request. It reads it the same way as the forms now, and must go on showing it.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
import AttendeesScreen from '../community-life/attendees';
import CreateEventScreen from '../community-life/event/create';
import CreateOrgScreen from '../community-life/org/create';
import { refusal, renderScreen, resetSession, signIn } from './support/community-life';

// Two of these fill in a form of six steps.
jest.setTimeout(90000);

const EVENTS = '/community-life/events';
const ORGANISATIONS = '/community-life/organizations';

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  // Both forms are for verified members, and file what they make under their country.
  signIn({ accountState: 'DiasporaVerified', residenceCountry: 'MU' });
});

afterEach(() => {
  mock.restore();
  resetSession();
});

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

/** Fills in what a form requires, and stops at its last step. */
async function fillIn(form: React.ReactElement, name: string) {
  mock.onAny().reply(404, {});
  renderScreen(form);

  fireEvent.press(await screen.findByRole('button', { name: 'Continue' }, { timeout: 40000 }));
  type(name, 'Independence Day lunch');
  type('One-line summary', 'Lunch for everybody from home');
  type('Description', 'Bring a dish.');
  press('Continue');
}

async function toTheLastStep() {
  // The place is on step three of one form and step four of the other.
  if (!screen.queryByLabelText('Address line')) press('Continue');
  type('Address line', '12 Royal Road');
  while (!screen.queryByRole('button', { name: 'Publish' })) press('Continue');
}

/** What was sent to a route, and nothing else the screen happened to ask for. */
const sentTo = (url: string) => mock.history.post.filter((request) => request.url === url);

describe('creating an event', () => {
  const OVER = 'That event would already be over.';

  it('says why the draft was refused', async () => {
    mock.onPost(EVENTS).reply(400, refusal('community-life.schedule.in-past', OVER));
    await fillIn(<CreateEventScreen />, 'Event title');

    press('Save draft');

    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(screen.getByText(OVER)).toBeTruthy();
    expect(sentTo(EVENTS)).toHaveLength(1);
  });

  it('says why the event was refused', async () => {
    mock.onPost(EVENTS).reply(400, refusal('community-life.schedule.in-past', OVER));
    await fillIn(<CreateEventScreen />, 'Event title');
    await toTheLastStep();

    press('Publish');

    expect(await screen.findByText('Not created')).toBeTruthy();
    expect(screen.getByText(OVER)).toBeTruthy();
  });

  it('says what to do when the community would not have it, which never showed either', async () => {
    mock
      .onPost(EVENTS)
      .reply(
        403,
        refusal(
          'community-life.event.community-forbidden',
          'You can only post an event in a community you are a member of, and only while it is active.'
        )
      );
    await fillIn(<CreateEventScreen />, 'Event title');

    press('Save draft');

    expect(await screen.findByText(/^Diaspora would not post this event in that community\./)).toBeTruthy();
  });

  it('gives its own words when the server gave none', async () => {
    // What it says when no answer came is in `event-form-keeps-its-draft.test.tsx`.
    mock.onPost(EVENTS).reply(403, {});
    await fillIn(<CreateEventScreen />, 'Event title');

    press('Save draft');

    expect(await screen.findByText('The draft could not be saved. Your details are still here.')).toBeTruthy();
  });
});

it('says why an organisation was not created', async () => {
  const TAKEN = 'You already run an organization with that name.';
  mock.onPost(ORGANISATIONS).reply(409, refusal('community-life.organization.duplicate', TAKEN));
  await fillIn(<CreateOrgScreen />, 'Organization name');
  await toTheLastStep();

  press('Publish');

  expect(await screen.findByText('Not created')).toBeTruthy();
  expect(screen.getByText(TAKEN)).toBeTruthy();
  expect(sentTo(ORGANISATIONS)).toHaveLength(1);
});

describe('checking somebody in', () => {
  const EVENT_ID = '01a05770-33f2-7600-8000-0000000000e1';
  const ALREADY = 'They are already checked in.';

  async function checkIn() {
    jest.mocked(useLocalSearchParams).mockReturnValue({ eventId: EVENT_ID });
    mock.onGet(`${EVENTS}/${EVENT_ID}/attendees`).reply(200, {
      data: {
        items: [{ rsvpId: 'rsvp-1', attendeeUserId: 'ben', displayName: 'Ben Asker', status: 'Going', partySize: 1 }],
        nextCursor: null,
        hasMore: false,
        goingCount: 1,
        acceptsCheckIn: true,
      },
    });
    renderScreen(<AttendeesScreen />);
    fireEvent.press(await screen.findByRole('button', { name: /^Check in/ }, { timeout: 40000 }));
  }

  it('says why it was refused', async () => {
    mock.onPost(`${EVENTS}/${EVENT_ID}/check-ins`).reply(409, refusal('community-life.checkin.already', ALREADY));
    await checkIn();

    expect(await screen.findByText('Not checked in')).toBeTruthy();
    expect(screen.getByText(ALREADY)).toBeTruthy();
  });

  it('says to try again when nobody answered', async () => {
    mock.onPost(`${EVENTS}/${EVENT_ID}/check-ins`).networkError();
    await checkIn();

    expect(await screen.findByText('That could not be recorded. Try again in a moment.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(ALREADY)).not.toBeOnTheScreen());
  });
});
