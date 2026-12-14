// ─────────────────────────────────────────────────────────────────────────────
// A figure at 0 shows no change — visual audit VI-058, Wave 3j, 14 Dec 2026
//
// Every analytics screen draws its tiles through `MetricCard`. For an account
// with nothing this period, each tile read "0" over a red "↓ −100%": a fall to
// nothing is −100% by arithmetic, and the 0 already says it. Alarm as the
// default state, on twelve screens. Creator Studio's tiles have kept this rule
// since Wave 3b (`describeMetricChange`); the analytics module's never did.
//
// A comparison that could not be made keeps its reason ("Nothing to compare
// against"): a reason is not a change, and it is not red.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { describeMetric, metricDeltaView } from '@/lib/analytics/format';
import type { AnalyticsComparison, AnalyticsMetric } from '@/types/analytics';

import { MetricCard } from '../analytics/MetricCards';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** "Views", with a value and a comparison. */
function views(value: number, comparison: AnalyticsComparison | null): AnalyticsMetric {
  return {
    key: 'content.views',
    label: 'Views',
    value: { value, source: 'backend' },
    format: 'count',
    computation: 'server-aggregate',
    higherIsBetter: true,
    comparison,
    freshness: { computedAt: '2026-12-14T09:00:00Z', sourceName: 'Diaspora analytics' },
    privacyClass: 'owner',
  };
}

const FELL_TO_NOTHING: AnalyticsComparison = { basis: 'previousPeriod', changePercent: -1, baselineValue: 12 };
const HALVED: AnalyticsComparison = { basis: 'previousPeriod', changePercent: -0.5, baselineValue: 12 };
const NO_BASELINE: AnalyticsComparison = {
  basis: 'previousPeriod',
  changePercent: null,
  unavailableReason: 'zeroBaseline',
};

function tile(metric: AnalyticsMetric) {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <MetricCard metric={metric} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

// The change is hidden from a screen reader on the tile, because the tile's own
// label says it; so it is looked for among hidden elements too.
const hidden = { includeHiddenElements: true };

describe('a tile at 0', () => {
  it('draws no fall beside it', () => {
    tile(views(0, FELL_TO_NOTHING));

    expect(screen.getByText('0', hidden)).toBeTruthy();
    expect(screen.queryByText('↓', hidden)).toBeNull();
    expect(screen.queryByText(/100\s?%/, hidden)).toBeNull();
  });

  it('says no fall aloud either', () => {
    expect(describeMetric(views(0, FELL_TO_NOTHING))).not.toMatch(/Down|against the comparison period/);
    expect(metricDeltaView(views(0, FELL_TO_NOTHING))).toBeNull();
  });

  it('keeps the reason a comparison could not be made', () => {
    tile(views(0, NO_BASELINE));

    expect(screen.getByText('Nothing to compare against', hidden)).toBeTruthy();
    expect(metricDeltaView(views(0, NO_BASELINE))?.tone).toBe('unknown');
  });
});

describe('a tile that is not 0', () => {
  it('still draws its change', () => {
    tile(views(6, HALVED));

    expect(screen.getByText('↓', hidden)).toBeTruthy();
    expect(screen.getByText(/50\s?%/, hidden)).toBeTruthy();
    expect(describeMetric(views(6, HALVED))).toMatch(/Down 50\s?% against the comparison period/);
  });
});
