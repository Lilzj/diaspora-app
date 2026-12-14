/**
 * Reputation's colours mean something (visual audit VI-050, Wave 3a, 12 Dec 2026).
 *
 * The screen used every status hue at once: the rules in info-blue on a blue
 * panel, penalties red, activity green and progress amber. Colour sat on
 * everything, so it said nothing. Now the rules are neutral and colour is only
 * on signed figures: a gain green and a loss red, each with its sign. Amber is
 * progress's alone (OD-2).
 *
 * XP is not money or points (`XP_IS_NOT_MONEY`), so it does not take the
 * money colour, teal (OD-3).
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import type { WireReputationProfile, WireReputationRule } from '@/types/trust';

const mockRules: WireReputationRule[] = [
  { actionType: 'GuidePublished', label: 'Guides published', dimension: 'contribution', points: 50, isCountryScoped: false },
  { actionType: 'ContentRemoved', label: 'Content removed by moderation', dimension: 'trust', points: -75, isCountryScoped: false },
];

const mockEvents = [
  { eventId: 'e-1', eventType: 'GuidePublished', description: 'Published a guide', points: 25, createdAt: '2026-12-11T10:00:00Z' },
  { eventId: 'e-2', eventType: 'ContentRemoved', description: 'A post was removed', points: -15, createdAt: '2026-12-10T10:00:00Z' },
];

jest.mock('@/hooks/trust', () => ({
  useMyReputation: () => ({ reputation: mockProfile(), isLoading: false, error: null, refresh: jest.fn() }),
  useReputationRules: () => ({ rules: mockRules, isLoading: false, error: null }),
  useMyReputationEvents: () => ({ events: mockEvents, totalCount: 2, isLoading: false, isEmpty: false, error: null }),
}));

jest.mock('@/components/ScrollEndNavigationMenu', () => ({
  ScrollEndScrollView: jest.requireActual('react-native').ScrollView,
}));

// eslint-disable-next-line import/first
import ReputationDashboard from '../profile/reputation';

function mockProfile(): WireReputationProfile {
  return {
    userId: 'member',
    contributionScore: 20,
    verificationScore: 50,
    trustScore: -10,
    combinedScore: 60,
    level: 'Member',
    nextLevel: { name: 'VerifiedResident', minScore: 100, pointsNeeded: 40 },
    guidesPublished: 1,
    guidesApproved: 0,
    updatesPublished: 0,
    updatesVerified: 0,
    commentsWritten: 0,
    guidesUpdated: 0,
    phoneVerified: true,
    emailVerified: false,
    governmentIdVerified: false,
    profilePhotoAdded: false,
    profileCompleted: false,
    providerVerified: false,
    countryVerificationsCount: 1,
    helpfulVotesReceived: 0,
    communityConfirmationsReceived: 0,
    violationCount: 1,
    reportsResolved: 0,
    noViolationStreakDays: 0,
    badges: [],
    levelBenefits: {
      canPublishImmediately: false,
      canModerate: false,
      isFeaturedEligible: false,
      isRewardsEligible: false,
      hasBetaAccess: false,
      hasExclusiveBadge: false,
      searchBoostFactor: 1,
    },
    lastCalculatedAt: '2026-12-12T10:00:00Z',
    levelChangedAt: null,
  };
}

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <ReputationDashboard />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const classOf = (text: string) => String(screen.getByText(text).props.className);

/** Every element drawn with a class matching `pattern`. */
function drawnWith(pattern: RegExp) {
  return screen.UNSAFE_root.findAll(
    (node) => typeof node.type === 'string' && pattern.test(String(node.props.className ?? ''))
  );
}

describe('the reputation screen', () => {
  it('keeps the rules neutral and colours only their signed figures', () => {
    renderScreen();

    expect(classOf('How to earn XP & leveling up')).toContain('text-content-primary');
    expect(classOf('Guides published')).toContain('text-content-secondary');
    expect(classOf('+50 XP')).toContain('text-success-default');

    expect(classOf('What lowers it')).toContain('text-content-primary');
    expect(classOf('Content removed by moderation')).toContain('text-content-secondary');
    expect(classOf('−75 XP')).toContain('text-error-default');
  });

  it('colours the activity by its sign, and the sign is written', () => {
    renderScreen();

    expect(classOf('+25 XP')).toContain('text-success-default');
    expect(classOf('-15 XP')).toContain('text-error-default');
  });

  it('draws no status colour as decoration', () => {
    renderScreen();

    expect(drawnWith(/\b(text|bg|border)-info-/)).toHaveLength(0);
  });

  it('keeps amber for progress: the bar, and its figure in the brand text colour', () => {
    renderScreen();

    const amber = drawnWith(/\b(text|bg|border)-primary-\d+/).map((node) =>
      String(node.props.className).match(/\b(text|bg|border)-primary-\d+/)?.[0]
    );
    expect(amber).toEqual(['bg-primary-500']);
    // The figure was amber, 2.32:1 as a word on white (Wave 4b, VI-005).
    expect(String(screen.getByText('60%').props.className)).toMatch(/\btext-content-brand\b/);
  });
});
