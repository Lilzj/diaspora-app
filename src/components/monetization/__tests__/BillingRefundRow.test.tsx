/**
 * Billing said "Refunded" with a green "+" for every refund on record, also for
 * one the provider had not answered yet and one it had refused.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/design-system';
import { PricingProvider } from '@/providers/pricing-provider';
import { fromMinorUnits } from '@/lib/domain/money';
import type { Refund } from '@/types/financial';
import { BillingRefundRow } from '../BillingRefundRow';

jest.mock('@/hooks/financial', () => ({
  ...jest.requireActual('@/hooks/financial'),
  usePrimaryWallet: () => ({
    wallet: { currency: 'GBP' },
    wallets: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: () => undefined,
  }),
  useFinancialCapabilities: () => ({ data: { currencyConversionEnabled: false }, isLoading: false }),
}));

const onPress = jest.fn();

function row(status: string) {
  const refund: Refund = {
    refundId: 'rf-1',
    amount: fromMinorUnits(400, 'GBP', 2, '£'),
    reason: 'NotDelivered',
    status,
    note: null,
    issuedAt: '2026-12-30T10:00:00Z',
  };

  render(
    <ThemeProvider>
      <PricingProvider>
        <BillingRefundRow refund={refund} first onPress={onPress} />
      </PricingProvider>
    </ThemeProvider>
  );
}

/** What a sighted member reads of the amount, its sign included. */
const amount = () => [screen.getByText(/4\.00/).props.children].flat().join('');

it('says that money which has come back was refunded', () => {
  row('Succeeded');

  expect(screen.getByText('Refunded')).toBeTruthy();
  expect(amount()).toBe('+£4.00');
  expect(screen.getByRole('button').props.accessibilityLabel).toMatch(/^Refund of [^.]+\.?[^.]* on [^.]+\.$/);
});

it.each([
  ['Pending', 'Refund pending', /is being processed\.$/],
  ['Failed', 'Refund failed', /did not go through\. Support can look into it\.$/],
])('says what became of one that has not: %s', (status, words, spoken) => {
  row(status);

  expect(screen.getByText(words)).toBeTruthy();
  expect(screen.queryByText('Refunded')).toBeNull();
  expect(amount()).toBe('£4.00');
  expect(screen.getByRole('button').props.accessibilityLabel).toMatch(spoken);
});

it('does not call a state it does not know a refund that was made', () => {
  row('SomethingNew');

  expect(screen.queryByText('Refunded')).toBeNull();
  expect(amount()).toBe('£4.00');
});

it('opens the payment', () => {
  row('Pending');
  fireEvent.press(screen.getByRole('button'));

  expect(onPress).toHaveBeenCalledTimes(1);
});
