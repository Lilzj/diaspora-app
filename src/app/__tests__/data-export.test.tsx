/**
 * Download my data, as a file and with what is missing said (22 Dec 2026).
 *
 * The screen drew every set of data by its count. A set the server holds back, and
 * a part it could not read, both came out as "0", as if the member had nothing
 * there. It also shared the download as one long text, which Android refuses at
 * about a megabyte, and then said "Shared" whether or not it was.
 *
 * These go through the real call against a mocked transport, and the real file
 * against the file library's in-memory stand-in.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import type { PersonalDataExport } from '@/lib/api/privacy-api';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore } from '@/store/auth';
import DataExportScreen from '../settings/data-export';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

const mockShowToast = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showToast: mockShowToast }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const WHY = 'Whether another member blocked you is their private decision, and it is not shared.';

/** `PersonalDataExport`, as `GET /privacy/export` answers it. */
function download(overrides: Partial<PersonalDataExport> = {}): PersonalDataExport {
  return {
    userId: 'member-1',
    generatedAt: '2026-12-22T12:00:00.000Z',
    sections: [
      { module: 'Identity', dataSet: 'account', records: [{ fullName: 'Ọlá' }] },
      { module: 'Conversations', dataSet: 'messages you sent', records: Array.from({ length: 1200 }, (_, id) => ({ id })) },
      { module: 'Conversations', dataSet: 'members you blocked', records: [] },
      { module: 'Conversations', dataSet: 'who has blocked you', records: [], withheldReason: WHY },
    ],
    modulesWithoutExportProvider: [],
    ...overrides,
  };
}

const envelope = <T,>(data: T) => ({ data, meta: { requestId: 'r', correlationId: 'c', timestamp: 'now' } });
const share = Sharing.shareAsync as jest.Mock;

let api: MockAdapter;

beforeEach(() => {
  api = new MockAdapter(apiClient);
  mockShowToast.mockClear();
  share.mockReset().mockResolvedValue(undefined);
  (Sharing.isAvailableAsync as jest.Mock).mockReset().mockResolvedValue(true);
  // Signed in, so a request does not first try to restore a session from storage.
  useAuthStore.setState({ status: 'authenticated', isAuthenticated: true } as never);
});

afterEach(() => api.restore());

async function openWith(answer: PersonalDataExport) {
  api.onGet('/privacy/export').reply(200, envelope(answer));
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <DataExportScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
  await screen.findByRole('button', { name: 'Share your data as a file' });
}

async function pressShare() {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Share your data as a file' }));
  });
}

/** Those of the words given that are on the screen, from top to bottom. */
const inOrder = (words: string[]) =>
  screen
    .getAllByText(/./)
    .map((node) => node.props.children)
    .filter((text) => words.includes(text));

describe('what is in the file', () => {
  it('puts the button before the lists, which run to several screens', async () => {
    await openWith(download());

    const order = ['Share my data', 'In your file', 'Not in your file'];
    expect(inOrder(order)).toEqual(order);
  });

  it('lists what the member has by part, and none of what they do not have', async () => {
    await openWith(download());

    expect(screen.getByText('1,201 records in your file')).toBeTruthy();
    expect(screen.getByText('Your account')).toBeTruthy();
    expect(screen.getByLabelText('Messages you sent. 1,200')).toBeTruthy();
    expect(screen.queryByText('Members you blocked')).toBeNull();
  });

  it('says what is held back and why, without a number', async () => {
    await openWith(download());

    expect(screen.getByText('Not in your file')).toBeTruthy();
    expect(screen.getByText(WHY)).toBeTruthy();
    expect(screen.getByLabelText(`Who has blocked you. ${WHY}`)).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('says a part could not be read, and gathers it again when asked', async () => {
    await openWith(
      download({ sections: [...download().sections, { module: 'Jobs', dataSet: '(unavailable)', records: [] }] })
    );

    expect(screen.getByText(/What you have in Jobs is not in this file, because we could not read it just now/)).toBeTruthy();
    expect(screen.queryByText('(unavailable)')).toBeNull();
    // Said before the button, or an incomplete file is shared by somebody who has not been told.
    const order = ['What we could not read', 'Share my data'];
    expect(inOrder(order)).toEqual(order);

    api.resetHandlers();
    api.onGet('/privacy/export').reply(200, envelope(download()));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    });

    expect(await screen.findByText('1,201 records in your file')).toBeTruthy();
    expect(screen.queryByText('What we could not read')).toBeNull();
  });

  it('names the parts a download does not include yet in the member’s words', async () => {
    await openWith(download({ modulesWithoutExportProvider: ['Financial', 'Trust'] }));

    expect(screen.getByText('What this file does not cover yet')).toBeTruthy();
    expect(screen.getByText(/Anything you have in Wallet and payments, Trust and safety is not in this file/)).toBeTruthy();
  });
});

describe('sharing it', () => {
  it('shares a file holding the whole answer, what is held back included', async () => {
    let shared: unknown;
    share.mockImplementation(async (uri: string) => {
      shared = JSON.parse(new File(uri).textSync());
    });
    await openWith(download());

    await pressShare();

    expect(shared).toEqual(download());
    expect(mockShowToast).not.toHaveBeenCalled();
    // The phone does not say whether anything was chosen, so neither does the screen.
    expect(screen.queryByText(/^Shared/)).toBeNull();
  });

  it('says so when it could not be shared', async () => {
    share.mockRejectedValue(new Error('No space left on device'));
    await openWith(download());

    await pressShare();

    expect(mockShowToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error', title: 'Your data was not shared' })
    );
  });
});

it('waits longer than for one screen’s data, because every part of the platform is read', async () => {
  await openWith(download());

  const ordinary = apiClient.defaults.timeout ?? 0;
  expect(ordinary).toBeGreaterThan(0);
  expect(api.history.get[0].timeout).toBeGreaterThan(ordinary);
});
