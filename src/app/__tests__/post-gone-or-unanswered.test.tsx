/**
 * A post that is not there, and a post nobody could ask about — 11 Dec 2026.
 *
 * A link to a post that does not exist drew "We could not load this post" with
 * "Try again": the server's 404 fell into the failure branch, and the retry
 * could never help. The editor had the opposite fault. "This update is not
 * available" covered a dropped connection too, telling an author their update
 * was gone when the phone had only failed to ask.
 *
 * Both screens now tell an answer from a silence, in both directions: a read
 * that nothing answered never shows the "gone" words, and an answer is never
 * offered a retry. The real hooks run against the real API client, so the
 * status code is what decides.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import UpdateDetailScreen from '../update/[id]';
import EditUpdateScreen from '../update/edit/[id]';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const POST_ID = '00000000-0000-0000-0000-000000000000';
const POST_URL = `/community/posts/${POST_ID}`;

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: POST_ID });
  setOnline(true);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderScreen(Screen: React.ComponentType) {
  // `retryDelay: 0`: the hooks retry a failure that nothing answered once, on
  // purpose, and the test should not wait a second for it.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <Screen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

/** The server's answer for a post that does not exist, or that this reader may not see. */
function answerNotFound() {
  mock.onGet(POST_URL).reply(404, { title: 'Not found', status: 404, detail: 'That post does not exist.' });
}

describe('the post screen', () => {
  it('says a post the server does not have is gone, and offers a way back, not a retry', async () => {
    answerNotFound();
    renderScreen(UpdateDetailScreen);

    expect(await screen.findByText('This post is gone')).toBeTruthy();
    expect(screen.getByText('Go back')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.queryByText('We could not load this post')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['no response at all', () => mock.onGet(POST_URL).networkError()],
    ['a server failure', () => mock.onGet(POST_URL).reply(500, {})],
  ])('says it could not load the post after %s, and offers to try again', async (_case, answer) => {
    answer();
    renderScreen(UpdateDetailScreen);

    expect(await screen.findByText('We could not load this post')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
    expect(screen.queryByText('This post is gone')).toBeNull();
  });

  it('while the read is held, says the app is offline, claims nothing, and opens by itself', async () => {
    answerNotFound();
    setOnline(false);
    renderScreen(UpdateDetailScreen);

    expect(screen.getByText('You are offline')).toBeTruthy();
    expect(screen.queryByText('This post is gone')).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(mock.history.get.filter((request) => request.url === POST_URL)).toHaveLength(0);

    await act(async () => {
      setOnline(true);
    });

    expect(await screen.findByText('This post is gone')).toBeTruthy();
  });

  it('asks a signed-out reader to sign in, without a retry', async () => {
    mock.onGet(POST_URL).reply(401, {});
    renderScreen(UpdateDetailScreen);

    expect(await screen.findByText('Sign in to read this')).toBeTruthy();
    expect(screen.getByText('Sign in')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.queryByText('This post is gone')).toBeNull();
  });
});

describe('the post editor', () => {
  it('says an update the server does not have is not available, without a retry', async () => {
    answerNotFound();
    renderScreen(EditUpdateScreen);

    expect(await screen.findByText('This update is not available')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.queryByText('We could not load this update')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('while the read is held, says the app is offline, and claims nothing', async () => {
    answerNotFound();
    setOnline(false);
    renderScreen(EditUpdateScreen);

    expect(screen.getByText('You are offline')).toBeTruthy();
    expect(screen.queryByText('This update is not available')).toBeNull();
    expect(mock.history.get.filter((request) => request.url === POST_URL)).toHaveLength(0);

    await act(async () => {
      setOnline(true);
    });

    expect(await screen.findByText('This update is not available')).toBeTruthy();
  });

  it('says it could not load the update when nothing answered, and Try again asks again', async () => {
    mock.onGet(POST_URL).networkError();
    renderScreen(EditUpdateScreen);

    expect(await screen.findByText('We could not load this update')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText('This update is not available')).toBeNull();

    const asked = mock.history.get.filter((request) => request.url === POST_URL).length;
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() =>
      expect(mock.history.get.filter((request) => request.url === POST_URL).length).toBeGreaterThan(asked)
    );
  });
});
