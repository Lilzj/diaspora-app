/**
 * The promotions page says which days its figures are of, wherever the phone is (24 Dec 2026).
 *
 * The server sends the first day and the last. The page read each as midnight UTC
 * and wrote the local day, so in New York the figures of 1 to 30 November were
 * those of "31 Oct 2025 to 29 Nov 2025".
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { screen } from '@testing-library/react-native';
import { TIME_ZONES, setPhoneTimeZone } from '@/lib/__tests__/support/time-zones';
import { apiClient } from '@/lib/transport/apiClient';
import { PricingProvider } from '@/providers/pricing-provider';
import PromotionsAnalyticsScreen from '../analytics/monetization';
import { renderScreen, resetSession, signIn } from './support/community-life';

// The first render loads a whole screen; it can outlast five seconds on a cold run.
jest.setTimeout(30000);

let mock: MockAdapter;

beforeEach(() => {
  signIn();
  mock = new MockAdapter(apiClient);
  mock.onGet('/financial/placements/me/performance/summary').reply(200, {
    data: {
      from: '2025-11-01',
      to: '2025-11-30',
      impressions: 1240,
      clicks: 38,
      conversions: 4,
      results: 4,
      spend: { minorUnits: 1200, currency: 'USD', exponent: 2 },
      costPerResult: null,
      daily: [],
      bySurface: [],
      definitions: {},
    },
  });
});

afterEach(() => {
  mock.restore();
  resetSession();
});

it.each(TIME_ZONES)('names the days of its figures on a phone in %s', async (zone) => {
  setPhoneTimeZone(zone);
  renderScreen(
    <PricingProvider>
      <PromotionsAnalyticsScreen />
    </PricingProvider>
  );
  expect(await screen.findByText('1–30 Nov 2025')).toBeTruthy();
});
