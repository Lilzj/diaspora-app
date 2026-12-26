/**
 * The hub says what an event costs as its own page does (25 Dec 2026).
 *
 * The server sends no amount, only free or not free. The cards under "Near you" took a missing
 * amount for free, so a screen reader said "Free" of an event people pay for at the door.
 */
import 'react-native-reanimated';
import type { QueryClient } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { apiClient } from '@/lib/transport/apiClient';
import { useLocationStore } from '@/store/location';
import { newClient, resetSession, signIn, Surroundings } from './support/community-life';
import CommunityLifeHub from '../community-life/index';

// The first render draws a whole screen through real hooks.
jest.setTimeout(60000);

const anEvent = (eventId: string, title: string, isFree: boolean) => ({
  eventId,
  title,
  categoryKey: 'workshop',
  startsAt: '2027-03-02T19:00:00+00:00',
  endsAt: '2027-03-02T21:00:00+00:00',
  timeZoneId: 'Europe/London',
  location: { countryCode: 'GB', regionName: 'Holbeck', cityName: 'Leeds', displayName: 'Leeds' },
  isFree,
  status: 'Published',
});

let mock: MockAdapter;
let queries: QueryClient;
let consoleError: jest.SpyInstance;
const { currentLocation } = useLocationStore.getState();

beforeEach(() => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn();
  useLocationStore.setState({ currentLocation: { cityName: 'Leeds' } as never });
  queries = newClient();
  mock = new MockAdapter(apiClient);
  mock.onGet('/community-life/events').reply(200, {
    data: {
      items: [
        anEvent('01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d11', 'Dance class', false),
        anEvent('01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d12', 'Tea morning', true),
      ],
      nextCursor: null,
      hasMore: false,
    },
  });
  // Whatever else the hub asks for is not there.
  mock.onAny().reply(404, {});
});

afterEach(() => {
  mock.restore();
  consoleError.mockRestore();
  useLocationStore.setState({ currentLocation });
  resetSession();
});

it('says "Free" only of an event that is', async () => {
  render(
    <Surroundings queries={queries}>
      <CommunityLifeHub />
    </Surroundings>
  );

  const paid = await screen.findByRole('button', { name: /^Dance class\./ });
  expect(paid.props.accessibilityLabel).toMatch(/Holbeck\. PAID ENTRY\.$/);
  const free = screen.getByRole('button', { name: /^Tea morning\./ });
  expect(free.props.accessibilityLabel).toMatch(/Holbeck\. FREE\.$/);
});
