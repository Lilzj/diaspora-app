/**
 * What is pressed with no connection is refused at once, and not sent later —
 * 24 Dec 2026.
 *
 * Each of these nine looks for a connection, and has the words for having none. It
 * never got to them: while the app is offline, React Query holds a write, and it sends
 * it once the connection is back. The button went on spinning, and an automation was
 * paused minutes after whoever pressed it had left.
 *
 * The real hooks, on the real API client. What each screen shows is in
 * `app/__tests__/automation-answers-every-press.test.tsx`.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useAutomationMutations, useReminders, useSavedSearchMutations } from '../automation';
import { bindQueryOnlineManager, useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore } from '@/store/auth';
import type { AutomationScope } from '@/types/automation';

const MEMBER_ID = '01a05770-33f2-7600-8000-0000000000f1';
const EVENT_ID = '01a05770-33f2-7600-8000-0000000000e1';

const SCOPE: AutomationScope = {
  ownerKind: 'user',
  ownerId: MEMBER_ID,
  ownerLabel: 'You',
  communityIds: [],
  isCrossCommunity: false,
  countryCodes: [],
  neighbourhoodIds: [],
};

const useEveryWrite = () => ({
  automations: useAutomationMutations(SCOPE),
  savedSearches: useSavedSearchMutations(),
  reminders: useReminders('event', EVENT_ID, '2027-01-09T04:00:00.000Z'),
});
type Writes = ReturnType<typeof useEveryWrite>;

const SEARCH: Parameters<Writes['savedSearches']['create']['mutateAsync']>[0] = {
  subject: 'jobs',
  name: 'Cook',
  criteria: { q: 'cook' },
  querySummary: 'Cook',
  alertsEnabled: true,
  alertFrequency: 'instant',
  watchFor: [],
};

/** Each write, what a refusal calls it, the request it makes, and a press of it. */
const WRITES: [name: string, called: string, request: string, press: (writes: Writes) => Promise<unknown>][] = [
  [
    'automations.update',
    'Changing an automation',
    'patch /automations/a1',
    ({ automations }) =>
      automations.update.mutateAsync({ automationId: 'a1', changes: { name: 'Before I fly' }, expectedUpdatedAt: null }),
  ],
  [
    'automations.setStatus',
    'Changing an automation',
    'patch /automations/a1/status',
    ({ automations }) => automations.setStatus.mutateAsync({ automationId: 'a1', status: 'PAUSED' }),
  ],
  [
    'automations.remove',
    'Deleting an automation',
    'delete /automations/a1',
    ({ automations }) => automations.remove.mutateAsync('a1'),
  ],
  [
    'automations.runNow',
    'Running an automation',
    'post /automations/a1/run',
    ({ automations }) => automations.runNow.mutateAsync('a1'),
  ],
  [
    'savedSearches.create',
    'Saving a search',
    'post /automations/saved-searches',
    ({ savedSearches }) => savedSearches.create.mutateAsync(SEARCH),
  ],
  [
    'savedSearches.update',
    'Changing a saved search',
    'patch /automations/saved-searches/s1',
    ({ savedSearches }) => savedSearches.update.mutateAsync({ id: 's1', changes: { alertsEnabled: false } }),
  ],
  [
    'savedSearches.remove',
    'Deleting a saved search',
    'delete /automations/saved-searches/s1',
    ({ savedSearches }) => savedSearches.remove.mutateAsync('s1'),
  ],
  [
    'reminders.create',
    'Setting a reminder',
    'post /automations/reminders',
    ({ reminders }) => reminders.create.mutateAsync({ offsetMinutes: 60, anchor: 'start', timeZoneId: 'Europe/London' }),
  ],
  [
    'reminders.cancel',
    'Cancelling a reminder',
    'delete /automations/reminders/r1',
    ({ reminders }) => reminders.cancel.mutateAsync('r1'),
  ],
];

let mock: MockAdapter;
let client: QueryClient;
let unbind: () => void;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet('/automations/reminders').reply(200, { data: [] });
  // Enough of an answer for any of them.
  const automation = { id: 'a1', trigger: { key: 'manual.run', parameters: {} }, support: 'CONNECTED' };
  for (const answers of [mock.onPost(), mock.onPatch(), mock.onDelete()]) answers.reply(200, { data: { automation } });

  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
  });
  useConnectivityStore.setState({ isOnline: true, source: 'assumed', lastSuccessAt: null });
  // As the app does at its root: what the client learns is what React Query believes.
  unbind = bindQueryOnlineManager();
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: MEMBER_ID, accountState: 'DiasporaVerified' } as never,
  });
});

afterEach(() => {
  unbind();
  mock.restore();
  client.clear();
});

async function everyWrite() {
  const { result } = renderHook(useEveryWrite, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(client.isFetching()).toBe(0));
  return result;
}

const sent = () =>
  mock.history.filter(({ method }) => method !== 'get').map(({ method, url }) => `${method} ${url}`);

it('knows every write these hooks have', async () => {
  const writes = await everyWrite();

  const names = Object.entries(writes.current).flatMap(([hook, has]) =>
    Object.entries(has)
      .filter(([, one]) => typeof one === 'object' && one !== null && 'mutateAsync' in one)
      .map(([name]) => `${hook}.${name}`)
  );
  // One that is missing here is one that nobody has pressed offline.
  expect(names).toEqual(WRITES.map(([name]) => name));
});

it.each(WRITES)('%s says at once that nothing was sent, sends nothing later, and works at the next press', async (_name, called, request, press) => {
  const writes = await everyWrite();
  const answers: string[] = [];
  // Not awaited: one that is held has no answer to wait for.
  const pressIt = () =>
    act(() => {
      press(writes.current).then(
        () => answers.push('done'),
        (refusal: Error) => answers.push(refusal.message)
      );
    });

  act(() => useConnectivityStore.getState().recordNetworkFailure());
  pressIt();
  await waitFor(() => expect(answers).toEqual([`${called} needs a connection, and nothing was sent.`]));

  act(() => useConnectivityStore.getState().recordSuccess());
  // A request reaches the stub a moment later than React Query lets it go.
  expect(client.isMutating()).toBe(0);
  expect(sent()).toEqual([]);

  pressIt();
  await waitFor(() => expect(answers).toHaveLength(2));
  expect(answers[1]).toBe('done');
  expect(sent()).toEqual([request]);
});
