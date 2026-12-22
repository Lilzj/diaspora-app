/**
 * An invitation that came by link outlives the sign-in between the tap and the organisation, and
 * nothing longer — 22 Dec 2026.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthStore } from '@/store/auth';
import { useKeptInvitation } from '@/store/kept-invitation';

const KEY = 'diaspora.keptInvitation';
const DAY = 24 * 60 * 60 * 1000;

const { keep, forget, restore } = useKeptInvitation.getState();
const kept = () => useKeptInvitation.getState().invitation;

/** The app closed and opened again: only the phone's storage is left. */
const closeTheApp = () => useKeptInvitation.setState({ invitation: null });

beforeEach(async () => {
  closeTheApp();
  await AsyncStorage.clear();
});

afterEach(() => jest.useRealTimers());

it('is still there when the app was closed before they were signed in', async () => {
  keep('a1b2c3');
  closeTheApp();

  await restore();

  expect(kept()?.code).toBe('a1b2c3');
});

it('is gone for good once it has been answered', async () => {
  keep('a1b2c3');
  forget(kept()!);
  closeTheApp();

  await restore();

  expect(kept()).toBeNull();
});

it('ends after a week, as a link does', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-22T12:00:00Z') });
  keep('a1b2c3');
  closeTheApp();

  jest.setSystemTime(Date.now() + 7 * DAY - 1);
  await restore();
  expect(kept()?.code).toBe('a1b2c3');

  closeTheApp();
  jest.setSystemTime(Date.now() + 1);
  await restore();
  expect(kept()).toBeNull();
});

it('gives way to a link tapped since', async () => {
  keep('the old one');
  closeTheApp();

  // The link that starts the app is kept before the storage has been read.
  const reading = restore();
  keep('the new one');
  await reading;

  expect(kept()?.code).toBe('the new one');
});

it('is not forgotten when the one before it is answered', () => {
  keep('a1b2c3');
  const before = kept()!;
  keep('d4e5f6');

  forget(before);

  expect(kept()?.code).toBe('d4e5f6');
});

it('takes a second tap on the same link for a new one, so that it opens again', () => {
  keep('a1b2c3');
  const first = kept();
  keep('a1b2c3');

  expect(kept()).not.toBe(first);
});

it.each(['not json', '{"code":""}', '{"keptAt":1}', 'null'])('ignores what it cannot read: %s', async (stored) => {
  await AsyncStorage.setItem(KEY, stored);

  await restore();

  expect(kept()).toBeNull();
});

it('is not left for the next person who signs in on the phone', async () => {
  keep('a1b2c3');

  await useAuthStore.getState().signOut();

  expect(kept()).toBeNull();
});

it('waits for somebody the app signed out for being idle', async () => {
  keep('a1b2c3');

  await useAuthStore.getState().signOut({ reason: 'inactivity' });

  expect(kept()?.code).toBe('a1b2c3');
});
