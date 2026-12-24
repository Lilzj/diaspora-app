/**
 * Community Life cards and the screen shell — Frontend Phase 12
 *
 * The cards are where a member meets a figure, so these tests assert what a
 * screen reader is told about one — and, for a campaign card, that a real B15
 * total and a simulated one are marked differently on the same component.
 *
 * The shell tests assert the two refusals it exists to make impossible to
 * forget: a release build that cannot reach a gap, and a member the platform
 * ladder does not permit.
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/design-system';
import { schemeColours } from '@/design-system/tokens';
import { STATUS_TEXT } from '@/components/StatusPill';
import {
  CampaignCard,
  Card,
  CommunityScreen,
  MembershipCard,
  MembershipProgrammeCard,
  MembershipTierCard,
  OccurrenceRow,
  OpportunityCard,
  PollCard,
  RecommendationCard,
  SeriesCard,
  readableDate,
} from '..';
import { money } from '@/mocks/financial-data';
import {
  MOCK_CAMPAIGNS_SEED,
  MOCK_MEMBERSHIPS,
  MOCK_OPPORTUNITIES,
  MOCK_POLLS,
  MOCK_PROGRAMMES,
  MOCK_RECOMMENDATIONS,
  MOCK_SERIES,
} from '@/mocks/community-gap-data';
import type { EventOccurrence, FundraisingCampaign } from '@/types/community-advanced';

/**
 * Fixed safe-area metrics.
 *
 * `<CommunityScreen>` reads `useSafeAreaInsets()` to keep its footer clear of
 * the home indicator. Without a provider that throws, so the metrics are
 * supplied rather than the hook being mocked — mocking it would stop the test
 * noticing if the shell started ignoring the inset.
 */
const METRICS: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

/**
 * A query client, because a card resolves its own cover image.
 *
 * `CommunityCover` reads the campaign's B5 media reference through
 * `useMediaAsset`. A card is otherwise presentational, and this is the one thing
 * it fetches; the alternative was every screen resolving N references before
 * rendering a list.
 *
 * Retries off, so an unresolvable reference in a fixture fails fast instead of
 * holding the test open.
 */
function renderWithTheme(node: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>{node}</ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

describe('readableDate', () => {
  it('turns a date into something a member can read', () => {
    expect(readableDate('2026-07-13')).toMatch(/13/);
    expect(readableDate('2026-07-13T18:30:00.000Z')).toMatch(/13/);
  });

  it('returns an empty string rather than "Invalid Date"', () => {
    expect(readableDate(null)).toBe('');
    expect(readableDate(undefined)).toBe('');
  });

  it('passes an unparseable value through rather than mangling it', () => {
    expect(readableDate('not a date')).toBe('not a date');
  });
});

describe('MembershipProgrammeCard', () => {
  it('speaks the programme as a sentence', () => {
    renderWithTheme(
      <MembershipProgrammeCard programme={MOCK_PROGRAMMES[0]} onPress={() => {}} />
    );

    expect(
      screen.getByLabelText(/Nigerian Community Association UK.*Associations.*members/s)
    ).toBeTruthy();
  });

  it('says a free programme is free rather than showing £0.00', () => {
    // §6: the absence of a price is the meaning, not a zero.
    renderWithTheme(
      <MembershipProgrammeCard programme={MOCK_PROGRAMMES[1]} onPress={() => {}} />
    );
    expect(screen.getByText('Free to join')).toBeTruthy();
  });

  it('opens on press', () => {
    const onPress = jest.fn();
    renderWithTheme(<MembershipProgrammeCard programme={MOCK_PROGRAMMES[0]} onPress={onPress} />);

    fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('MembershipTierCard', () => {
  const tier = MOCK_PROGRAMMES[0].tiers[0];
  const fullTier = MOCK_PROGRAMMES[0].tiers[2];
  const ineligibleTier = MOCK_PROGRAMMES[0].tiers[1];

  it('is a radio, so a reader hears it is one of a set', () => {
    renderWithTheme(<MembershipTierCard tier={tier} isSelected={false} onSelect={() => {}} />);
    expect(screen.getByRole('radio')).toBeTruthy();
  });

  it('reports selection', () => {
    renderWithTheme(<MembershipTierCard tier={tier} isSelected onSelect={() => {}} />);
    expect(screen.getByRole('radio').props.accessibilityState.checked).toBe(true);
  });

  it('disables a full tier and says why', () => {
    renderWithTheme(<MembershipTierCard tier={fullTier} isSelected={false} onSelect={() => {}} />);

    expect(screen.getByRole('radio').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText('This tier is full.')).toBeTruthy();
  });

  it('disables a tier whose requirements are unmet and names them', () => {
    renderWithTheme(
      <MembershipTierCard tier={ineligibleTier} isSelected={false} onSelect={() => {}} />
    );

    expect(screen.getByRole('radio').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText(/Proof of student enrolment/)).toBeTruthy();
  });

  it('does not fire for a tier nobody can join', () => {
    const onSelect = jest.fn();
    renderWithTheme(<MembershipTierCard tier={fullTier} isSelected={false} onSelect={onSelect} />);

    fireEvent.press(screen.getByRole('radio'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('marks a benefit that is advertised but not live', () => {
    renderWithTheme(<MembershipTierCard tier={fullTier} isSelected={false} onSelect={() => {}} />);
    // The Patron tier's scholarship nomination is `isActive: false` in the seed.
    expect(screen.getByText(/coming soon/)).toBeTruthy();
  });
});

describe('MembershipCard', () => {
  it('speaks the state and what it means', () => {
    renderWithTheme(<MembershipCard membership={MOCK_MEMBERSHIPS[1]} onPress={() => {}} />);
    expect(screen.getByLabelText(/Renewal due.*needs renewing/s)).toBeTruthy();
  });
});

describe('CampaignCard', () => {
  const realCampaign: FundraisingCampaign = {
    ...MOCK_CAMPAIGNS_SEED[0],
    progress: {
      ...MOCK_CAMPAIGNS_SEED[0].progress,
      target: { value: money(400000, 'GBP'), source: 'backend' },
      raised: { value: money(215000, 'GBP'), source: 'backend' },
      percentage: { value: 54, source: 'backend' },
      supporterCount: { value: 67, source: 'backend' },
    },
  };

  it('speaks the money as a sentence a reader can follow', () => {
    renderWithTheme(<CampaignCard campaign={realCampaign} onPress={() => {}} />);
    // The figures as the card writes them (VI-052): "£2,150.00", where the label
    // used to say "£2,150" over a card that read "£2,150.00".
    expect(
      screen.getByLabelText(/£2,150\.00 of £4,000\.00 raised, 54 per cent\. 67 supporters/s)
    ).toBeTruthy();
  });

  it('marks a real B15 total as live rather than simulated', () => {
    renderWithTheme(<CampaignCard campaign={realCampaign} onPress={() => {}} />);
    expect(screen.getByLabelText(/Live from Diaspora giving/i)).toBeTruthy();
    expect(screen.queryByLabelText(/Simulated total.*not from the Diaspora backend/i)).toBeNull();
  });

  it('marks a simulated total as simulated on the same component', () => {
    // The property that makes §17 hold: the *same* card renders both honestly.
    renderWithTheme(<CampaignCard campaign={MOCK_CAMPAIGNS_SEED[3]} onPress={() => {}} />);
    expect(screen.getByLabelText(/Simulated total.*not from the Diaspora backend/i)).toBeTruthy();
  });

  it('exposes the progress bar with the figure a reader needs', () => {
    renderWithTheme(<CampaignCard campaign={realCampaign} onPress={() => {}} />);
    const bar = screen.getByRole('progressbar');
    expect(bar.props.accessibilityValue.now).toBe(54);
  });
});

describe('SeriesCard and OccurrenceRow', () => {
  it('says a series is a repeating event, not a single date', () => {
    renderWithTheme(<SeriesCard series={MOCK_SERIES[0]} onPress={() => {}} />);
    expect(screen.getByText('Series')).toBeTruthy();
    expect(screen.getByLabelText(/Every Tuesday/)).toBeTruthy();
  });

  it('says how full an occurrence is, using the server’s decision', () => {
    const occurrence: EventOccurrence = {
      occurrenceId: 'occ-1',
      seriesId: 'ser-1',
      title: 'Bible study',
      startsAt: '2026-07-21T17:30:00Z',
      date: '2026-07-21',
      time: '18:30',
      endTime: '20:00',
      timezone: 'BST',
      location: { cityName: 'London', areaName: 'Peckham', addressLine: '88 Queens Road' },
      status: 'Scheduled',
      originalDate: null,
      cancellationReason: null,
      capacity: 20,
      registeredCount: 6,
      isFull: false,
      myRegistration: 'NotRegistered',
      isNext: true,
    };

    renderWithTheme(<OccurrenceRow occurrence={occurrence} onPress={() => {}} />);
    expect(screen.getByLabelText(/6 of 20 places taken/)).toBeTruthy();
  });

  it('says a rescheduled occurrence moved, and from when', () => {
    const moved: EventOccurrence = {
      occurrenceId: 'occ-2',
      seriesId: 'ser-1',
      title: 'Bible study',
      startsAt: '2026-08-04T17:30:00Z',
      date: '2026-08-04',
      time: '18:30',
      endTime: '20:00',
      timezone: 'BST',
      location: { cityName: 'London', areaName: 'Peckham', addressLine: '88 Queens Road' },
      status: 'Rescheduled',
      originalDate: '2026-07-28',
      cancellationReason: null,
      capacity: null,
      registeredCount: 4,
      isFull: false,
      myRegistration: 'NotRegistered',
      isNext: false,
    };

    renderWithTheme(<OccurrenceRow occurrence={moved} onPress={() => {}} />);
    expect(screen.getByLabelText(/Moved from 28 July 2026\./)).toBeTruthy();

    // With a new time on the same day, the day would say that nothing has changed.
    const later = { ...moved, originalDate: null, originalTime: '17:00' };
    renderWithTheme(<OccurrenceRow occurrence={later} onPress={() => {}} />);
    expect(screen.getByLabelText(/Moved from 17:00\./)).toBeTruthy();
    expect(screen.getByText('Moved from 17:00')).toBeTruthy();

    // And one that only ends at another time was not moved from anywhere.
    renderWithTheme(<OccurrenceRow occurrence={{ ...later, originalTime: null }} onPress={() => {}} />);
    expect(screen.getByLabelText(/Rescheduled\. 4 registered\./)).toBeTruthy();
    expect(screen.queryByLabelText(/Moved from/)).toBeNull();
    expect(screen.queryByText(/Moved from/)).toBeNull();
  });
});

describe('OpportunityCard', () => {
  it('says how many places are left', () => {
    renderWithTheme(<OpportunityCard opportunity={MOCK_OPPORTUNITIES[0]} onPress={() => {}} />);
    // The card's own sentence: since Wave 3c the places are a StatusPill too, with a label of its own.
    expect(screen.getByLabelText(/\. 2 places left\./)).toBeTruthy();
  });

  it('says an opportunity is full rather than showing a count nobody can use', () => {
    renderWithTheme(<OpportunityCard opportunity={MOCK_OPPORTUNITIES[2]} onPress={() => {}} />);
    expect(screen.getByLabelText(/\. Full\./)).toBeTruthy();
  });

  it('surfaces the member’s own application state', () => {
    renderWithTheme(<OpportunityCard opportunity={MOCK_OPPORTUNITIES[1]} onPress={() => {}} />);
    expect(screen.getByLabelText(/Your application: Pending/)).toBeTruthy();
  });
});

describe('PollCard', () => {
  it('says how people answer and how many have', () => {
    renderWithTheme(<PollCard poll={MOCK_POLLS[0]} onPress={() => {}} />);
    expect(screen.getByLabelText(/Choose one\. 87 responses so far/)).toBeTruthy();
  });

  it('says a multiple-choice poll takes several', () => {
    renderWithTheme(<PollCard poll={MOCK_POLLS[1]} onPress={() => {}} />);
    expect(screen.getByLabelText(/Choose up to 2/)).toBeTruthy();
  });

  it('says the member has already voted', () => {
    renderWithTheme(<PollCard poll={MOCK_POLLS[1]} onPress={() => {}} />);
    expect(screen.getByLabelText(/You have voted/)).toBeTruthy();
  });

  it('marks an anonymous poll', () => {
    renderWithTheme(<PollCard poll={MOCK_POLLS[1]} onPress={() => {}} />);
    expect(screen.getByText('Anonymous')).toBeTruthy();
  });
});

describe('RecommendationCard', () => {
  it('prints the server’s reason verbatim rather than composing one', () => {
    renderWithTheme(
      <RecommendationCard recommendation={MOCK_RECOMMENDATIONS[0]} onPress={() => {}} />
    );
    expect(screen.getByText('You have saved four events hosted by this association')).toBeTruthy();
  });

  it('offers a dismissal that reaches the server', () => {
    const onDismiss = jest.fn();
    renderWithTheme(
      <RecommendationCard
        recommendation={MOCK_RECOMMENDATIONS[0]}
        onPress={() => {}}
        onDismiss={onDismiss}
      />
    );

    fireEvent.press(screen.getByLabelText(/Dismiss the suggestion/));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// The shell — the two refusals it exists to make impossible to forget
// ═════════════════════════════════════════════════════════════════════════════

describe('CommunityScreen', () => {
  it('renders its content in the ordinary case', () => {
    renderWithTheme(
      <CommunityScreen title="Community Life">
        <Text>Body</Text>
      </CommunityScreen>
    );

    expect(screen.getByRole('header', { name: 'Community Life' })).toBeTruthy();
    expect(screen.getByText('Body')).toBeTruthy();
  });

  it('puts the gap notice above the content it describes', () => {
    renderWithTheme(
      <CommunityScreen title="Membership" availability={{ gapKey: 'eventRegistration' }}>
        <Text>Body</Text>
      </CommunityScreen>
    );

    expect(screen.getByText(/Not available yet|Preview · not connected/)).toBeTruthy();
    // VI-069: the notice says what is missing; its code stays in the register.
    expect(screen.queryByText(/COMMUNITY-LIFE-GAP-005/)).toBeNull();
    expect(screen.getByText('Body')).toBeTruthy();
  });

  it('replaces the content with a statement when the build cannot reach the data', () => {
    // The release-build case. Not an error, and not a spinner that never
    // resolves — a screen that says the capability does not exist yet.
    renderWithTheme(
      <CommunityScreen title="Membership" availability={{ gapKey: 'eventRegistration', isEnabled: false }}>
        <Text>Body</Text>
      </CommunityScreen>
    );

    expect(screen.queryByText('Body')).toBeNull();
    expect(screen.getByText(/Event registration, capacity and attendance/)).toBeTruthy();
  });

  it('replaces the content with an explanation when the member is refused', () => {
    renderWithTheme(
      <CommunityScreen
        title="Donate"
        availability={{
          refusal: {
            allowed: false,
            reason: 'restricted',
            message: 'Your account is restricted.',
            action: 'appeal',
          },
        }}
      >
        <Text>Body</Text>
      </CommunityScreen>
    );

    expect(screen.queryByText('Body')).toBeNull();
    expect(screen.getByText(/Your account is restricted/)).toBeTruthy();
  });

  it('shows a loading state instead of the content, keeping the header', () => {
    renderWithTheme(
      <CommunityScreen title="Polls" load={{ isLoading: true }}>
        <Text>Body</Text>
      </CommunityScreen>
    );

    expect(screen.queryByText('Body')).toBeNull();
    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Polls' })).toBeTruthy();
  });

  it('renders a footer outside the scroll view so an action stays reachable', () => {
    renderWithTheme(
      <CommunityScreen title="Donate" footer={<Text>Give £25</Text>}>
        <Text>Body</Text>
      </CommunityScreen>
    );

    expect(screen.getByText('Give £25')).toBeTruthy();
    expect(screen.getByText('Body')).toBeTruthy();
  });
});

/**
 * A pressable `Card` is two elements: the `Pressable` a parent's layout sees,
 * and the `View` that draws the surface. The caller passes one `style`, and
 * which element each property lands on decides whether the card has a size at
 * all.
 *
 * This was reported from a screenshot of the community-life hub: a two-column
 * grid of `width: '48%'` tiles rendered as slivers, every label wrapping one
 * character per line down the screen. The width was going to the inner View
 * while the `Pressable` around it stayed sized to its content, so the
 * percentage resolved against a box that was itself waiting on the content to
 * decide.
 *
 * Fixed widths hid the bug — a 240-wide inner View makes a content-sized
 * wrapper 240 wide, so the number reached the parent by a route that happened
 * to agree. Only a percentage exposes it, which is why one screen looked
 * broken and the others did not.
 */
describe('Card — layout style reaches the element the parent lays out', () => {
  function styleOf(node: { props: { style?: unknown } }) {
    return Object.assign({}, ...[node.props.style].flat(Infinity).filter(Boolean));
  }

  /** Whether an element draws the card: its corners and edge are its own classes. */
  function drawsTheCard(node: { props: { className?: unknown } }) {
    const cls = String(node.props.className ?? '');
    return /(^|\s)rounded-lg(\s|$)/.test(cls) && /(^|\s)border-line(\s|$)/.test(cls);
  }

  /*
   * Since Wave 2g the card is the shared `Card`, and it is one element: a
   * pressable card is a single `Pressable` that draws the surface and takes the
   * layout, with a plain style. Until then the card was two, a `Pressable` around
   * a View that drew the surface. Its layout went to the inner View, then to the
   * `Pressable` through a style function, which on device never arrived (visual
   * audit VI-090), then to a wrapping View. With one element there is no second
   * box for a width or a margin to land on by mistake.
   */
  it('puts a percentage width on the card itself, the element the parent lays out', () => {
    renderWithTheme(
      <Card onPress={() => {}} accessibilityLabel="Tile" style={{ width: '48%' }}>
        <Text>Membership</Text>
      </Card>
    );

    const tile = screen.getByLabelText('Tile');
    expect(drawsTheCard(tile)).toBe(true);
    expect(styleOf(tile).width).toBe('48%');
  });

  it('keeps margins outside the card, on the element whose edge they sit outside', () => {
    renderWithTheme(
      <Card onPress={() => {}} accessibilityLabel="Tile" style={{ marginBottom: 12 }}>
        <Text>Events</Text>
      </Card>
    );

    // A margin is outside its own element's border; on an inner box it would be
    // padding wearing the wrong name, a gap inside the card.
    const tile = screen.getByLabelText('Tile');
    expect(drawsTheCard(tile)).toBe(true);
    expect(styleOf(tile).marginBottom).toBe(12);
  });

  it('gives the pressable a plain style rather than a function', () => {
    renderWithTheme(
      <Card onPress={() => {}} accessibilityLabel="Tile" style={{ width: '48%' }}>
        <Text>Going to</Text>
      </Card>
    );

    expect(typeof screen.getByLabelText('Tile').props.style).not.toBe('function');
  });

  it('keeps surface properties with the layout, on the one element', () => {
    renderWithTheme(
      <Card onPress={() => {}} accessibilityLabel="Tile" style={{ opacity: 0.6, width: 240 }}>
        <Text>Recurring</Text>
      </Card>
    );

    const tile = styleOf(screen.getByLabelText('Tile'));
    expect(tile.width).toBe(240);
    expect(tile.opacity).toBe(0.6);
  });

  it('applies layout directly when there is nothing to press', () => {
    renderWithTheme(
      <Card style={{ width: '48%' }}>
        <Text>Polls</Text>
      </Card>
    );

    // Located by the card it draws rather than by walking up from the text:
    // `.parent` is whatever the renderer happened to nest.
    const card = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string' && drawsTheCard(n));
    expect(card).toHaveLength(1);
    expect(styleOf(card[0]).width).toBe('48%');
  });
});

/**
 * Colour that means one thing (visual audit, Wave 3c, 12 Dec 2026).
 *
 * Community Life coloured labels, prices and states with whatever was to hand:
 * amber categories, a success-green "Free", teal "Series" words, and a "Full" tag
 * drawn by hand on the status surfaces. A state is a StatusPill, and a label is
 * neutral. A price was money's teal until the owner's decision of 14 Dec: teal is
 * for a headline figure, a balance or a points total, and a price on a card is ink
 * (VI-076).
 */
describe('community card colours', () => {
  const colourOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style)?.color;

  it('draws a price, a free one included, in ink', () => {
    renderWithTheme(<MembershipProgrammeCard programme={MOCK_PROGRAMMES[1]} onPress={() => {}} />);
    expect(colourOf('Free to join')).toBe(schemeColours.light['content-primary']);
    expect(colourOf('Free to join')).not.toBe(schemeColours.light.money);
  });

  it('draws a volunteer opening\'s places as a state: warning when full, positive when open', () => {
    const open = MOCK_OPPORTUNITIES.find((opportunity) => !opportunity.isFull)!;
    renderWithTheme(<OpportunityCard opportunity={{ ...open, isFull: true }} onPress={() => {}} />);
    expect(screen.getByText('Full').props.className).toContain(STATUS_TEXT.warning);
  });

  it('labels a series in a neutral pill, not money\'s teal', () => {
    renderWithTheme(<SeriesCard series={MOCK_SERIES[0]} onPress={() => {}} />);
    expect(screen.getByText('Series').props.className).toContain(STATUS_TEXT.neutral);
  });
});
