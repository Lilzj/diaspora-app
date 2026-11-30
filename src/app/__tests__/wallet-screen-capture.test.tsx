/**
 * The wallet's screen-capture protection (FSEC-008, 30 Nov 2026).
 *
 * The audit found balances, history and payout accounts open to screenshots,
 * screen recording and the recent-apps preview. The wallet layout now protects
 * every screen its stack holds except a receipt: a member may need to keep one
 * as proof of a payment, and a screenshot is the only way the app offers.
 *
 * Each test renders the real layout and records the keys it asks
 * expo-screen-capture to protect and release, through the library's own
 * functions.
 */
import React from 'react';
import { render } from '@testing-library/react-native';
import { useSegments } from 'expo-router';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { SCREEN_CAPTURE_KEYS } from '@/hooks/screen-capture';
import WalletLayout from '@/app/wallet/_layout';

// The library's own functions, watched: they still keep its key set and reach
// the native mock.
jest.mock('expo-screen-capture', () => {
  const actual = jest.requireActual('expo-screen-capture');
  return {
    ...actual,
    preventScreenCaptureAsync: jest.fn(actual.preventScreenCaptureAsync),
    allowScreenCaptureAsync: jest.fn(actual.allowScreenCaptureAsync),
  };
});

// The layout's stack needs a navigator. What is under test is the route it is
// showing, which `useSegments` reports.
jest.mock('expo-router', () => ({
  Stack: () => null,
  useSegments: jest.fn(),
}));

jest.mock('@/components/RequireMember', () => ({
  RequireMember: ({ children }: { children: React.ReactNode }) => children,
}));

const prevent = preventScreenCaptureAsync as jest.Mock;
const allow = allowScreenCaptureAsync as jest.Mock;
const segments = useSegments as jest.Mock;

/** The keys each function was called with, in order. */
const keys = (fn: jest.Mock) => fn.mock.calls.map(([key]) => key as string);

const RECEIPT = ['wallet', 'receipts', '[reference]'];

beforeEach(() => {
  prevent.mockClear();
  allow.mockClear();
  segments.mockReturnValue(['wallet']);
});

describe('the wallet', () => {
  it.each([
    ['its home', ['wallet']],
    ['a transaction', ['wallet', 'transactions', '[id]']],
    ['payout accounts', ['wallet', 'payout-accounts']],
    ['a statement', ['wallet', 'statement']],
    ['a withdrawal', ['wallet', 'withdraw']],
  ])('protects %s', (_label, route) => {
    segments.mockReturnValue(route);
    render(<WalletLayout />);

    expect(keys(prevent)).toEqual([SCREEN_CAPTURE_KEYS.wallet]);
  });

  it('leaves a receipt capturable, so a member can keep proof of a payment', () => {
    segments.mockReturnValue(RECEIPT);
    render(<WalletLayout />);

    expect(keys(prevent)).toEqual([]);
  });

  it('lifts the protection while a receipt shows, and puts it back on the way out', () => {
    const view = render(<WalletLayout />);

    segments.mockReturnValue(RECEIPT);
    view.rerender(<WalletLayout />);

    segments.mockReturnValue(['wallet']);
    view.rerender(<WalletLayout />);

    expect({ prevented: keys(prevent), allowed: keys(allow) }).toEqual({
      prevented: [SCREEN_CAPTURE_KEYS.wallet, SCREEN_CAPTURE_KEYS.wallet],
      allowed: [SCREEN_CAPTURE_KEYS.wallet],
    });
  });

  it('allows capture again once the member leaves the wallet', () => {
    const view = render(<WalletLayout />);
    view.unmount();

    expect(keys(allow)).toEqual([SCREEN_CAPTURE_KEYS.wallet]);
  });
});
