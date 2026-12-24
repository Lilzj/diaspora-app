/**
 * Who can find an organisation — 22 Dec 2026.
 *
 * Every draft is private, and publishing one opened it to everybody without saying that there was a
 * choice. The edit screen had no word on it either, so an organisation could be made private only by
 * somebody who knew the server's route.
 *
 * The real screens; only the network is stubbed.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/lib/transport/apiClient';
import type { OrganizationWire } from '@/types/community-life';
import { ORG_ID, ORGANISATION, renderScreen, resetSession, signIn } from './support/community-life';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({ id: '7c1e0f9a-2b7c-4d1a-9a55-0b6d2f4e4f1c' }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

/* eslint-disable import/first */
import OrgProfileScreen from '../community-life/org/[id]';
import EditOrganizationScreen from '../community-life/org/edit/[id]';
/* eslint-enable import/first */

jest.setTimeout(60_000);

let mock: MockAdapter;

const organisation = (over: Partial<OrganizationWire> = {}) => ({
  data: {
    organizationId: ORG_ID,
    slug: 'leeds-mauritians',
    name: 'Leeds Mauritians',
    summary: 'Mauritian community in Leeds',
    organizationTypeKey: 'cultural',
    status: 'Published',
    visibility: 'Public',
    membershipPolicy: 'RequestToJoin',
    acceptsMembership: true,
    viewerMembershipRole: 'Owner',
    viewerMembershipStatus: 'Active',
    ...over,
  },
});

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  signIn();
});

afterEach(() => {
  mock.restore();
  resetSession();
});

/** The organisation as the server has it. What a test publishes or saves is in the next read. */
let held: ReturnType<typeof organisation>;

const serve = (over?: Partial<OrganizationWire>) => {
  held = organisation(over);
  mock.onGet(ORGANISATION).reply(() => [200, held]);
  mock.onAny().reply(200, { data: { items: [], totalCount: 0 } });
};

/** Keeps a change, and answers with the whole organisation as it is then. */
const keep = (change: object): [number, typeof held] => {
  held = { data: { ...held.data, ...change } };
  return [200, held];
};

const sent = (kind: 'post' | 'patch') => mock.history[kind].map(({ data }) => JSON.parse(data));
const choices = () =>
  screen.getAllByRole('radio').map((radio) => {
    const { accessibilityLabel, accessibilityState } = radio.props;
    return `${accessibilityState.checked ? '● ' : ''}${accessibilityLabel.split('.')[0]}`;
  });
const choose = (name: string) => fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${name}`) }));
const save = () => fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

describe('publishing a draft', () => {
  const publish = async (answer: string, served: object = {}) => {
    mock
      .onPost(`${ORGANISATION}/publish`)
      .reply(({ data }) => keep({ ...JSON.parse(data), ...served, status: 'Published' }));
    serve({ status: 'Draft', visibility: 'Private' });
    renderScreen(<OrgProfileScreen />);

    fireEvent.press(await screen.findByRole('button', { name: 'Publish this organisation' }));
    fireEvent.press(await screen.findByRole('button', { name: answer }));
  };

  it.each([
    ['Make it public', 'Public', 'People can find it now.'],
    ['Make it private', 'Private', 'You can invite people to it now.'],
  ])('asks who can find it: %s', async (answer, visibility, outcome) => {
    await publish(answer);

    expect(await screen.findByText(outcome)).toBeTruthy();
    expect(sent('post')).toEqual([{ visibility }]);
  });

  it('says what the server did, which is not what was asked when the server is older', async () => {
    await publish('Make it private', { visibility: 'Public' });

    expect(await screen.findByText('People can find it now.')).toBeTruthy();
  });

  it('publishes nothing on "Not yet"', async () => {
    await publish('Not yet');

    await waitFor(() => expect(screen.queryByText('Publish this organisation?')).not.toBeOnTheScreen());
    expect(sent('post')).toEqual([]);
  });
});

describe('editing one that is published', () => {
  const edit = async (over?: Partial<OrganizationWire>) => {
    mock.onPatch(ORGANISATION).reply(({ data }) => keep(JSON.parse(data)));
    serve(over);
    renderScreen(<EditOrganizationScreen />);
    await screen.findByText('Who can join');
  };

  it('makes it private, and asks no more than a private one needs', async () => {
    await edit();
    expect(choices()).toEqual([
      '● Public',
      'Private',
      'Anyone, straight away',
      '● Anyone may ask',
      'Only people you invite',
      'Nobody, for now',
    ]);

    choose('Private');
    expect(choices()).toEqual(['Public', '● Private', '● Only people you invite', 'Nobody, for now']);
    expect(screen.getByText(/Events you have made public stay public/)).toBeTruthy();

    save();
    // What it said about joining is kept, and is its answer again if it is made public.
    await waitFor(() => expect(sent('patch')).toEqual([{ visibility: 'Private' }]));
  });

  it('changes who can join', async () => {
    await edit();

    choose('Nobody, for now');
    save();

    await waitFor(() => expect(sent('patch')).toEqual([{ membershipPolicy: 'Closed' }]));
  });

  it('has nothing to save when the answer pressed is the one it has', async () => {
    await edit({ visibility: 'Private', membershipPolicy: 'Open' });

    choose('Only people you invite');

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('keeps an answer this app does not offer', async () => {
    await edit({ visibility: 'Unlisted' });
    expect(choices().slice(0, 2)).toEqual(['Public', 'Private']);

    fireEvent.changeText(screen.getByLabelText('Name'), 'Leeds Mauritian Association');
    save();

    await waitFor(() => expect(sent('patch')).toEqual([{ name: 'Leeds Mauritian Association' }]));
  });

  it('leaves who can find a draft until it is published', async () => {
    await edit({ status: 'Draft', visibility: 'Private' });

    expect(screen.queryByText('Who can find it')).toBeNull();
    expect(choices()).toHaveLength(4);
  });
});
