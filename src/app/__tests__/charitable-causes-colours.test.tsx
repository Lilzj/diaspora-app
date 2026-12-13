/**
 * Charitable Causes opens on a quiet introduction, not an amber banner
 * (visual audit VI-066 and VI-060, Wave 3e, 13 Dec 2026).
 *
 * The page opened on a solid amber banner with white text (2.32:1), the
 * largest decorative amber the audit found. Each cause wrote the kinds of help
 * it takes in amber, and a member's cause carried an amber Message button, so a
 * list of them was amber once per card. Amber is for one primary action (OD-2):
 * the introduction is a muted strip now, the kinds of help are neutral labels,
 * as the cause's own sheet wrote them, and Message is outlined like Call.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import type { DonationCause } from '@/types/financial';

const mockCauses: DonationCause[] = [
  {
    causeId: 'cause-member',
    code: 'school-fees',
    title: 'School fees for the Joseph children',
    description: 'Fees and uniforms for two children starting school in January.',
    beneficiaryType: 'Member',
    beneficiaryId: 'member-2',
    organizerName: 'Grace Joseph',
    urgency: 'High',
    acceptedKinds: ['Monetary', 'Goods'],
    supporterCount: 4,
    isVerified: false,
    isActive: true,
    locationLabel: 'Rose Hill',
    contactPhone: '+23057000000',
  },
  {
    causeId: 'cause-org',
    code: 'winter-coats',
    title: 'Winter coats for new arrivals',
    description: 'Coats for families arriving this winter.',
    beneficiaryType: 'Organization',
    organizerName: 'Port Louis Welcome Centre',
    urgency: 'Ongoing',
    acceptedKinds: ['Goods', 'VolunteerService'],
    supporterCount: 12,
    isVerified: true,
    isActive: true,
    locationLabel: 'Port Louis',
  },
];

jest.mock('@/hooks/financial', () => ({
  useDonationCauses: () => ({ data: mockCauses, isLoading: false, isError: false, error: null, refetch: jest.fn() }),
}));

jest.mock('@/lib/transport/conversation-hub', () => ({
  ConversationHub: { openOrCreateConversation: jest.fn() },
}));

jest.mock('@/components/ScrollEndNavigationMenu', () => ({
  ScrollEndScrollView: jest.requireActual('react-native').ScrollView,
}));

// eslint-disable-next-line import/first
import DonationCausesScreen from '../marketplace/donation-causes';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <DonationCausesScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Every element drawn with a class matching `pattern`. */
function drawnWith(pattern: RegExp) {
  return screen.UNSAFE_root.findAll(
    (node) => typeof node.type === 'string' && pattern.test(String(node.props.className ?? ''))
  );
}

/** The classes of an element and of everything it sits inside. */
function classesAround(node: { props: { className?: unknown }; parent: unknown } | null): string[] {
  const classes: string[] = [];
  for (let at = node; at; at = at.parent as typeof node) classes.push(String(at.props.className ?? ''));
  return classes;
}

describe('Charitable Causes', () => {
  it('opens on a quiet introduction, not a solid amber banner', () => {
    renderScreen();

    const title = screen.getByText('Support a Community Cause');
    expect(String(title.props.className)).toContain('text-content-primary');
    const around = classesAround(title);
    expect(around.some((classes) => classes.includes('bg-surface-muted'))).toBe(true);
    expect(around.join(' ')).not.toMatch(/\bbg-primary-\d+/);
  });

  it('writes the kinds of help a cause takes as neutral labels, as its sheet does', () => {
    renderScreen();

    // Both causes take goods. A filter chip writes the same words, in its own
    // secondary ink, so the two labels are the muted ones.
    const labels = screen.getAllByText('Goods / Items').map((label) => String(label.props.className));
    expect(labels.filter((classes) => classes.includes('text-content-muted'))).toHaveLength(2);
    expect(labels.join(' ')).not.toMatch(/\btext-primary-\d+/);
  });

  it('outlines a member’s Message button like Call, and draws no amber', () => {
    renderScreen();

    expect(screen.getByText('Message')).toBeTruthy();
    expect(screen.getByText('Call')).toBeTruthy();
    expect(drawnWith(/\b(text|bg|border)-primary-\d+/)).toHaveLength(0);
  });
});
