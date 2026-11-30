/**
 * Screen-capture protection on the verification screens that handle identity
 * documents (FSEC-008, 30 Nov 2026).
 *
 * Identity, diaspora and country verification each have the member photograph
 * or upload a document. The audit's minimum was to protect exactly these. Phone
 * verification shows no document and is left alone.
 *
 * Each test renders the real screen and records the key it asks
 * expo-screen-capture to protect while it shows, and to release when it goes,
 * through the library's own functions.
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { ThemeProvider } from '@/design-system';
import { SCREEN_CAPTURE_KEYS } from '@/hooks/screen-capture';
import IdentityVerificationScreen from '@/app/verification/identity';
import DiasporaVerificationWizard from '@/app/verification/diaspora';
import CountryVerificationScreen from '@/app/verification/country';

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

jest.mock('@/hooks/trust', () => ({
  useSubmitVerification: () => ({
    submitIdentity: jest.fn(),
    submitDiaspora: jest.fn(),
    submitCountry: jest.fn(),
    isPending: false,
    error: null,
  }),
  useMyVerifications: () => ({ verifications: [], latestOfType: () => null, isLoading: false }),
}));

jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: jest.fn(), showToast: jest.fn() }),
}));

const prevent = preventScreenCaptureAsync as jest.Mock;
const allow = allowScreenCaptureAsync as jest.Mock;

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** The keys each function was called with, in order. */
const keys = (fn: jest.Mock) => fn.mock.calls.map(([key]) => key as string);

/** Lets a screen's own effects and storage reads settle inside act. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

let client: QueryClient;

beforeEach(() => {
  prevent.mockClear();
  allow.mockClear();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
});

afterEach(() => {
  client.clear();
});

function renderScreen(element: React.ReactElement) {
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>{element}</ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

describe('the verification screens that handle identity documents', () => {
  it.each([
    ['identity', IdentityVerificationScreen, SCREEN_CAPTURE_KEYS.identityVerification],
    ['diaspora', DiasporaVerificationWizard, SCREEN_CAPTURE_KEYS.diasporaVerification],
    ['country', CountryVerificationScreen, SCREEN_CAPTURE_KEYS.countryVerification],
  ])('protects %s verification while it shows, and releases it after', async (_name, Screen, key) => {
    const view = renderScreen(<Screen />);
    await settle();
    expect(keys(prevent)).toEqual([key]);

    view.unmount();
    expect(keys(allow)).toEqual([key]);
  });
});
