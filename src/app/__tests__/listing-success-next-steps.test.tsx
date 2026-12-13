/**
 * Listing success's next steps go where they say, or are not offered (13 Dec 2026).
 *
 * Found on the device while checking Wave 3e:
 * - "Complete remaining listing data" sent the member Home, under words naming
 *   social accounts the business editor does not hold;
 * - "Share with your network" did nothing when pressed: its handler was empty.
 *
 * The provider wizard (`(tabs)/post.tsx`) is the one flow that opens this page,
 * with the new business's id and whether it went live.
 */
import React from 'react';
import { Share } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { useProvider } from '@/hooks/providers';
import ListingSuccessScreen from '../listing-success';

jest.mock('@/hooks/providers', () => ({ useProvider: jest.fn() }));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const providerHook = useProvider as jest.Mock;
const params = useLocalSearchParams as jest.Mock;

function renderPage(search: Record<string, string>) {
  params.mockReturnValue(search);
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <ListingSuccessScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  // The server's business, once asked for; nothing while there is no id to ask with.
  providerHook.mockImplementation((id: string | null) => ({
    provider: id ? { providerId: id, name: 'Mama Africa Kitchen' } : null,
    isLoading: false,
    isError: false,
    isNotFound: false,
    refetch: jest.fn(),
  }));
});

describe('a business that went live', () => {
  const live = { providerId: 'p-1', published: '1', reason: '', incomplete: '' };

  it('opens this business’s editor to complete it, not Home', () => {
    renderPage(live);

    fireEvent.press(screen.getByText('Complete remaining listing data'));

    expect(router.push).toHaveBeenCalledWith('/provider/edit/p-1');
    expect(router.replace).not.toHaveBeenCalled();
    // The editor's contents: it holds no social accounts.
    expect(screen.queryByText(/social accounts/)).toBeNull();
  });

  it('shares the business in the provider page’s words', () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    renderPage(live);

    fireEvent.press(screen.getByText('Share with your network'));

    expect(providerHook).toHaveBeenCalledWith('p-1');
    expect(share).toHaveBeenCalledWith({ message: 'Check out Mama Africa Kitchen on Diaspora!' });
    share.mockRestore();
  });
});

describe('a business saved as a draft', () => {
  it('opens the editor, and offers no sharing for a page nobody else can see', () => {
    renderPage({ providerId: 'p-2', published: '0', reason: 'incomplete', incomplete: '' });

    fireEvent.press(screen.getByText('Complete remaining listing data'));

    expect(router.push).toHaveBeenCalledWith('/provider/edit/p-2');
    expect(screen.queryByText('Share with your network')).toBeNull();
    // Not even fetched: a draft has nothing to share.
    expect(providerHook).not.toHaveBeenCalledWith('p-2');
  });
});

describe('a page with no business behind it', () => {
  it('offers only what it can do: verification', () => {
    renderPage({});

    expect(screen.getByText('Verify your business identity')).toBeTruthy();
    expect(screen.queryByText('Complete remaining listing data')).toBeNull();
    expect(screen.queryByText('Share with your network')).toBeNull();
  });
});
