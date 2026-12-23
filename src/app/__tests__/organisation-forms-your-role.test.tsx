/**
 * A form for an organisation offers the ones where somebody's role lets them — 23 Dec 2026.
 *
 * A poll, a volunteer opportunity, a campaign and a series of events offered every organisation
 * somebody belongs to. The server refused the ones where their role does not include it, and they
 * found out once the whole form was filled in. The list of polls offered "Create a poll" to every
 * member. A series opened for an organisation sent its id whether or not they may act for it, while
 * no chip was chosen.
 *
 * The real screens and hooks, on the real API client. Only the network is stubbed.
 */
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { apiClient } from '@/lib/transport/apiClient';
import { useLocationStore } from '@/store/location';
import type { OrganizationMembershipRole } from '@/types/community-life';
import {
  belonging,
  MY_ORGANISATIONS,
  newClient,
  refusal,
  resetSession,
  signIn,
  Surroundings,
} from './support/community-life';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  // What the address of the form says.
  useLocalSearchParams: () => mockParams,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

/* eslint-disable import/first */
import CreateCampaignScreen from '../community-life/campaign/create';
import CreatePollScreen from '../community-life/poll/create';
import PollListScreen from '../community-life/poll/index';
import CreateSeriesScreen from '../community-life/series/create';
import CreateOpportunityScreen from '../community-life/volunteer/create';
/* eslint-enable import/first */

// The first render loads a whole screen through real hooks.
jest.setTimeout(60000);

const ROLES = ['Owner', 'Administrator', 'Organizer', 'Moderator', 'Volunteer', 'Member'] as const;
const idOf = (role: OrganizationMembershipRole) => `01a05770-33f2-7600-8000-0000000000d${ROLES.indexOf(role)}`;
/** The organisation somebody has this role in, called after it. */
const here = (role: OrganizationMembershipRole, now = role) => belonging(idOf(role), `${role} here`, now);

const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

interface Form {
  form: string;
  Screen: React.ComponentType;
  /** What a screen reader calls the row of chips. */
  chips: string;
  /** Whose role lets them, on the server. */
  roles: OrganizationMembershipRole[];
  /** What somebody reads whose role does not. */
  notTheirs: string;
  whoCan: string;
  /** Where it is sent, and the button that sends it. */
  to: string;
  save: string;
  fill: () => void;
}

/** Only an organisation can make one of these. */
const FOR_ORGANISATIONS: Form[] = [
  {
    form: 'a poll',
    Screen: CreatePollScreen,
    chips: 'Which organisation is asking',
    roles: ['Owner', 'Administrator', 'Organizer', 'Moderator'],
    notTheirs: 'Your role does not include creating polls',
    whoCan: 'An organisation’s owner, administrators, organisers and moderators can create a poll for it.',
    to: '/communities/polls',
    save: 'Open the poll',
    fill: () => {
      type('Your question, required', 'Which Saturday suits you?');
      type('Option 1', 'The 6th');
      type('Option 2', 'The 13th');
    },
  },
  {
    form: 'a volunteer opportunity',
    Screen: CreateOpportunityScreen,
    chips: 'Which organisation is posting',
    roles: ['Owner', 'Administrator', 'Organizer'],
    notTheirs: 'Your role does not include posting opportunities',
    whoCan: 'An organisation’s owner, administrators and organisers can post an opportunity for it.',
    to: '/communities/volunteer/opportunities',
    save: 'Publish',
    fill: () => {
      type('What do you need help with?, required', 'Stewards');
      type('What would they be doing?, required', 'Showing people to their seats.');
      type('Address, required', '1 High Street');
      type('Shift 1 date', '2027-03-06');
    },
  },
];

/** Somebody can make one of these for themself as well. */
const FOR_ANYBODY: Form[] = [
  {
    form: 'a campaign',
    Screen: CreateCampaignScreen,
    chips: 'Who is running the campaign',
    roles: ['Owner', 'Administrator'],
    notTheirs: 'Your role does not include running campaigns',
    whoCan: 'An organisation’s owner and administrators can run a campaign for it.',
    to: '/communities/campaigns',
    save: 'Save draft',
    fill: () => {
      type('What are you raising money for?, required', 'A new roof');
      type('One line for the card, required', 'The hall has let the rain in since May.');
      type('The full story, required', 'What the storm did, and what the roofer says it will cost.');
      type('How much, in GBP, required', '4000');
      type('Their name, required', 'Everybody who uses the hall');
      fireEvent(screen.getByRole('switch', { name: 'I accept the fundraising terms' }), 'valueChange', true);
    },
  },
  {
    form: 'a series of events',
    Screen: CreateSeriesScreen,
    chips: 'Who is hosting',
    roles: ['Owner', 'Administrator', 'Organizer'],
    notTheirs: 'Your role does not include hosting events',
    whoCan: 'An organisation’s owner, administrators and organisers can host an event for it.',
    to: '/community-life/events/series',
    save: 'Publish',
    fill: () => {
      type('What is it called?, required', 'Tuesday drop-in');
      type('What happens?, required', 'Tea, and help with forms.');
      type('First date, required', '2027-03-02');
      type('Address, required', '1 High Street');
    },
  },
];

const ALL = [...FOR_ORGANISATIONS, ...FOR_ANYBODY];
const SERIES = FOR_ANYBODY[1];

const NEEDS_ONE = 'You need an organisation';
const REGISTER = 'Register an organisation';
const RESTRICTED = /^Your account is restricted/;
const CHOOSE_AGAIN = /for the organisation that was chosen\. Choose again\.$/;
const NEEDED = 'This one is needed.';

let mock: MockAdapter;
let consoleError: jest.SpyInstance;

beforeEach(() => {
  mockParams = {};
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn({ accountState: 'DiasporaVerified', residenceCountry: 'GB' });
  // The town of an opportunity and of a series is filled in from here.
  useLocationStore.setState(({ currentLocation }) => ({
    currentLocation: { ...currentLocation, cityName: 'Leeds', countryCode: 'GB' },
  }));

  mock = new MockAdapter(apiClient);
  mock.onGet('/communities/polls').reply(200, { data: { items: [], nextCursor: null, hasMore: false } });
  // What is sent is what matters here, so nothing sent is answered.
  for (const { to } of ALL) mock.onPost(to).reply(() => new Promise(() => undefined));
});

afterEach(() => {
  onlineManager.setOnline(true);
  mock.restore();
  consoleError.mockRestore();
  resetSession();
  useLocationStore.setState(useLocationStore.getInitialState());
});

/** The organisations the server lists, in its order. */
const lists = (...organisations: ReturnType<typeof belonging>[]) =>
  mock.onGet(MY_ORGANISATIONS).reply(200, { data: organisations });

/** Opens a screen, and gives back what it has read. */
function open(Screen: React.ComponentType): QueryClient {
  const queries = newClient();
  render(
    <Surroundings queries={queries}>
      <Screen />
    </Surroundings>
  );
  return queries;
}

/** Everything a screen asked for has been answered, one way or the other, and what came is drawn. */
async function settled(queries: QueryClient) {
  await waitFor(() => expect(queries.isFetching()).toBe(0));
  // A screen is handed an answer a moment after it has come. Without this, something that ought not
  // to be there is looked for before it could be.
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

/** The list is read again, as it is when somebody comes back to the app. The answer is waited for. */
const readAgain = (queries: QueryClient) => act(() => void queries.invalidateQueries());

const chipsIn = (row: string, only: { checked?: boolean } = {}) =>
  within(screen.getByLabelText(row))
    .queryAllByRole('radio', only)
    .map((chip) => chip.props.accessibilityLabel as string);
const chosenIn = (row: string) => chipsIn(row, { checked: true });

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

const sent = ({ to }: Form) => mock.history.post.filter(({ url }) => url === to).map(({ data }) => JSON.parse(data));

/** Nothing is being sent. This is known as soon as a button is pressed, and what `sent` gives is not. */
const isNotSent = (queries: QueryClient) => expect(queries.isMutating()).toBe(0);

/** Fills the form in, saves it, and says which organisation it was sent for. */
async function sentFor(form: Form): Promise<string | undefined> {
  form.fill();
  press(form.save);
  await waitFor(() => expect(sent(form)).toHaveLength(1));
  return sent(form)[0].organizationId;
}

describe.each(ALL)('$form', (form) => {
  const { Screen, chips, roles, notTheirs, whoCan } = form;
  const themself = FOR_ANYBODY.includes(form) ? ['Me'] : [];

  it('offers the organisations where their role lets them, and no other', async () => {
    lists(...ROLES.map((role) => here(role)));
    await settled(open(Screen));

    expect(chipsIn(chips)).toEqual([...themself, ...roles.map((role) => `${role} here`)]);
  });

  it('tells somebody who belongs to one, and may not, who can', async () => {
    lists(here('Volunteer'), here('Member'));
    await settled(open(Screen));

    expect(screen.getByText(new RegExp(notTheirs))).toBeTruthy();
    expect(screen.getByText(new RegExp(whoCan))).toBeTruthy();
    // They have an organisation. Registering another one would not be the answer.
    expect(screen.queryByText(NEEDS_ONE)).toBeNull();
    expect(screen.queryByText(REGISTER)).toBeNull();
    expect(screen.queryByText('Member here')).toBeNull();
  });

  it('offers a restricted account none, and does not put it down to their role', async () => {
    signIn({ accountState: 'Restricted', residenceCountry: 'GB' });
    lists(here('Owner'));
    await settled(open(Screen));

    expect(screen.getByText(RESTRICTED)).toBeTruthy();
    expect(screen.queryByText('Owner here')).toBeNull();
    expect(screen.queryByText(/Your role does not/)).toBeNull();
  });

  it('keeps the one they chose when the list is read again and another comes first', async () => {
    lists(here('Owner'), here('Administrator'));
    const queries = open(Screen);
    fireEvent.press(await screen.findByText('Administrator here'));

    lists(belonging(idOf('Member'), 'New here', 'Owner'), here('Owner'), here('Administrator'));
    readAgain(queries);
    await screen.findByText('New here');

    expect(chosenIn(chips)).toEqual(['Administrator here']);
    expect(await sentFor(form)).toBe(idOf('Administrator'));
  });

  it('asks again when their role there is taken away meanwhile, and does not choose for them', async () => {
    lists(here('Owner'), here('Administrator'));
    const queries = open(Screen);
    fireEvent.press(await screen.findByText('Administrator here'));

    lists(here('Owner'), here('Administrator', 'Member'));
    readAgain(queries);
    await waitFor(() => expect(chipsIn(chips)).toEqual([...themself, 'Owner here']));

    expect(chosenIn(chips)).toEqual([]);
    expect(screen.getByText(CHOOSE_AGAIN)).toBeTruthy();
    form.fill();
    press(form.save);
    isNotSent(queries);

    fireEvent.press(screen.getByText('Owner here'));
    expect(screen.queryByText(CHOOSE_AGAIN)).toBeNull();
    press(form.save);
    await waitFor(() => expect(sent(form)).toHaveLength(1));
    expect(sent(form)[0].organizationId).toBe(idOf('Owner'));
  });
});

describe.each(FOR_ORGANISATIONS)('$form, which only an organisation can make', (form) => {
  const { Screen, chips, notTheirs, save } = form;

  it('is for the first one offered until they choose another, and not for the first they belong to', async () => {
    lists(here('Member'), here('Organizer'), here('Owner'));
    await settled(open(Screen));

    expect(chosenIn(chips)).toEqual(['Organizer here']);
    expect(await sentFor(form)).toBe(idOf('Organizer'));
  });

  it('stays for that one, chosen for them, when the list is read again and another comes first', async () => {
    lists(here('Organizer'));
    const queries = open(Screen);
    await screen.findByText('Organizer here');

    lists(here('Owner'), here('Organizer'));
    readAgain(queries);
    await screen.findByText('Owner here');

    expect(chosenIn(chips)).toEqual(['Organizer here']);
  });

  it('is not drawn, and has nothing to save, for somebody whose role does not include it', async () => {
    lists(here('Member'));
    await settled(open(Screen));

    expect(screen.queryByLabelText(chips)).toBeNull();
    expect(screen.queryByRole('button', { name: save })).toBeNull();
  });

  it('says nothing of their role, or of having no organisation, while the list is loading', async () => {
    mock.onGet(MY_ORGANISATIONS).reply(() => new Promise(() => undefined));
    open(Screen);

    expect(await screen.findByLabelText('Loading')).toBeTruthy();
    expect(screen.queryByText(NEEDS_ONE)).toBeNull();
    expect(screen.queryByText(notTheirs)).toBeNull();
    expect(screen.queryByRole('button', { name: save })).toBeNull();
  });

  it('says the account is restricted where the server refuses it the list', async () => {
    signIn({ accountState: 'Restricted' });
    mock.onGet(MY_ORGANISATIONS).reply(403, refusal('access.denied', 'You cannot do that.'));
    await settled(open(Screen));

    expect(screen.getByText(RESTRICTED)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Trust Centre' })).toBeTruthy();
    expect(screen.queryByText(/Check your connection/)).toBeNull();
  });
});

describe.each(FOR_ANYBODY)('$form, which somebody can make for themself', (form) => {
  const { Screen, chips } = form;
  const couldNotCheck =
    form === SERIES
      ? 'We could not check whether you can host an event for an organisation'
      : 'We could not check whether you can run a campaign for an organisation';

  it('is theirs until they choose an organisation, whether or not they may', async () => {
    lists(here('Member'));
    await settled(open(Screen));

    expect(chipsIn(chips)).toEqual(['Me']);
    expect(chosenIn(chips)).toEqual(['Me']);
    expect(await sentFor(form)).toBeUndefined();
  });

  it('is sent for the organisation they choose', async () => {
    lists(here('Owner'), here('Administrator'));
    open(Screen);
    fireEvent.press(await screen.findByText('Administrator here'));

    expect(await sentFor(form)).toBe(idOf('Administrator'));
  });

  it('says nothing of organisations to somebody in none', async () => {
    lists();
    await settled(open(Screen));

    expect(screen.queryByLabelText(chips)).toBeNull();
    expect(screen.queryByText(couldNotCheck)).toBeNull();
    expect(screen.queryByText(/Your role does not/)).toBeNull();
  });

  it('says it could not check, and offers them once it can', async () => {
    mock.onGet(MY_ORGANISATIONS).networkError();
    open(Screen);

    expect(await screen.findByText(couldNotCheck)).toBeTruthy();
    expect(chosenIn(chips)).toEqual(['Me']);
    expect(screen.queryByText(/Your role does not/)).toBeNull();

    // It says so until there is an answer, and not that there is nothing to choose.
    let answer: (reply: [number, unknown]) => void = () => undefined;
    mock.onGet(MY_ORGANISATIONS).reply(() => new Promise((resolve) => (answer = resolve)));
    press('Try again');
    await waitFor(() => expect(screen.getByRole('button', { busy: true })).toBeTruthy());
    expect(screen.getByText(couldNotCheck)).toBeTruthy();

    await act(async () => answer([200, { data: [here('Owner')] }]));
    expect(await screen.findByText('Owner here')).toBeTruthy();
    expect(screen.queryByText(couldNotCheck)).toBeNull();
    expect(chosenIn(chips)).toEqual(['Me']);
  });
});

describe('a series opened for an organisation, from its Events tab', () => {
  const { Screen, chips, save } = SERIES;
  const openedFor = (role: OrganizationMembershipRole) => (mockParams = { organizationId: idOf(role) });
  const COULD_NOT_CHECK = 'We could not check whether you can host an event for an organisation';

  it('has that organisation chosen, and is sent for it', async () => {
    openedFor('Organizer');
    lists(here('Owner'), here('Organizer'));
    await settled(open(Screen));

    expect(chosenIn(chips)).toEqual(['Organizer here']);
    expect(await sentFor(SERIES)).toBe(idOf('Organizer'));
  });

  it.each([
    { who: 'whose role there does not include it', organisations: [here('Owner'), here('Moderator')] },
    { who: 'whose role includes it nowhere', organisations: [here('Moderator')] },
    { who: 'who does not belong to it', organisations: [here('Owner')] },
    { who: 'who belongs to none', organisations: [] },
  ])('is not sent for it by somebody $who, nor for them unasked', async ({ organisations }) => {
    openedFor('Moderator');
    lists(...organisations);
    const queries = open(Screen);
    await settled(queries);

    expect(chosenIn(chips)).toEqual([]);
    expect(screen.getByText(CHOOSE_AGAIN)).toBeTruthy();
    SERIES.fill();
    press(save);
    isNotSent(queries);

    fireEvent.press(screen.getByText('Me'));
    press(save);
    await waitFor(() => expect(sent(SERIES)).toHaveLength(1));
    expect(sent(SERIES)[0]).not.toHaveProperty('organizationId');
  });

  it('is not sent before the app knows whether they may, and is not theirs instead', async () => {
    openedFor('Organizer');
    let answer: (reply: [number, unknown]) => void = () => undefined;
    mock.onGet(MY_ORGANISATIONS).reply(() => new Promise((resolve) => (answer = resolve)));
    const queries = open(Screen);

    expect(await screen.findByLabelText('Loading your organisations')).toBeTruthy();
    expect(chosenIn(chips)).toEqual([]);
    expect(screen.queryByText(CHOOSE_AGAIN)).toBeNull();
    SERIES.fill();
    press(save);
    expect(screen.getByText(NEEDED)).toBeTruthy();
    isNotSent(queries);

    await act(async () => answer([200, { data: [here('Organizer')] }]));
    await waitFor(() => expect(chosenIn(chips)).toEqual(['Organizer here']));
    press(save);
    await waitFor(() => expect(sent(SERIES)).toHaveLength(1));
    expect(sent(SERIES)[0].organizationId).toBe(idOf('Organizer'));
  });

  it('says it could not check, and is for that organisation once it can', async () => {
    openedFor('Organizer');
    mock.onGet(MY_ORGANISATIONS).networkError();
    const queries = open(Screen);

    expect(await screen.findByText(COULD_NOT_CHECK)).toBeTruthy();
    // Nobody said no, so nothing says that they may not.
    expect(screen.queryByText(CHOOSE_AGAIN)).toBeNull();
    expect(chosenIn(chips)).toEqual([]);
    SERIES.fill();
    press(save);
    expect(screen.getByText(NEEDED)).toBeTruthy();
    isNotSent(queries);

    lists(here('Organizer'));
    press('Try again');
    await waitFor(() => expect(chosenIn(chips)).toEqual(['Organizer here']));
    expect(screen.queryByText(NEEDED)).toBeNull();
    press(save);
    await waitFor(() => expect(sent(SERIES)).toHaveLength(1));
    expect(sent(SERIES)[0].organizationId).toBe(idOf('Organizer'));
  });
});

describe('the list of polls', () => {
  const CREATE = 'Create a poll';
  const COULD_NOT_CHECK = 'We could not check whether you can create a poll for an organisation';

  it('offers "Create a poll" to somebody who can create one for an organisation', async () => {
    lists(here('Moderator'), here('Member'));
    await settled(open(PollListScreen));

    expect(screen.getByLabelText(CREATE)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ask a question' })).toBeTruthy();
  });

  it.each([
    { who: 'somebody whose role includes it nowhere', organisations: [here('Volunteer'), here('Member')] },
    { who: 'somebody who belongs to none', organisations: [] },
    { who: 'a restricted account', organisations: [here('Owner')], isRestricted: true },
  ])('does not offer it to $who', async ({ organisations, isRestricted }) => {
    if (isRestricted) signIn({ accountState: 'Restricted' });
    lists(...organisations);
    await settled(open(PollListScreen));

    expect(screen.getByText('No polls open')).toBeTruthy();
    expect(screen.queryByLabelText(CREATE)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ask a question' })).toBeNull();
    expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
  });

  it('says so when it could not check, and offers it once it can', async () => {
    mock.onGet(MY_ORGANISATIONS).reply(503);
    await settled(open(PollListScreen));

    expect(screen.queryByLabelText(CREATE)).toBeNull();
    expect(screen.getByText(COULD_NOT_CHECK)).toBeTruthy();

    lists(here('Moderator'));
    press('Try again');
    expect(await screen.findByLabelText(CREATE)).toBeTruthy();
    expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
  });
});
