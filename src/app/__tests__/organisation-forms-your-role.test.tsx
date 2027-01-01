/**
 * A form for an organisation offers the ones where somebody's role lets them — 23 Dec 2026.
 *
 * A poll, a volunteer opportunity, a campaign and a series of events offered every organisation
 * somebody belongs to. The server refused the ones where their role does not include it, and they
 * found out once the whole form was filled in. The list of polls offered "Create a poll" to every
 * member. A series opened for an organisation sent its id whether or not they may act for it, while
 * no chip was chosen.
 *
 * Two more refusals came once the form was filled in, until 24 Dec 2026: of an account that is not
 * verified, and of an organisation that cannot have an event yet. And somebody who had just
 * registered an organisation was still told that they need one.
 *
 * One that is suspended or archived takes nothing new of any kind since 1 Jan 2027: an announcement
 * neither.
 *
 * The real screens and hooks, on the real API client. Only the network is stubbed.
 */
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore } from '@/store/auth';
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
import AnnouncementsScreen from '../community-life/announcements';
import CreateCampaignScreen from '../community-life/campaign/create';
import OrgProfileScreen from '../community-life/org/[id]';
import CreateOrgScreen from '../community-life/org/create';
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
  /** What somebody does with it, as a sentence says it. */
  can: string;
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
    can: 'create a poll',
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
    can: 'post an opportunity',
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
    can: 'run a campaign',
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
    can: 'host an event',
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
const [CAMPAIGN, SERIES] = FOR_ANYBODY;

const NEEDS_ONE = 'You need an organisation';
const REGISTER = 'Register an organisation';
const RESTRICTED = /^Your account is restricted/;
const CHOOSE_AGAIN = /for the organisation that was chosen\. Choose again\.$/;
const NEEDED = 'This one is needed.';
const VERIFY = 'Start verification';
const OPEN_ITS_PAGE = 'Open its page';

let mock: MockAdapter;
let consoleError: jest.SpyInstance;

beforeEach(() => {
  mockParams = {};
  jest.mocked(router.push).mockClear();
  jest.mocked(router.replace).mockClear();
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
  const { Screen, can, chips, roles, notTheirs, whoCan, save } = form;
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

    expect(screen.getByText('Not available for now')).toBeTruthy();
    expect(screen.getByText(RESTRICTED)).toBeTruthy();
    expect(screen.queryByText('Owner here')).toBeNull();
    expect(screen.queryByText(/Your role does not/)).toBeNull();
  });

  it.each([
    { account: 'LimitedAccess', title: 'Verify your account first' },
    { account: 'PhoneVerified', title: 'Finish setting up your account' },
  ] as const)('asks for a verified account before the form: $account', async ({ account, title }) => {
    signIn({ accountState: account, residenceCountry: 'GB' });
    lists(here('Owner'));
    await settled(open(Screen));

    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(`You need a verified account to ${can}.`)).toBeTruthy();
    expect(screen.queryByLabelText(chips)).toBeNull();
    expect(screen.queryByRole('button', { name: save })).toBeNull();

    press(VERIFY);
    expect(router.push).toHaveBeenCalledWith('/verification/diaspora');
  });

  it('tells somebody whose verification is being reviewed so, and not to begin it again', async () => {
    signIn({ accountState: 'VerificationUnderReview', residenceCountry: 'GB' });
    lists(here('Owner'));
    await settled(open(Screen));

    expect(screen.getByText('Verification in progress')).toBeTruthy();
    expect(
      screen.getByText(`You need a verified account to ${can}, and your verification is still being reviewed.`)
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: VERIFY })).toBeNull();
    expect(screen.queryByRole('button', { name: save })).toBeNull();
  });

  // The app started with no connection, on a phone that kept no copy of the profile: somebody is
  // signed in, and nothing says whether their account is verified until their session is renewed.
  it('does not take an account that was not read for one that is not verified', async () => {
    useAuthStore.setState({ user: null });
    lists(here('Owner'));
    await settled(open(Screen));

    expect(chipsIn(chips)).toEqual([...themself, 'Owner here']);
    expect(screen.queryByText(/verified account/)).toBeNull();
  });

  it('says that it could not check when neither the account nor their organisations were read', async () => {
    useAuthStore.setState({ user: null });
    mock.onGet(MY_ORGANISATIONS).reply(503, {});
    await settled(open(Screen));

    expect(screen.getByText(new RegExp(`^We could not check whether you can ${can}`))).toBeTruthy();
    expect(screen.queryByText(/verified account/)).toBeNull();
  });

  it('asks a visitor to sign in', async () => {
    resetSession();
    open(Screen);

    expect(await screen.findByText('You are not signed in')).toBeTruthy();
    press('Sign in');
    expect(router.replace).toHaveBeenCalledWith('/(auth)/login');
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

  it.each([
    { account: 'Restricted', wayOn: 'Trust centre' },
    { account: 'PhoneVerified', wayOn: VERIFY },
  ] as const)('goes by the account where the server refuses it the list: $account', async ({ account, wayOn }) => {
    signIn({ accountState: account });
    mock.onGet(MY_ORGANISATIONS).reply(403, refusal('access.denied', 'You cannot do that.'));
    await settled(open(Screen));

    expect(screen.getByRole('button', { name: wayOn })).toBeTruthy();
    expect(screen.queryByText(/Check your connection/)).toBeNull();
  });

  it('asks somebody in none for a verified account first, which registering one takes as well', async () => {
    signIn({ accountState: 'LimitedAccess' });
    lists();
    await settled(open(Screen));

    expect(screen.getByRole('button', { name: VERIFY })).toBeTruthy();
    expect(screen.queryByText(NEEDS_ONE)).toBeNull();
  });
});

describe.each(FOR_ANYBODY)('$form, which somebody can make for themself', (form) => {
  const { Screen, chips, can } = form;
  const couldNotCheck = `We could not check whether you can ${can} for an organisation`;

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

describe('a series for an organisation that cannot have events yet', () => {
  const { Screen, chips, save } = SERIES;
  /** The organisation somebody has this role in, and what the server says stops an event for it. */
  const stopped = (role: OrganizationMembershipRole, by: string) =>
    belonging(idOf(role), `${role} here`, role, by);

  it.each([
    {
      role: 'Owner',
      by: 'Draft',
      title: 'Owner here is still a draft',
      message: 'Publish it before you host an event for it.',
    },
    {
      role: 'Organizer',
      by: 'Draft',
      title: 'Organizer here is still a draft',
      message: 'Its owner or an administrator has to publish it before you can host an event for it.',
    },
    {
      role: 'Owner',
      by: 'Submitted',
      title: 'Owner here is waiting for review',
      message: 'You can host an event for it once it is published.',
    },
    {
      role: 'Organizer',
      by: 'Suspended',
      title: 'Organizer here is suspended',
      message: 'You cannot host an event for it for now.',
    },
    {
      role: 'Administrator',
      by: 'Archived',
      title: 'Administrator here is archived',
      message: 'You cannot host an event for it.',
    },
    // A reason that a later server gives, and this app has no words for.
    {
      role: 'Owner',
      by: 'Dissolved',
      title: 'Owner here cannot have events now',
      message: 'You cannot host an event for it for now.',
    },
  ] as const)('does not offer it, and says why: $by, to its $role', async ({ role, by, title, message }) => {
    lists(stopped(role, by));
    await settled(open(Screen));

    expect(chipsIn(chips)).toEqual(['Me']);
    expect(chosenIn(chips)).toEqual(['Me']);
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByText(/Your role does not/)).toBeNull();
  });

  it('leads whoever can publish a draft to its page, and nobody else', async () => {
    lists(stopped('Administrator', 'Draft'), stopped('Organizer', 'Draft'), stopped('Owner', 'Suspended'));
    await settled(open(Screen));

    expect(screen.getAllByRole('button', { name: OPEN_ITS_PAGE })).toHaveLength(1);
    press(OPEN_ITS_PAGE);
    expect(router.push).toHaveBeenCalledWith(`/community-life/org/${idOf('Administrator')}`);
  });

  it('offers the ones that can beside it', async () => {
    lists(stopped('Owner', 'Draft'), here('Administrator'));
    await settled(open(Screen));

    expect(chipsIn(chips)).toEqual(['Me', 'Administrator here']);
    expect(screen.getByText('Owner here is still a draft')).toBeTruthy();
  });

  it('is not sent for the draft it was opened for, nor for them unasked', async () => {
    mockParams = { organizationId: idOf('Owner') };
    lists(stopped('Owner', 'Draft'), here('Organizer'));
    const queries = open(Screen);
    await settled(queries);

    expect(chosenIn(chips)).toEqual([]);
    expect(screen.getByText(CHOOSE_AGAIN)).toBeTruthy();
    expect(screen.getByText('Owner here is still a draft')).toBeTruthy();
    SERIES.fill();
    press(save);
    isNotSent(queries);
  });

  it('is for that organisation as soon as it is published', async () => {
    const id = idOf('Owner');
    const page = `/community-life/organizations/${id}`;
    const organisation = {
      organizationId: id,
      slug: 'owner-here',
      name: 'Owner here',
      summary: 'Everybody from home',
      organizationTypeKey: 'cultural',
      membershipPolicy: 'Open',
      viewerMembershipRole: 'Owner',
      viewerMembershipStatus: 'Active',
    };
    mockParams = { id, organizationId: id };
    lists(stopped('Owner', 'Draft'));
    mock.onGet(page).reply(200, { data: { ...organisation, status: 'Draft', visibility: 'Private' } });
    mock.onPost(`${page}/publish`).reply(() => {
      lists(here('Owner'));
      return [200, { data: { ...organisation, status: 'Published', visibility: 'Public' } }];
    });
    mock.onAny().reply(404, {});
    // The form stays open under the page that publishes it.
    open(() => (
      <>
        <Screen />
        <OrgProfileScreen />
      </>
    ));
    expect(await screen.findByText('Owner here is still a draft')).toBeTruthy();

    fireEvent.press(await screen.findByRole('button', { name: 'Publish this organisation' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Make it public' }));

    await waitFor(() => expect(chosenIn(chips)).toEqual(['Owner here']));
    expect(screen.queryByText('Owner here is still a draft')).toBeNull();
  });

  it('offers it as before where the server does not say', async () => {
    const { eventsBlockedBy, ...older } = stopped('Owner', 'Draft');
    mock.onGet(MY_ORGANISATIONS).reply(200, { data: [older] });
    await settled(open(Screen));

    expect(eventsBlockedBy).toBe('Draft');
    expect(chipsIn(chips)).toEqual(['Me', 'Owner here']);
  });

  it.each([...FOR_ORGANISATIONS, CAMPAIGN])('stops nothing else: $form is still offered for a draft', async (form) => {
    lists(stopped('Owner', 'Draft'));
    await settled(open(form.Screen));

    expect(chipsIn(form.chips)).toContain('Owner here');
    expect(screen.queryByText('Owner here is still a draft')).toBeNull();
  });
});

describe('an organisation that is suspended or archived', () => {
  const away = (by: string, role: OrganizationMembershipRole = 'Owner') =>
    belonging(idOf(role), `${role} here`, role, by);

  const EACH = ALL.flatMap((form) => [
    { ...form, by: 'Suspended', title: 'Owner here is suspended', message: `You cannot ${form.can} for it for now.` },
    { ...form, by: 'Archived', title: 'Owner here is archived', message: `You cannot ${form.can} for it.` },
  ]);

  it.each(EACH)('is not offered for $form, and why is said: $by', async ({ Screen, chips, by, title, message }) => {
    lists(away(by), here('Administrator'));
    await settled(open(Screen));

    expect(chipsIn(chips)).not.toContain('Owner here');
    expect(chipsIn(chips)).toContain('Administrator here');
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole('button', { name: OPEN_ITS_PAGE })).toBeNull();
  });

  it.each(FOR_ORGANISATIONS)('leaves no form to fill in for $form, when they have no other', async (form) => {
    lists(away('Archived'));
    await settled(open(form.Screen));

    expect(screen.getByText('Owner here is archived')).toBeTruthy();
    expect(screen.queryByRole('button', { name: form.save })).toBeNull();
    // They have one. Registering another would not be the answer.
    expect(screen.queryByText(NEEDS_ONE)).toBeNull();
    expect(screen.queryByText(/Your role does not/)).toBeNull();
  });

  it('is said on the list of polls, where the button would be', async () => {
    lists(away('Suspended', 'Moderator'));
    await settled(open(PollListScreen));

    expect(screen.queryByRole('button', { name: 'Ask a question' })).toBeNull();
    expect(screen.getByText('Moderator here is suspended')).toBeTruthy();
    expect(screen.getByText('You cannot create a poll for it for now.')).toBeTruthy();
  });

  // It went away after the list was read, so the form was filled in. The server says why.
  it.each([
    {
      form: FOR_ORGANISATIONS[0],
      code: 'communities.organization.archived',
      why: 'This organization is archived. Restore it before you add anything new to it.',
    },
    {
      form: CAMPAIGN,
      code: 'financial.campaign.organization_closed',
      why: 'That organisation is suspended or archived, so no fundraiser can start for it.',
    },
  ])('is refused in the server’s words for $form.form, when it went away meanwhile', async ({ form, code, why }) => {
    lists(here('Owner'));
    mock.onPost(form.to).reply(409, refusal(code, why));
    await settled(open(form.Screen));
    form.fill();
    press(form.save);

    expect(await screen.findByText(why)).toBeTruthy();
    expect(screen.queryByText(/already been handled/)).toBeNull();
  });

  describe('and its announcements', () => {
    const WRITE = 'Write an announcement';
    const id = idOf('Owner');

    beforeEach(() => {
      mockParams = { scope: 'Organization', scopeId: id };
      mock.onGet('/communities/announcements').reply(200, { data: { items: [], nextCursor: null, hasMore: false } });
      mock
        .onGet(`/communities/organizations/${id}/capabilities`)
        .reply(200, { data: belonging(id, 'Owner here', 'Owner').capabilities });
    });

    it.each(['Suspended', 'Archived'])('takes no new one, and says why: %s', async (by) => {
      lists(away(by));
      await settled(open(AnnouncementsScreen));

      expect(screen.queryByRole('button', { name: WRITE })).toBeNull();
      expect(screen.getByText(`Owner here is ${by.toLowerCase()}`)).toBeTruthy();
      expect(screen.getByText(/^You cannot publish an announcement for it/)).toBeTruthy();
    });

    it.each(['Draft', null])('takes one as before otherwise: %s', async (by) => {
      lists(belonging(id, 'Owner here', 'Owner', by));
      await settled(open(AnnouncementsScreen));

      expect(screen.getByRole('button', { name: WRITE })).toBeTruthy();
      expect(screen.queryByText(/^You cannot publish an announcement/)).toBeNull();
    });

    it('says nothing of it to somebody who could not publish one anyway', async () => {
      // The server does not tell them what became of it. If it did, the app would not pass it on.
      lists({ ...away('Archived'), capabilities: belonging(id, 'Owner here', 'Member').capabilities });
      await settled(open(AnnouncementsScreen));

      expect(screen.queryByText('Owner here is archived')).toBeNull();
    });
  });
});

describe('an organisation registered while the form is open under it', () => {
  const [{ Screen, chips }] = FOR_ORGANISATIONS;

  /** From the second of the six steps of registering one. */
  const toTheLastStep = () => {
    press('Continue');
    type('Address line', '12 Royal Road');
    for (let step = 3; step < 6; step += 1) press('Continue');
  };

  it.each(['Save draft', 'Publish'])('is offered at once: "%s"', async (button) => {
    lists();
    mock.onPost('/community-life/organizations').reply(() => {
      lists(here('Owner'));
      return [201, { data: { organizationId: idOf('Owner'), name: 'Owner here', status: 'Draft' } }];
    });
    mock.onAny().reply(404, {});
    open(() => (
      <>
        <Screen />
        <CreateOrgScreen />
      </>
    ));
    expect(await screen.findByText(NEEDS_ONE)).toBeTruthy();

    press('Continue');
    type('Organization name', 'Owner here');
    type('One-line summary', 'Everybody from home');
    type('Description', 'We meet on Sundays.');
    if (button === 'Publish') toTheLastStep();
    press(button);

    await waitFor(() => expect(chosenIn(chips)).toEqual(['Owner here']));
    expect(screen.queryByText(NEEDS_ONE)).toBeNull();
  });
});

describe('the list of polls', () => {
  const CREATE = 'Create a poll';
  const COULD_NOT_CHECK = 'We could not check whether you can create a poll for an organisation';
  const NEEDS_VERIFIED = /^You need a verified account to create a poll/;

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

  it('tells an organiser whose account is not verified what it takes, and does not offer it', async () => {
    signIn({ accountState: 'LimitedAccess' });
    lists(here('Moderator'), here('Member'));
    await settled(open(PollListScreen));

    expect(screen.queryByLabelText(CREATE)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ask a question' })).toBeNull();
    expect(screen.getByText(NEEDS_VERIFIED)).toBeTruthy();

    press(VERIFY);
    expect(router.push).toHaveBeenCalledWith('/verification/diaspora');
  });

  it('tells an organiser whose verification is being reviewed so', async () => {
    signIn({ accountState: 'DiasporaVerificationPending' });
    lists(here('Owner'));
    await settled(open(PollListScreen));

    expect(screen.queryByLabelText(CREATE)).toBeNull();
    expect(screen.getByText(/your verification is still being reviewed\.$/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: VERIFY })).toBeNull();
  });

  it.each([
    { who: 'whose role includes it nowhere', organisations: [here('Volunteer'), here('Member')] },
    { who: 'who belongs to none', organisations: [] },
  ])('says nothing of a verified account to somebody $who', async ({ organisations }) => {
    signIn({ accountState: 'LimitedAccess' });
    lists(...organisations);
    await settled(open(PollListScreen));

    expect(screen.getByText('No polls open')).toBeTruthy();
    expect(screen.queryByText(NEEDS_VERIFIED)).toBeNull();
    expect(screen.queryByLabelText(CREATE)).toBeNull();
  });

  it.each(['Restricted', 'PhoneVerified'] as const)(
    'does not put it down to the connection where the server refuses the account the list: %s',
    async (account) => {
      signIn({ accountState: account });
      mock.onGet(MY_ORGANISATIONS).reply(403, refusal('access.denied', 'You cannot do that.'));
      await settled(open(PollListScreen));

      expect(screen.getByText('No polls open')).toBeTruthy();
      expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
    }
  );

  it('says that it could not check to an account that is not verified too', async () => {
    signIn({ accountState: 'LimitedAccess' });
    mock.onGet(MY_ORGANISATIONS).networkError();
    await settled(open(PollListScreen));

    expect(screen.getByText(COULD_NOT_CHECK)).toBeTruthy();
    expect(screen.queryByText(NEEDS_VERIFIED)).toBeNull();

    lists(here('Moderator'));
    press('Try again');
    expect(await screen.findByText(NEEDS_VERIFIED)).toBeTruthy();
    expect(screen.queryByLabelText(CREATE)).toBeNull();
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
