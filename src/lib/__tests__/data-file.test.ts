/**
 * The download is a file (22 Dec 2026).
 *
 * It was shared as one long text, which Android refuses at about a megabyte: it
 * would have failed for the members with the most to take. The file library's own
 * stand-in keeps files in memory, so these write, read back and delete for real.
 */
import MockAdapter from 'axios-mock-adapter';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { authTransport } from '@/lib/api/auth-api';
import { saveSession } from '@/lib/platform/auth-storage';
import { deleteDataFile, shareDataFile } from '@/lib/platform/data-file';
import { apiClient } from '@/lib/transport/apiClient';
import { __setSessionForTests, useAuthStore } from '@/store/auth';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

const available = Sharing.isAvailableAsync as jest.Mock;
const share = Sharing.shareAsync as jest.Mock;

/** Midday, so the day is the same on every computer that runs this. */
const MADE_AT = '2026-12-22T12:00:00.000Z';

const kept = () => {
  const folder = new Directory(Paths.cache, 'my-data');
  return folder.exists ? folder.list().map((item) => item.name) : [];
};

beforeEach(() => {
  deleteDataFile();
  available.mockReset().mockResolvedValue(true);
  share.mockReset().mockResolvedValue(undefined);
});

it('shares a file holding every character, however long', async () => {
  const contents = JSON.stringify({ words: 'Ọ̀rẹ́ mi, où es-tu ? 🌍 '.repeat(100_000) });
  let written = '';
  share.mockImplementation(async (uri: string) => {
    // Read at the moment it is shared: a file still being written would be short here.
    written = new File(uri).textSync();
  });

  await expect(shareDataFile(contents, MADE_AT)).resolves.toEqual({ ok: true });

  expect(contents.length).toBeGreaterThan(2_000_000);
  expect(written === contents).toBe(true);
  expect(share).toHaveBeenCalledWith(
    expect.stringMatching(/\/my-data\/diaspora-my-data-2026-12-22\.json$/),
    expect.objectContaining({ mimeType: 'application/json' })
  );
});

it('keeps one file at most: a new download replaces the last', async () => {
  await shareDataFile('{"first":true}', '2026-12-20T12:00:00.000Z');
  await shareDataFile('{"second":true}', MADE_AT);
  await shareDataFile('{"third":true}', MADE_AT);

  expect(kept()).toEqual(['diaspora-my-data-2026-12-22.json']);
  expect(new File(Paths.cache, 'my-data', 'diaspora-my-data-2026-12-22.json').textSync()).toBe('{"third":true}');
});

it('writes nothing where there is nothing to share with', async () => {
  available.mockResolvedValue(false);

  await expect(shareDataFile('{}', MADE_AT)).resolves.toEqual({ ok: false, reason: 'unavailable' });

  expect(kept()).toEqual([]);
  expect(share).not.toHaveBeenCalled();
});

it('says so when the phone will not share it', async () => {
  share.mockRejectedValue(new Error('Another share request is being processed now.'));

  await expect(shareDataFile('{}', MADE_AT)).resolves.toEqual({ ok: false, reason: 'failed' });
});

it('does not share a file that could not be written', async () => {
  const write = jest.spyOn(File.prototype, 'write').mockRejectedValue(new Error('No space left on device'));

  await expect(shareDataFile('{}', MADE_AT)).resolves.toEqual({ ok: false, reason: 'failed' });

  expect(share).not.toHaveBeenCalled();
  write.mockRestore();
});

describe('when the session ends', () => {
  const HOUR = 60 * 60 * 1000;
  const session = (refreshTokenExpiresAt: number) => ({
    accessToken: 'access',
    refreshToken: 'refresh',
    accessTokenExpiresAt: Date.now() + HOUR,
    refreshTokenExpiresAt,
    sessionId: 'session-1',
    userId: 'member-1',
  });

  let api: MockAdapter;
  let auth: MockAdapter;

  beforeEach(async () => {
    api = new MockAdapter(apiClient);
    auth = new MockAdapter(authTransport);
    auth.onAny().reply(204);
    __setSessionForTests(session(Date.now() + 24 * HOUR));
    useAuthStore.setState({ status: 'authenticated', isAuthenticated: true });

    await shareDataFile('{"mine":true}', MADE_AT);
    expect(kept()).toHaveLength(1);
  });

  afterEach(() => {
    api.restore();
    auth.restore();
    __setSessionForTests(null);
  });

  const endings: [string, () => Promise<unknown>][] = [
    ['by signing out', () => useAuthStore.getState().signOut()],
    [
      'because the server will not renew it',
      () => {
        auth.resetHandlers();
        auth.onPost('/auth/refresh').reply(401, { status: 401, code: 'Identity.Session.Revoked', title: 'Signed out' });
        return useAuthStore.getState().syncAccess();
      },
    ],
    [
      'because it had expired by the next start',
      async () => {
        await saveSession(session(Date.now() - HOUR));
        await useAuthStore.getState().restore();
      },
    ],
  ];

  it.each(endings)('%s, the file is deleted', async (_, end) => {
    await end();

    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(kept()).toEqual([]);
  });

  it('ends even when the file cannot be deleted', async () => {
    const remove = jest.spyOn(Directory.prototype, 'delete').mockImplementation(() => {
      throw new Error('Permission denied');
    });

    await useAuthStore.getState().signOut();

    expect(useAuthStore.getState().status).toBe('unauthenticated');
    remove.mockRestore();
  });
});
