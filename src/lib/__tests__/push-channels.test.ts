/**
 * The switches a member finds under this app's notifications in Android's own
 * settings, read from what the app asks Android to make — 23 Dec 2026.
 *
 * The server chooses one for every push, by id, and nothing here can see which.
 * The ids are written out because `AndroidChannelTests.cs` in `diaspora-backend`
 * holds the same ones: a change here is a change there.
 */
import { Platform } from 'react-native';
import { AndroidImportance, setNotificationChannelAsync } from 'expo-notifications';
import { devicePushProvider } from '../integrations/providers/push';

// The importance levels are the package's own. The rest of it wants a phone.
jest.mock('expo-notifications', () => ({
  ...jest.requireActual('expo-notifications/build/NotificationChannelManager.types'),
  getPermissionsAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
}));

const { HIGH, DEFAULT, LOW } = AndroidImportance;

const makeChannel = setNotificationChannelAsync as jest.Mock;

beforeEach(async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await devicePushProvider.configureChannels();
});

afterEach(() => {
  makeChannel.mockClear();
  jest.restoreAllMocks();
});

it('makes one for each kind of notification, and the daily one is quiet', () => {
  const made = makeChannel.mock.calls.map(([id, { name, importance }]) => [id, [name, importance]]);

  expect(Object.fromEntries(made)).toEqual({
    messages: ['Messages', HIGH],
    account: ['Account and security', HIGH],
    billing: ['Payments and wallet', HIGH],
    listings: ['Jobs, homes and marketplace', HIGH],
    community: ['Communities and events', DEFAULT],
    digest: ['Daily notification', LOW],
    default: ['General', DEFAULT],
  });
});

it('says on each what it switches off', () => {
  for (const [id, { description }] of makeChannel.mock.calls) {
    expect([id, description]).toEqual([id, expect.stringMatching(/\w/)]);
  }
});
