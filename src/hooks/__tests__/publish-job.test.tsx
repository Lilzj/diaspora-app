/**
 * Publishing a job from its page (24 Dec 2026). A refusal means that the job does not stand as the page says, so it is
 * read again; no answer says nothing about it, and another read would fail as well.
 *
 * Whatever its owner presses there is sent at once. A press that waited for the connection said nothing until then.
 */
import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';

import { jobsHiringKeys } from '@/lib/api/jobs-hiring-api';
import { apiClient } from '@/lib/transport/apiClient';
import { useManageJob, type UseManageJobResult } from '../job-detail';

const JOB = '01a0a162-7d03-7a7f-a613-9fe144d60657';

let api: MockAdapter;
beforeEach(() => {
  api = new MockAdapter(apiClient);
});
afterEach(() => {
  api.restore();
  onlineManager.setOnline(true);
});

function manage() {
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } });
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const { result } = renderHook(() => useManageJob(JOB), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  // Awaited in here: what `act` returns has a `then` that gives nothing back, so `expect(act(…)).rejects` waits for nothing.
  const publish = async (...dates: Parameters<typeof result.current.publish>) => {
    await act(() => result.current.publish(...dates));
  };
  return { publish, invalidate, press: (what: (job: UseManageJobResult) => Promise<void>) => what(result.current) };
}

it('sends the dates and has everything about jobs read again', async () => {
  api.onPost(`/jobs/${JOB}/publish`).reply(200, { data: { jobId: JOB, status: 'Open' } });
  const { publish, invalidate } = manage();

  await publish({ startsOn: '2026-12-28', closingAt: '2026-12-28T20:00:00.000Z' });

  expect(JSON.parse(api.history.post[0].data as string)).toEqual({
    openImmediately: true,
    startsOn: '2026-12-28',
    closingAt: '2026-12-28T20:00:00.000Z',
  });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: jobsHiringKeys.all });
});

it('reads the job again after a refusal, and not when nobody answered', async () => {
  api.onPost(`/jobs/${JOB}/publish`).replyOnce(409, { code: 'jobs.posting.filled' });
  const { publish, invalidate } = manage();

  await expect(publish()).rejects.toMatchObject({ response: { status: 409 } });
  expect(invalidate).toHaveBeenCalledTimes(1);

  api.onPost(`/jobs/${JOB}/publish`).networkError();
  await expect(publish()).rejects.toThrow('Network Error');
  expect(invalidate).toHaveBeenCalledTimes(1);
});

it.each<[string, string, (job: UseManageJobResult) => Promise<void>]>([
  ['publishing', 'publish', (job) => job.publish()],
  ['closing', 'close', (job) => job.close('withdrawn')],
  ['removing', 'archive', (job) => job.archive()],
  ['counting a place as filled', 'places/fill', (job) => job.fillPlace()],
])('%s without a connection fails at once, and is not sent later', async (_name, verb, what) => {
  api.onPost(`/jobs/${JOB}/${verb}`).networkError();
  const { press } = manage();
  const told = jest.fn();

  onlineManager.setOnline(false);
  act(() => void press(what).catch(told));
  await waitFor(() => expect(told).toHaveBeenCalledWith(expect.objectContaining({ message: 'Network Error' })));

  await act(async () => onlineManager.setOnline(true));
  expect(api.history.post).toHaveLength(1);
});
