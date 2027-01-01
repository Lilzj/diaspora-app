/** What whoever runs an event or an organisation is offered on its page (1 Jan 2027). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import { router } from 'expo-router';

import { apiClient } from '@/lib/transport/apiClient';
import type { EventLifecycle, OrganizationWire } from '@/types/community-life';
import { EventManagerRows } from '../EventManagerRows';
import { OrganizationManagerRows } from '../OrganizationManagerRows';

const ID = '01a13a4e-b829-79a1-9800-8fe91eed58d1';
let api: MockAdapter;

beforeEach(() => {
  jest.clearAllMocks();
  api = new MockAdapter(apiClient);
  api.onGet(new RegExp(`^/financial/placements/(Event|Organization)/${ID}$`)).reply(200, { data: [] });
});
afterEach(() => api.restore());

const show = (rows: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{rows}</QueryClientProvider>);

/** A request reaches the stand-in a moment after the first drawing. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

const eventRows = (status: EventLifecycle, visibility: string) => (
  <EventManagerRows event={{ id: ID, title: 'New year dinner', status, visibility }} />
);
const organisationRows = (status: string, visibility: string) => (
  <OrganizationManagerRows
    org={{ organizationId: ID, name: 'Book club', status, visibility } as OrganizationWire}
    onOpen={jest.fn()}
  />
);

it.each([
  ['an event', eventRows('Published', 'Public'), 'Sponsor this event', 'Event', 'New year dinner'],
  ['an organisation', organisationRows('Active', 'Public'), 'Promote this organisation', 'Organization', 'Book club'],
])('%s that others can find can be promoted', async (_what, rows, offer, subjectType, title) => {
  show(rows);

  fireEvent.press(await screen.findByText(offer));

  expect(router.push).toHaveBeenCalledWith({
    pathname: '/monetization/promote',
    params: { subjectType, subjectId: ID, title },
  });
});

it.each([
  ['a draft event', eventRows('Draft', 'Public'), 'Who is coming'],
  ['a cancelled event', eventRows('Cancelled', 'Public'), 'Who is coming'],
  ['an event for whoever has its address', eventRows('Published', 'Unlisted'), 'Who is coming'],
  ['a draft organisation', organisationRows('Draft', 'Public'), null],
  ['a private organisation', organisationRows('Published', 'Private'), 'Invite people'],
])('%s cannot, and keeps what else it offers', async (_what, rows, kept) => {
  show(rows);
  await settle();

  if (kept) expect(screen.getByText(kept)).toBeTruthy();
  expect(screen.queryByText(/^(Sponsor|Promote) this /)).toBeNull();
  expect(api.history.get.some(({ url }) => url?.includes('/financial/'))).toBe(false);
});
