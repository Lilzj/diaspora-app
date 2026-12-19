/**
 * The phone's time zone on the member's notification preferences (19 Dec 2026).
 *
 * The server writes notification times in `communication.timeZoneId`, which
 * nothing set, so every member read UTC. These pin what the app now sends,
 * when, and what it does when the server does not answer or says no.
 */
import { AxiosError } from 'axios';
import {
  __resetNotificationTimeZoneSync,
  phoneTimeZone,
  syncNotificationTimeZone,
} from '../integrations/notification-time-zone';
import { fetchNotificationPreferences, updateNotificationPreferences } from '@/lib/api/notifications-api';
import type { NotificationPreferences } from '@/types/notification-preferences';

let mockPhoneZone: string | null = 'Indian/Mauritius';

// `jest.setup.js` makes the module throw; a phone with a zone is mocked here.
jest.mock('expo-localization', () => ({
  getCalendars: () => [{ timeZone: mockPhoneZone }],
}));

jest.mock('@/lib/api/notifications-api', () => ({
  fetchNotificationPreferences: jest.fn(),
  updateNotificationPreferences: jest.fn(),
}));

const fetchPreferences = fetchNotificationPreferences as jest.MockedFunction<typeof fetchNotificationPreferences>;
const updatePreferences = updateNotificationPreferences as jest.MockedFunction<typeof updateNotificationPreferences>;

/** What `GET /notifications/preferences` answers, with the zone the server holds. */
function serverHolds(timeZoneId: string): NotificationPreferences {
  return { communication: { timeZoneId } } as NotificationPreferences;
}

function answered(status: number): Error {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    data: {},
    statusText: '',
    headers: {},
    config: {} as never,
  });
}

const unanswered = (): Error => new AxiosError('Network Error', 'ERR_NETWORK');

/** `Intl` names `zone` as the phone's; asking it about a named zone stays real. */
function intlNames(zone: string): jest.SpyInstance {
  const RealDateTimeFormat = Intl.DateTimeFormat;
  return jest
    .spyOn(Intl, 'DateTimeFormat')
    .mockImplementation(((...args: ConstructorParameters<typeof Intl.DateTimeFormat>) =>
      args.length === 0
        ? { resolvedOptions: () => ({ timeZone: zone }) }
        : new RealDateTimeFormat(...args)) as never);
}

beforeEach(() => {
  __resetNotificationTimeZoneSync();
  mockPhoneZone = 'Indian/Mauritius';
  fetchPreferences.mockReset();
  updatePreferences.mockReset();
  fetchPreferences.mockResolvedValue(serverHolds('UTC'));
  updatePreferences.mockImplementation(async (update) => serverHolds(update.timeZoneId ?? 'UTC'));
});

describe('the phone’s zone', () => {
  it('is the one expo-localization names', () => {
    expect(phoneTimeZone()).toBe('Indian/Mauritius');
  });

  it('falls back to Intl when the phone names an offset or a zone nobody knows', () => {
    const intl = Intl.DateTimeFormat().resolvedOptions().timeZone;

    mockPhoneZone = 'GMT+1';
    expect(phoneTimeZone()).toBe(intl);

    mockPhoneZone = 'Mars/Olympus_Mons';
    expect(phoneTimeZone()).toBe(intl);

    mockPhoneZone = null;
    expect(phoneTimeZone()).toBe(intl);
  });

  it('is nothing when neither source names a zone the server keeps', () => {
    mockPhoneZone = 'GMT+1';
    const intl = intlNames('+04:00');
    try {
      expect(phoneTimeZone()).toBeNull();
    } finally {
      intl.mockRestore();
    }
  });

  it('keeps a three-part name', () => {
    mockPhoneZone = 'America/Argentina/Salta';
    expect(phoneTimeZone()).toBe('America/Argentina/Salta');
  });
});

describe('syncNotificationTimeZone', () => {
  it('puts the phone’s zone in place of UTC, and nothing else', async () => {
    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('sent');

    expect(updatePreferences).toHaveBeenCalledTimes(1);
    // Partial on purpose: the settings screen's switches are not touched.
    expect(updatePreferences.mock.calls[0][0]).toEqual({ timeZoneId: 'Indian/Mauritius' });
  });

  it('calls nothing on the next return once the zone is confirmed', async () => {
    await syncNotificationTimeZone('member-a');
    fetchPreferences.mockClear();
    updatePreferences.mockClear();

    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('unchanged');
    expect(fetchPreferences).not.toHaveBeenCalled();
    expect(updatePreferences).not.toHaveBeenCalled();
  });

  it('reads before it writes, and writes nothing when the server already has the zone', async () => {
    fetchPreferences.mockResolvedValue(serverHolds('Indian/Mauritius'));

    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('unchanged');
    expect(updatePreferences).not.toHaveBeenCalled();

    fetchPreferences.mockClear();
    await syncNotificationTimeZone('member-a');
    expect(fetchPreferences).not.toHaveBeenCalled();
  });

  it('follows a member who changes zone, as a traveller does', async () => {
    await syncNotificationTimeZone('member-a');
    fetchPreferences.mockResolvedValue(serverHolds('Indian/Mauritius'));
    updatePreferences.mockClear();

    mockPhoneZone = 'Africa/Lagos';
    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('sent');
    expect(updatePreferences).toHaveBeenCalledWith({ timeZoneId: 'Africa/Lagos' });
  });

  it('asks again for another member on the same phone', async () => {
    await syncNotificationTimeZone('member-a');
    fetchPreferences.mockClear();
    updatePreferences.mockClear();

    await expect(syncNotificationTimeZone('member-b')).resolves.toBe('sent');
    expect(fetchPreferences).toHaveBeenCalledTimes(1);
    expect(updatePreferences).toHaveBeenCalledWith({ timeZoneId: 'Indian/Mauritius' });
  });

  it('sends nothing when the phone names no zone', async () => {
    mockPhoneZone = 'GMT+1';
    const intl = intlNames('');
    try {
      await expect(syncNotificationTimeZone('member-a')).resolves.toBe('no-zone');
    } finally {
      intl.mockRestore();
    }
    expect(fetchPreferences).not.toHaveBeenCalled();
    expect(updatePreferences).not.toHaveBeenCalled();
  });

  it('does not offer a refused zone again until the zone changes', async () => {
    updatePreferences.mockRejectedValue(answered(400));

    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('refused');
    fetchPreferences.mockClear();
    updatePreferences.mockClear();

    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('refused');
    expect(fetchPreferences).not.toHaveBeenCalled();
    expect(updatePreferences).not.toHaveBeenCalled();

    mockPhoneZone = 'Europe/London';
    updatePreferences.mockImplementation(async (update) => serverHolds(update.timeZoneId ?? 'UTC'));
    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('sent');
  });

  it('treats no answer as unknown, and reads before writing again', async () => {
    updatePreferences.mockRejectedValueOnce(unanswered());

    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('retry');

    // The write had landed after all: the next return finds it and writes nothing.
    fetchPreferences.mockResolvedValue(serverHolds('Indian/Mauritius'));
    updatePreferences.mockClear();
    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('unchanged');
    expect(updatePreferences).not.toHaveBeenCalled();
  });

  it('tries again after a failure that is not a refusal', async () => {
    updatePreferences.mockRejectedValueOnce(answered(409));

    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('retry');
    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('sent');
    expect(updatePreferences).toHaveBeenCalledTimes(2);
  });

  it('writes nothing when the zone it would replace cannot be read', async () => {
    fetchPreferences.mockRejectedValue(answered(500));

    await expect(syncNotificationTimeZone('member-a')).resolves.toBe('retry');
    expect(updatePreferences).not.toHaveBeenCalled();
  });

  it('shares one request between a start and a return that arrive together', async () => {
    const [first, second] = await Promise.all([
      syncNotificationTimeZone('member-a'),
      syncNotificationTimeZone('member-a'),
    ]);

    expect([first, second]).toEqual(['sent', 'sent']);
    expect(fetchPreferences).toHaveBeenCalledTimes(1);
    expect(updatePreferences).toHaveBeenCalledTimes(1);
  });
});
