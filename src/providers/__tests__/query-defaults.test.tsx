/**
 * Reads are sent while the app believes it is offline, and a screen with
 * something to show keeps it (held reads, audited 7 Dec 2026).
 *
 * On a real screen with the app's own defaults. The blocked-users screen says
 * "No blocked users" for a list it read and found empty, and "Blocklist
 * unavailable" when the read failed with nothing to show. While React Query held
 * its read, it said the first: a claim no read had made. Jest's network errors do
 * not reproduce a held read on their own; the online manager has to say offline,
 * as the app's does after one unanswered request.
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { ConversationHub } from '@/lib/transport/conversation-hub';
import { NotificationProvider } from '@/providers/notification-provider';
import type { BlockedUser } from '@/types/conversation';
import BlockedUsersScreen from '@/app/conversation/blocked';
import { queryDefaults } from '../query-defaults';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const BLOCKED: BlockedUser[] = [
  { userId: 'blocked-1', displayName: 'A member you blocked', blockedAt: '2026-12-01T10:00:00Z' },
];

let listBlocked: jest.SpyInstance;

beforeEach(() => {
  setOnline(true);
  listBlocked = jest.spyOn(ConversationHub, 'listBlocked');
});

afterEach(() => {
  listBlocked.mockRestore();
  setOnline(true);
});

/** What the app does: the store and React Query's online manager move together. */
function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

/**
 * The app's defaults, with two changes for the test: no retries, because a
 * retry waits seconds and retrying is not what is under test; and nothing
 * collected, so a cached list stays until the screen mounts.
 */
function clientWith(networkMode?: 'online') {
  return new QueryClient({
    defaultOptions: {
      ...queryDefaults,
      queries: { ...queryDefaults.queries, retry: false, gcTime: Infinity, ...(networkMode ? { networkMode } : {}) },
    },
  });
}

function renderScreen(client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <BlockedUsersScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

describe('a read made while the app believes it is offline', () => {
  it('is sent, and when it fails the screen says the list could not be loaded', async () => {
    setOnline(false);
    listBlocked.mockRejectedValue(new Error('Network Error'));

    renderScreen(clientWith());

    expect(await screen.findByText('Blocklist unavailable')).toBeTruthy();
    expect(screen.queryByText('No blocked users')).toBeNull();
    expect(listBlocked).toHaveBeenCalledTimes(1);
  });

  it("was held under React Query's default, and the screen claimed an empty list", async () => {
    // The defect, kept as the control: the same screen, the same failure, the
    // network mode master had. Nothing is sent, and nothing says why.
    setOnline(false);
    listBlocked.mockRejectedValue(new Error('Network Error'));

    renderScreen(clientWith('online'));

    expect(await screen.findByText('No blocked users')).toBeTruthy();
    expect(listBlocked).not.toHaveBeenCalled();
  });
});

describe('a screen with something to show', () => {
  function cachedClient() {
    const client = clientWith();
    // Five minutes old: past `staleTime`, so a mount would normally read again.
    client.setQueryData(['conversations', 'blocked'], BLOCKED, { updatedAt: Date.now() - 5 * 60_000 });
    return client;
  }

  it('keeps it offline, and reads again when the connection returns', async () => {
    setOnline(false);
    listBlocked.mockResolvedValue(BLOCKED);

    renderScreen(cachedClient());

    expect(screen.getByText('A member you blocked')).toBeTruthy();
    expect(screen.queryByText('Blocklist unavailable')).toBeNull();
    expect(listBlocked).not.toHaveBeenCalled();

    act(() => setOnline(true));
    await waitFor(() => expect(listBlocked).toHaveBeenCalledTimes(1));
    expect(screen.getByText('A member you blocked')).toBeTruthy();
  });

  it('reads again on opening when the app is online, as before', async () => {
    listBlocked.mockResolvedValue(BLOCKED);

    renderScreen(cachedClient());

    await waitFor(() => expect(listBlocked).toHaveBeenCalledTimes(1));
  });
});

describe("the app's query client", () => {
  const SRC = path.join(__dirname, '..', '..');

  function sourcesConstructingAClient(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourcesConstructingAClient(full);
      return /\.tsx?$/.test(entry.name) && /new QueryClient\(/.test(fs.readFileSync(full, 'utf8')) ? [full] : [];
    });
  }

  it('is built from these defaults, and is the only one', () => {
    // A second client, or this one built from other options, would bring the
    // held reads back for every screen beneath it.
    const builders = sourcesConstructingAClient(SRC).map((file) => path.relative(SRC, file).replace(/\\/g, '/'));
    expect(builders).toEqual(['providers/app-provider.tsx']);

    const provider = fs.readFileSync(path.join(SRC, 'providers', 'app-provider.tsx'), 'utf8');
    expect(provider).toMatch(/new QueryClient\(\{\s*defaultOptions:\s*queryDefaults\s*\}\)/);
  });
});
