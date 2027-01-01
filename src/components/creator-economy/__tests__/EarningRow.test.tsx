/**
 * A gift that is given back in part makes a creator's earning smaller. The server
 * says why in a sentence of its own, and the row shows it.
 *
 * Read through `fetchEarnings`, so that a sentence the client drops on the way is
 * caught as well.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/design-system';
import { PricingProvider } from '@/providers/pricing-provider';
import { fetchEarnings } from '@/lib/api/creator-earning-api';
import { apiClient } from '@/lib/transport/apiClient';
import { EarningRow } from '../EconomyPanels';

jest.mock('@/hooks/financial', () => ({
  ...jest.requireActual('@/hooks/financial'),
  usePrimaryWallet: () => ({
    wallet: { currency: 'USD' },
    wallets: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: () => undefined,
  }),
  useFinancialCapabilities: () => ({ data: { currencyConversionEnabled: false }, isLoading: false }),
}));

async function row(served: Record<string, unknown>) {
  jest.spyOn(apiClient, 'get').mockResolvedValue({
    data: {
      data: {
        items: [
          {
            earningId: 'earning-1',
            source: 'Donation',
            state: 'Pending',
            amountMinorUnits: 600,
            grossMinorUnits: 600,
            currency: 'USD',
            exponent: 2,
            occurredAt: '2026-12-30T10:00:00Z',
            availableAt: '2027-01-29T10:00:00Z',
            description: 'A donation',
            ...served,
          },
        ],
        nextCursor: null,
        hasMore: false,
      },
    },
  });

  const [earning] = (await fetchEarnings()).earnings;

  render(
    <ThemeProvider>
      <PricingProvider>
        <EarningRow earning={earning} />
      </PricingProvider>
    </ThemeProvider>
  );
}

const spoken = () => screen.getByLabelText(/^A donation/).props.accessibilityLabel as string;

it('says why an earning is less than it was, and calls none of it a fee', async () => {
  await row({ stateReason: 'The person who paid got 4.00 USD back.' });

  expect(screen.getByText('The person who paid got 4.00 USD back.')).toBeTruthy();
  expect(spoken()).toContain('The person who paid got 4.00 USD back.');
  expect(screen.getByText(/6\.00/)).toBeTruthy();
  expect(screen.queryByText(/fee/)).toBeNull();
});

it('says that an earning went back with its payment', async () => {
  await row({ state: 'Refunded', availableAt: null, stateReason: 'The person who paid got their money back.' });

  expect(screen.getByText('Refunded')).toBeTruthy();
  expect(screen.getByText('The person who paid got their money back.')).toBeTruthy();
});

it('adds nothing to an earning that is what it was', async () => {
  await row({ stateReason: null });

  expect(screen.queryByText(/The person who paid/)).toBeNull();
  expect(spoken()).not.toMatch(/null|undefined/);
});
