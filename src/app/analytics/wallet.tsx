// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Wallet analytics (Frontend Phase 15, §30 · §68)
//
// **The most connected screen in this phase, and the one where §5 earns its
// keep.**
//
// Every figure here is computed from B15's real ledger — the member's own
// statement, which the wallet screens already read. That makes each one
// `backend`-sourced and `client-derived`: the records are the platform's, the
// arithmetic is this device's, and a member is entitled to know both. A single
// "simulated / not simulated" marker could not express that, and either answer
// would have been a lie.
//
// ── Three rules, inherited rather than reimplemented ─────────────────────────
//
//   **No currency is summed with another.** A member holding GBP and NGN gets
//   two sections. The platform does not convert, so a single total would need an
//   exchange rate this client has no authority to pick — and `lib/money.ts`
//   refuses to add mismatched currencies, which is what makes the rule hold
//   rather than merely being stated here.
//
//   **The arithmetic is minor-unit integer arithmetic**, through the existing
//   money module. §68 forbids recreating financial calculations and the nearest
//   thing to recreating one is redoing it in floating point.
//
//   **A truncated period says so.** The client reads at most eight ledger pages
//   — §51 — and where that stops short of the range, the screen says the figures
//   cover only the most recent entries rather than presenting a partial total as
//   a total. That cap is the whole substance of FRONTEND-PHASE15-GAP-018.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/design-system';
import { usePricing } from '@/providers/pricing-provider';
import { usePrimaryWallet } from '@/hooks/financial';
import { useAnalyticsAccess, useAnalyticsControls, useWalletAnalytics } from '@/hooks/analytics';
import { describeTimezone } from '@/lib/analytics/time-range';
import { FinancialErrorView } from '@/components/financial';
import { ListState } from '@/components/ListState';
import {
  AnalyticsScreen,
  AnalyticsSection,
  MetricGrid,
  RangePicker,
  useMetricDefinitionSheet,
} from '@/components/analytics';
import type { AnalyticsSubject } from '@/types/analytics';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';

export default function WalletAnalyticsScreen() {
  const { tokens } = useTheme();
  const pricing = usePricing();
  const definitionSheet = useMetricDefinitionSheet();

  const { wallet, isLoading: walletLoading, error: walletError, refetch: refetchWallet } = usePrimaryWallet();

  const subject = useMemo<AnalyticsSubject>(() => ({ type: 'creator', id: null }), []);
  const access = useAnalyticsAccess(subject);

  const controls = useAnalyticsControls({
    initialPreset: 'last30d',
    initialComparison: 'none',
    reportingTimezone: access.access.reportingTimezone,
  });

  const walletAnalytics = useWalletAnalytics(wallet?.walletId, controls.range);

  // One section per currency the member actually transacted in. Never assumed,
  // never defaulted — §57.
  const sections = useMemo(
    () =>
      walletAnalytics.currencies.map((currency) => ({
        currency,
        metrics: walletAnalytics.metricsFor(currency),
      })),
    [walletAnalytics]
  );

  const dataset = useMemo(
    () =>
      walletAnalytics.aggregate
        ? {
            subject,
            range: controls.range,
            comparison: 'none' as const,
            // LIVE, and correctly so: these are real records read a moment ago.
            // Marking a real figure as development data would teach a reviewer
            // that the marker is noise.
            status: 'LIVE' as const,
            metrics: sections.flatMap((section) => section.metrics),
            series: [],
            breakdowns: [],
            funnels: [],
            retention: null,
            leaderboards: [],
            insights: [],
            freshness: {
              computedAt: new Date().toISOString(),
              sourceName: 'Your Diaspora wallet',
              methodology: `Added up on this device from ${walletAnalytics.aggregate.entriesRead} of your own statement entries.`,
              limitations: walletAnalytics.isTruncated
                ? [
                    'This period has more entries than can be added up on your phone, so the figures cover only the most recent ones.',
                  ]
                : undefined,
            },
            unavailableMetrics: [],
            gapKey: null,
          }
        : null,
    [walletAnalytics.aggregate, walletAnalytics.isTruncated, sections, subject, controls.range]
  );

  return (
    <AnalyticsScreen
      title="Your money"
      subtitle="From your own statement"
      dataset={dataset}
      load={{
        isLoading: walletLoading || walletAnalytics.isLoading,
        error: walletAnalytics.isError ? walletAnalytics.error : null,
        onRetry: walletAnalytics.refetch,
        onRefresh: walletAnalytics.refetch,
      }}
      timezoneNote={describeTimezone(controls.range)}
      sticky={
        <RangePicker
          range={controls.range}
          preset={controls.preset}
          access={access.access}
          onChangePreset={controls.setPreset}
          onChangeCustom={controls.setCustomRange}
          locale={pricing.locale}
        />
      }
    >
      {/* The shell draws the loading and the statement read's failure. What it
          does not watch is the wallets read: a failure there used to read as
          "You do not have a wallet yet". */}
      <ListState
        error={walletError && !wallet ? <FinancialErrorView error={walletError} onRetry={refetchWallet} /> : null}
        isEmpty={sections.length === 0}
        empty={
          wallet
            ? {
                icon: 'pulse-outline',
                title: 'Nothing moved in this period',
                message: 'Your wallet had no entries between these dates. Try a longer period.',
                testID: 'analytics-empty-no-activity',
              }
            : {
                icon: 'document-outline',
                title: 'You do not have a wallet yet',
                message: 'Once you have one, what comes in and goes out will be summarised here.',
                action: { label: 'Open your wallet', onPress: () => router.push('/wallet') },
                testID: 'analytics-empty-no-data',
              }
        }
      >
        {sections.map((section) => (
          <AnalyticsSection
            key={section.currency}
            title={section.currency}
            subtitle={
              sections.length > 1
                ? 'Diaspora does not convert between currencies, so each is shown on its own.'
                : undefined
            }
          >
            <MetricGrid
              metrics={section.metrics}
              locale={pricing.locale}
              onPressMetric={definitionSheet.open}
            />
          </AnalyticsSection>
        ))}
      </ListState>

      {walletAnalytics.isTruncated ? (
        <Notice
          tone="warning"
          className="mb-6"
          actions={[{ label: 'Open your full statement', onPress: () => router.push('/wallet/statement') }]}
        >
          This period has more entries than your phone will add up in one go, so the figures
          above cover only the most recent ones.
        </Notice>
      ) : null}

      {sections.length > 0 ? (
        <AnalyticsSection title="Where these come from">
          <Card
            accessible
            accessibilityRole="text"
            accessibilityLabel="These figures are added up on this device from your real Diaspora statement. Diaspora holds the records; your phone does the arithmetic. Nothing here is estimated or simulated."
          >
            <Text
              style={{ color: tokens.color.text.secondary }}
              className="text-[12px] font-semibold leading-relaxed"
            >
              These are added up on this device from your real Diaspora statement. Diaspora holds
              the records; your phone does the arithmetic. Nothing here is estimated or made up.
            </Text>
          </Card>
        </AnalyticsSection>
      ) : null}

      {definitionSheet.sheet}
    </AnalyticsScreen>
  );
}
