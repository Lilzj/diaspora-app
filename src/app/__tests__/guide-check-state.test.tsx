/**
 * How a check on a guide stands is told to its author, in words, and to nobody else — 22 Dec 2026.
 *
 * The chip beside the version history drew the server's own word to every reader: "NONE" on a guide
 * nobody had checked, which is almost every guide, and "PENDING" or "REVOKED" on one whose check was
 * open or had been taken back. A reader is shown a check that stands, and nothing about any other.
 *
 * The real hooks run against the real API client, so these are the words the server's answer draws.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { GuideResponse, GuideTrustMarkResponse, GuideVerificationState } from '@/types/guides';
import GuideReaderScreen from '../guide/[id]';

// It asks the navigator whether the page is in front, and there is no navigator here.
jest.mock('@/components/layout/FocusedStatusBar', () => ({ FocusedStatusBar: () => null }));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const GUIDE_ID = '01a13a4e-b829-79a1-9800-8fe91eed58d1';
const AUTHOR = 'member-author';
const READER = 'member-reader';

const GUIDE: GuideResponse = {
  guideId: GUIDE_ID,
  slug: 'renewing-a-passport-in-abuja',
  title: 'Renewing a passport in Abuja',
  summary: null,
  excerpt: null,
  categoryKey: 'immigration',
  language: 'en',
  translationGroupId: GUIDE_ID,
  status: 'Published',
  visibility: 'Public',
  moderationState: 'Clear',
  isFeatured: false,
  publishedAt: '2026-12-01T09:00:00.000Z',
  firstPublishedAt: '2026-12-01T09:00:00.000Z',
  scheduledPublishAt: null,
  archivedAt: null,
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: null,
  countryCode: 'NG',
  regionName: null,
  cityName: null,
  areaId: null,
  difficulty: 'Beginner',
  readingTimeMinutes: 1,
  estimatedCompletionMinutes: null,
  wordCount: 40,
  currentVersion: 1,
  revision: 2,
  authorId: AUTHOR,
  author: null,
  sections: [],
  tags: [],
  mediaReferences: [],
  providers: [],
  trustMark: { state: 'None', badge: null, reason: null, verifiedAt: null },
  engagement: {
    views: 3,
    uniqueViews: 3,
    helpfulCount: 0,
    notHelpfulCount: 0,
    bookmarkCount: 0,
    shareCount: 0,
    commentCount: 0,
  },
  seo: null,
  viewer: null,
};

/** Everything the page could say about a check that does not stand. */
const ABOUT_A_CHECK = /^(none|pending|revoked|under review|no longer verified)$/i;

let api: MockAdapter;

beforeEach(() => {
  api = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: GUIDE_ID });
});

afterEach(() => {
  api.restore();
  useAuthStore.setState({ user: null });
});

async function openAs(userId: string, state: GuideVerificationState, mark: Partial<GuideTrustMarkResponse> = {}) {
  useAuthStore.setState({ user: { userId } as never });
  api.onGet(`/guides/${GUIDE_ID}`).reply(200, { data: { ...GUIDE, trustMark: { ...GUIDE.trustMark, state, ...mark } } });
  // Three of the page's lists have a shape of their own: the discussion, the reasons for a report, and its promotions.
  api.onGet(`/community/content/guide/${GUIDE_ID}/comments`).reply(200, {
    data: { contentType: 'guide', contentId: GUIDE_ID, comments: [], totalCount: 0, nextCursor: null, hasMore: false },
  });
  api.onGet('/community/reports/reasons').reply(200, { data: [] });
  api.onGet(`/financial/placements/Guide/${GUIDE_ID}`).reply(200, { data: [] });
  api.onAny().reply(200, { data: { items: [] } });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <GuideReaderScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );

  // The card the chip sits in is drawn, so a chip that is not there was left out.
  await screen.findByText('Version Timeline');
}

describe('a reader', () => {
  it.each<GuideVerificationState>(['None', 'Pending', 'Revoked'])(
    'is told a guide is not verified, and nothing about a check that is %s',
    async (state) => {
      await openAs(READER, state);

      expect(screen.getByText('Not verified')).toBeTruthy();
      expect(screen.queryByText(ABOUT_A_CHECK)).toBeNull();
    }
  );
});

describe('the author', () => {
  it.each<[GuideVerificationState, string]>([
    ['Pending', 'Under review'],
    ['Revoked', 'No longer verified'],
  ])('is told in words how a check that is %s stands', async (state, words) => {
    await openAs(AUTHOR, state);

    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.queryByText(state)).toBeNull();
  });

  it('is shown no chip on a guide nobody has checked', async () => {
    await openAs(AUTHOR, 'None');

    expect(screen.queryByText(ABOUT_A_CHECK)).toBeNull();
  });
});

it.each([
  [READER, null, 'Verified'],
  [AUTHOR, null, 'Verified'],
  [READER, 'Expert reviewed', 'Expert reviewed'],
])('a verified guide says so to %s, by its badge (%s) when it has one', async (userId, badge, words) => {
  await openAs(userId, 'Verified', { badge, verifiedAt: '2026-12-10T09:00:00.000Z' });

  expect(screen.getByText(words)).toBeTruthy();
  expect(screen.queryByText('Not verified')).toBeNull();
});
