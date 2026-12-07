/**
 * The grant editor never offers to post the grant it was opened to edit — 7 Dec 2026.
 *
 * With `?id=` the editor looks the grant up in the administrators' list. While
 * that read was held, because the app believed it was offline, the list was
 * empty and not loading. So the editor called itself "New grant", and Post grant
 * sent `POST /grants/admin` with `publish: true` when the connection came back:
 * a second grant went live. A failed read, a refused read and a list without the
 * grant ended the same way. The held-read audit of every screen found it
 * (`docs/audits/held-reads-audit.md`, a local file).
 */
import React from 'react';
import { TextInput } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useFocusEffect: jest.fn(),
  useLocalSearchParams: jest.fn(() => ({})),
  useSegments: jest.fn(() => []),
}));

// eslint-disable-next-line import/first
import GrantEditScreen from '../moderation/grants/edit';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const GRANT_ID = '01a05770-33f2-7600-8000-0000000000aa';
const GRANT = {
  grantId: GRANT_ID,
  key: 'community-fund',
  title: 'Community fund',
  summary: 'Money for community projects',
  description: 'For groups that run projects for their members.',
  category: 'community',
  state: 'Open',
  isPublished: true,
  fundingAmount: { minorUnits: 50000, currency: 'GBP', exponent: 2 },
  fundingMinimum: null,
  opensAt: null,
  deadlineAt: null,
  minimumStatus: 'Contributor',
  requiresVerifiedCreator: false,
  applicantCount: 3,
  countryCodes: [],
  fields: [],
};

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onPut(`/grants/admin/${GRANT_ID}`).reply(200, { data: GRANT });
  mock.onPost('/grants/admin').reply(201, { data: { ...GRANT, grantId: 'a-second-grant' } });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: GRANT_ID });
  setOnline(true);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

/** What the app does: the store and React Query's online manager move together. */
function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderEditor() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <GrantEditScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

/** Neither way of posting a grant is on screen. */
function expectNoWayToPost() {
  expect(screen.queryByText('New grant')).toBeNull();
  expect(screen.queryByText('Post grant')).toBeNull();
  expect(screen.queryByText('Save without publishing')).toBeNull();
}

it('opens the grant it was given, and Save changes sends PUT /grants/admin/{id}', async () => {
  mock.onGet('/grants/admin').reply(200, { data: [GRANT] });
  renderEditor();

  // "Edit grant" is also the title while loading, so wait for the grant itself.
  await screen.findByDisplayValue('Community fund');
  expect(screen.getByText('Edit grant')).toBeTruthy();

  fireEvent.press(screen.getByText('Save changes'));

  await waitFor(() => expect(mock.history.put).toHaveLength(1));
  expect(mock.history.post).toHaveLength(0);
});

describe('with an id, it never offers to post a grant', () => {
  it('while the list read is held: it says so, and opens the grant once back online', async () => {
    mock.onGet('/grants/admin').reply(200, { data: [GRANT] });
    setOnline(false);
    renderEditor();

    expectNoWayToPost();
    expect(screen.getByText('You are offline')).toBeTruthy();
    expect(mock.history.get).toHaveLength(0);

    await act(async () => {
      setOnline(true);
    });

    await screen.findByDisplayValue('Community fund');
    expect(screen.getByText('Save changes')).toBeTruthy();
    expect(mock.history.post).toHaveLength(0);
  });

  it('when the list read fails: it says the grant could not be loaded, and offers to try again', async () => {
    mock.onGet('/grants/admin').networkError();
    renderEditor();

    expect(await screen.findByText('This grant could not be loaded')).toBeTruthy();
    expect(screen.getByLabelText('Try again')).toBeTruthy();
    expectNoWayToPost();
  });

  it('when the list read is refused: it says managing grants is for administrators', async () => {
    mock.onGet('/grants/admin').reply(403, {});
    renderEditor();

    expect(await screen.findByText('You can’t manage grants')).toBeTruthy();
    expectNoWayToPost();
  });

  it('when the list was read without the grant: it says the grant could not be found', async () => {
    mock.onGet('/grants/admin').reply(200, { data: [] });
    renderEditor();

    expect(await screen.findByText('This grant could not be found')).toBeTruthy();
    expectNoWayToPost();
  });
});

it('without an id, it still offers a new grant, and Post grant sends POST /grants/admin', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  mock.onGet('/grants/admin').reply(200, { data: [GRANT] });
  renderEditor();

  expect(screen.getByText('New grant')).toBeTruthy();

  const inputs = screen.UNSAFE_getAllByType(TextInput);
  fireEvent.changeText(inputs[0], 'Second fund');
  fireEvent.changeText(inputs[1], 'Money for a second round');
  fireEvent.changeText(inputs[2], 'For groups that missed the first round.');
  fireEvent.changeText(inputs[3], 'community');
  fireEvent.changeText(inputs[4], 'GBP');
  fireEvent.changeText(inputs[5], '250');
  fireEvent.press(screen.getByText('Post grant'));

  await waitFor(() => expect(mock.history.post).toHaveLength(1));
  expect(JSON.parse(mock.history.post[0].data)).toMatchObject({ title: 'Second fund', publish: true });
  expect(mock.history.put).toHaveLength(0);
});
