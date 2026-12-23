/**
 * There is one set of Terms and one Privacy Policy, and the server has them.
 *
 * Sign-up had shorter ones of its own, so whoever agreed there had agreed to a text that was on no
 * page. These hold that every place shows the server's text, and that the version on the screen is
 * the one that is recorded.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LockedFeatureCard } from '@/components/FeatureGate';
import { ThemeProvider } from '@/design-system';
import { authTransport } from '@/lib/api/auth-api';
import type { LegalAgreement } from '@/lib/api/legal-api';
import { clearRegistrationDraft, getRegistrationDraft } from '@/lib/platform/registration-draft';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore, type User } from '@/store/auth';
import CreateAccountScreen from '../(auth)/enable-location';
import RegisterScreen from '../(auth)/register';
import PrivacyPolicyScreen from '../legal/privacy';
import TermsScreen from '../legal/terms';
import PrivacySettingsScreen from '../profile/privacy-settings';
import { PRIVACY, TERMS, agreementsServer, serveTexts, wordsOf } from './support/legal';

jest.mock('@/lib/api/auth-api', () => ({
  ...jest.requireActual('@/lib/api/auth-api'),
  checkPassword: jest.fn(() => Promise.resolve({ accepted: true })),
}));

jest.setTimeout(30_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const LIST = '/legal/documents';
const NEXT = 'Next: choose origin';
const NEWS = 'Send me news about Diaspora by email';

let mock: MockAdapter;
let client: QueryClient;

const show = (page: React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={client}>{page}</QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clearRegistrationDraft();
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    isExploringLimited: false,
    user: { userId: 'a-member', accountState: 'DiasporaVerified' } as User,
  });
});

afterEach(() => {
  mock.restore();
  client.clear();
  jest.clearAllMocks();
});

describe.each([
  ['the Terms', TERMS, <TermsScreen key="terms" />],
  ['the Privacy Policy', PRIVACY, <PrivacyPolicyScreen key="privacy" />],
])('the page with %s', (_, text, page) => {
  it('shows the words and the version the server has', async () => {
    serveTexts(mock, [TERMS, PRIVACY]);
    show(page);

    expect(await screen.findByText(wordsOf(text))).toBeTruthy();
    expect(screen.getByText(text === TERMS ? 'Version of 20 December 2026' : 'Version of 21 December 2026')).toBeTruthy();
    expect(screen.getByRole('header', { name: '1. Who we are' })).toBeTruthy();
    expect(screen.getByRole('header', { name: '2. What you can do' })).toBeTruthy();
    expect(screen.getByText('• A line of a list.')).toBeTruthy();
    expect(screen.queryByText('Draft')).toBeNull();
  });

  it('says that a draft is one', async () => {
    serveTexts(mock, [{ ...text, isDraft: true }]);
    show(page);

    expect(await screen.findByText('Draft')).toBeTruthy();
    expect(screen.getByText(/has not been reviewed by a lawyer/)).toBeTruthy();
  });

  it.each([
    ['the list of texts', LIST],
    ['the text', `${LIST}/${text.document}/${text.version}`],
  ])('says when %s does not come, and tries again', async (_what, url) => {
    serveTexts(mock, [TERMS, PRIVACY]);
    mock.onGet(url).reply(500, {});
    show(page);

    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeTruthy();
    expect(await screen.findByText('This text could not be loaded')).toBeTruthy();

    serveTexts(mock, [TERMS, PRIVACY]);
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(wordsOf(text))).toBeTruthy();
  });

  it('shows the draft in the app when the server has no texts yet', async () => {
    mock.onGet(LIST).reply(404, {});
    show(page);

    expect(await screen.findByText('Draft')).toBeTruthy();
    expect(screen.getAllByRole('header').length).toBeGreaterThan(8);
    expect(mock.history.get.map(({ url }) => url)).toEqual([LIST]);
  });
});

describe('signing up', () => {
  /** Opens the form and waits until it has what the server says about the texts. */
  async function open() {
    show(<RegisterScreen />);
    await waitFor(() => expect(client.isFetching()).toBe(0));
  }

  async function next() {
    fireEvent.changeText(screen.getByLabelText('Full name'), 'Test Member');
    fireEvent.changeText(screen.getByLabelText('Email address'), 'member@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'Kestrel-Harbour-42!');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: NEXT }));
    });
    expect(router.push).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(auth)/choose-origin' }));
    return getRegistrationDraft();
  }

  const readText = async (name: string) => {
    await act(async () => {
      fireEvent.press(screen.getByRole('link', { name }));
    });
  };

  it('takes the versions on the screen, and no news by email unless they say so', async () => {
    serveTexts(mock, [TERMS, PRIVACY]);
    await open();

    expect(screen.getByRole('checkbox', { name: NEWS })).not.toBeChecked();
    expect(await next()).toMatchObject({
      agreedTo: [
        { document: 'terms', version: TERMS.version },
        { document: 'privacy', version: PRIVACY.version },
      ],
      allowsMarketing: false,
    });
  });

  it('takes a yes to news by email, and takes it back', async () => {
    serveTexts(mock, [TERMS, PRIVACY]);
    await open();
    const box = () => screen.getByRole('checkbox', { name: NEWS });

    fireEvent.press(box());
    expect(box()).toBeChecked();
    expect((await next())?.allowsMarketing).toBe(true);

    fireEvent.press(box());
    expect(box()).not.toBeChecked();
    expect((await next())?.allowsMarketing).toBe(false);
  });

  it('sends both with the account, three pages later', async () => {
    serveTexts(mock, [TERMS, PRIVACY]);
    await open();
    fireEvent.press(screen.getByRole('checkbox', { name: NEWS }));
    await next();
    screen.unmount();

    const auth = new MockAdapter(authTransport);
    auth.onPost('/auth/register').reply(500, {});
    jest
      .mocked(useLocalSearchParams)
      .mockReturnValue({ phone: '+23057001122', originCountryCode: 'NG', residenceCountryCode: 'MU' });
    try {
      show(<CreateAccountScreen />);
      await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: 'Create my account' }));
      });

      expect(JSON.parse(auth.history.post[0].data)).toMatchObject({
        agreedTo: [
          { document: 'terms', version: TERMS.version },
          { document: 'privacy', version: PRIVACY.version },
        ],
        allowsMarketing: true,
      });
    } finally {
      jest.mocked(useLocalSearchParams).mockReturnValue({});
      auth.restore();
    }
  });

  // A third text would be one the line under the form does not name.
  it('takes nothing the form does not name', async () => {
    serveTexts(mock, [TERMS, PRIVACY, { ...TERMS, document: 'guidelines', title: 'Community Guidelines' }]);
    await open();

    expect((await next())?.agreedTo.map(({ document }) => document)).toEqual(['terms', 'privacy']);
  });

  it.each([
    ['cannot be reached', () => mock.onGet(LIST).networkError()],
    ['has no texts yet', () => mock.onGet(LIST).reply(404, {})],
  ])('goes on, with nothing said to be agreed to, when the server %s', async (_, answer) => {
    answer();
    await open();

    expect((await next())?.agreedTo).toEqual([]);
  });

  it.each([
    ['Terms of Service', TERMS],
    ['Privacy Policy', PRIVACY],
  ])('opens the very %s that will be recorded', async (name, text) => {
    serveTexts(mock, [TERMS, PRIVACY]);
    await open();

    await readText(name);

    expect(await screen.findByText(wordsOf(text))).toBeTruthy();
    expect(mock.history.get.at(-1)?.url).toBe(`${LIST}/${text.document}/${text.version}`);

    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText(wordsOf(text))).toBeNull();
  });

  it('records a text that came at the second try', async () => {
    mock.onGet(LIST).networkError();
    await open();
    await readText('Terms of Service');
    expect(await screen.findByText('This text could not be loaded')).toBeTruthy();

    serveTexts(mock, [TERMS, PRIVACY]);
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(wordsOf(TERMS))).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect((await next())?.agreedTo).toHaveLength(2);
  });
});

describe('Settings, Privacy', () => {
  const agreement = (text: typeof TERMS, agreedAt: string): LegalAgreement => ({ ...text, agreedAt });
  const OLD_TERMS = { ...TERMS, version: '2026-10-07', appliesFrom: '2026-10-07' };
  const TITLE = 'What you agreed to';

  it('says which version they agreed to and when, the latest of each', async () => {
    agreementsServer(mock, {
      agreed: [
        agreement(TERMS, '2026-12-22T10:00:00Z'),
        agreement(PRIVACY, '2026-12-21T10:00:00Z'),
        agreement(OLD_TERMS, '2026-10-08T10:00:00Z'),
      ],
    });
    show(<PrivacySettingsScreen />);

    expect(
      await screen.findByRole('button', {
        name: 'Terms of Service. Version of 20 December 2026. You agreed on 22 December 2026.',
      })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: 'Privacy Policy. Version of 21 December 2026. You agreed on 21 December 2026.',
      })
    ).toBeTruthy();
    expect(screen.queryByText(/7 October 2026/)).toBeNull();
  });

  it('opens the version they agreed to, not the one that applies today', async () => {
    serveTexts(mock, [TERMS, PRIVACY], [OLD_TERMS]);
    agreementsServer(mock, { agreed: [agreement(OLD_TERMS, '2026-10-08T10:00:00Z')] });
    show(<PrivacySettingsScreen />);

    fireEvent.press(await screen.findByRole('button', { name: /^Terms of Service/ }));

    expect(await screen.findByText(wordsOf(OLD_TERMS))).toBeTruthy();
  });

  it('calls a draft a draft', async () => {
    agreementsServer(mock, { agreed: [agreement({ ...TERMS, isDraft: true }, '2026-12-22T10:00:00Z')] });
    show(<PrivacySettingsScreen />);

    expect(await screen.findByText('Draft of 20 December 2026. You agreed on 22 December 2026.')).toBeTruthy();
  });

  it('says so when nothing is recorded', async () => {
    agreementsServer(mock, {});
    show(<PrivacySettingsScreen />);

    expect(await screen.findByText(/^Nothing is recorded yet\./)).toBeTruthy();
  });

  it('says when it could not be loaded, and tries again', async () => {
    mock.onGet('/privacy/agreements').reply(500, {});
    show(<PrivacySettingsScreen />);
    expect(await screen.findByText('What you agreed to could not be loaded')).toBeTruthy();

    agreementsServer(mock, {});
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(/^Nothing is recorded yet\./)).toBeTruthy();
  });

  it('says nothing about it when the server keeps no record', async () => {
    mock.onGet('/privacy/agreements').reply(404, {});
    show(<PrivacySettingsScreen />);

    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});

// It opened the settings page of the same subject, which has no policy on it.
it('opens the Privacy Policy from a feature that is locked', () => {
  const card = show(<LockedFeatureCard featureName="Messages" />);

  fireEvent.press(within(card.root).getByRole('button', { name: 'Privacy Policy' }));

  expect(router.push).toHaveBeenCalledWith('/legal/privacy');
});
