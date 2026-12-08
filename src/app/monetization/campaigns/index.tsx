// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Advertising dashboard (Frontend Phase 6)
//
// ⚠ THE WHOLE ADVERTISING SURFACE IS SIMULATED. MON-GAP-001. ⚠
//
// §13's advertising dashboard. There is no campaign aggregate in the certified
// backend — `Campaign` is a product *category* and nothing else — so every
// campaign here, its status, its spend and its performance come from the
// development adapter under `/monetization-gap/v0`.
//
// The screen is built in full anyway, because the flow is the deliverable: when
// a backend phase implements campaigns, this screen swaps one import and the
// notice disappears.
//
// In a release build `areMonetizationGapsEnabled()` is false, the queries never
// run, and this renders the honest "not available yet" state rather than an
// empty dashboard that looks like a member with no campaigns.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListState } from '@/components/ListState';
import { fixedColours, useTheme } from '@/design-system';
import { FinancialErrorInline } from '@/components/financial';
import {
  CampaignRow,
  MonetizationEmpty,
  MonetizationGapNotice,
  MonetizationSection,
} from '@/components/monetization';
import { useCampaigns, usePerformanceSummary } from '@/hooks/monetization-gaps';
import { usePricing } from '@/providers/pricing-provider';
import { useRefreshControl } from '@/hooks/usePullToRefresh';

type Bucket = 'all' | 'live' | 'review' | 'finished';

const BUCKETS: { key: Bucket; label: string; statuses: string[] }[] = [
  { key: 'all', label: 'All', statuses: [] },
  { key: 'live', label: 'Running', statuses: ['Active', 'Scheduled', 'Approved', 'Paused'] },
  {
    key: 'review',
    label: 'Waiting',
    statuses: ['Draft', 'PendingPayment', 'Submitted', 'UnderReview'],
  },
  { key: 'finished', label: 'Finished', statuses: ['Completed', 'Cancelled', 'Rejected', 'Failed'] },
];

export default function CampaignsScreen() {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const pricing = usePricing();

  const [bucket, setBucket] = useState<Bucket>('all');
  const { campaigns, isLoading, isError, error, refetch, isEnabled } = useCampaigns();
  const performance = usePerformanceSummary();

  const filtered = useMemo(() => {
    const spec = BUCKETS.find((entry) => entry.key === bucket);
    if (!spec || spec.statuses.length === 0) return campaigns;
    return campaigns.filter((campaign) => spec.statuses.includes(String(campaign.status)));
  }, [campaigns, bucket]);

  // A release build cannot reach the adapter at all. Saying so is the whole
  // point of the switch — an empty dashboard would read as "you have no
  // campaigns", which is a different and false statement.
  // Above the early return below, and it has to stay there. A hook after a
  // conditional return runs on some renders and not others, and React aborts
  // the tree with "Rendered more hooks than during the previous render" the
  // moment the condition flips. The same shape crashed the wallet on a cold
  // start; nothing in tsc or the test suite sees it.
  const refreshControl = useRefreshControl(refetch);

  // ── Why this asks the register, not the build ───────────────────────────────
  //
  // `isEnabled` used to mean "are simulated features on?". That was right while
  // advertising was simulated — a release build cannot reach the adapter, and an
  // empty list would have read as "you have no campaigns", which was false.
  //
  // It became wrong the day B16 shipped. The hooks call the real backend now, so
  // a release build served by 18 live routes still rendered this branch and told
  // members advertising was not open. It now follows `backendStatus` in the
  // register, so this only renders while the gap is genuinely unserved.
  if (!isEnabled) {
    return (
      <Shell>
        <ScrollEndScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32 }}>
          <MonetizationGapNotice gapKey="campaigns" />
          <View className="mt-5">
            <MonetizationEmpty
              icon="albums-outline"
              title="Advertising is not open yet"
              message="Diaspora cannot run advertising campaigns yet. In the meantime you can promote an individual listing, job, property or event, which does work today."
              action={{
                label: 'Promote something instead',
                onPress: () => router.push('/monetization/promote'),
              }}
            />
          </View>
        </ScrollEndScrollView>
      </Shell>
    );
  }

  return (
    <Shell>
      <ScrollEndScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32 }}
        refreshControl={refreshControl}
      >
        <MonetizationGapNotice gapKey="campaigns" />

        {/* The rollup. Counted by B16 — impressions, clicks and conversions come
            from `financial_ad_performance_days`, not from this client. */}
        {performance.summary ? (
          <View className="mt-5">
            <View
              accessible
              accessibilityRole="text"
              accessibilityLabel={`Across your campaigns: shown ${performance.summary.totalImpressions.toLocaleString()} times, tapped ${performance.summary.totalClicks.toLocaleString()} times, ${performance.summary.totalConversions.toLocaleString()} results, ${pricing.describe(
                performance.summary.totalSpend
              )} spent.`}
              style={{ backgroundColor: tokens.color.surface.card, borderColor: tokens.color.border.default }}
              className="rounded-2xl border p-4"
            >
              <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                {[
                  { label: 'Shown', value: performance.summary.totalImpressions.toLocaleString() },
                  { label: 'Tapped', value: performance.summary.totalClicks.toLocaleString() },
                  { label: 'Results', value: performance.summary.totalConversions.toLocaleString() },
                  { label: 'Spent', value: pricing.format(performance.summary.totalSpend) },
                ].map((metric) => (
                  <View key={metric.label} style={{ flexBasis: '45%', flexGrow: 1 }}>
                    <Text
                      style={{ color: tokens.color.text.placeholder }}
                      className="text-[11px] font-bold uppercase tracking-widest"
                    >
                      {metric.label}
                    </Text>
                    <Text
                      style={{ color: tokens.color.text.primary }}
                      className="text-lg font-bold tracking-tight mt-0.5"
                    >
                      {metric.value}
                    </Text>
                  </View>
                ))}
              </View>

              {performance.summary.costPerResult ? (
                <View
                  style={{ borderTopColor: tokens.color.border.default }}
                  className="flex-row items-center justify-between border-t mt-3 pt-3"
                >
                  <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-semibold">
                    Cost per result
                  </Text>
                  <Text style={{ color: tokens.color.text.primary }} className="text-sm font-bold">
                    {pricing.format(performance.summary.costPerResult)}
                  </Text>
                </View>
              ) : null}

            </View>
          </View>
        ) : null}

        {/* The reviewers' queue.
            
            Shown to everyone rather than gated on a role the client cannot see:
            the server answers 403 for anyone who does not review, and the screen
            renders that as "this is the reviewers' queue" rather than an error.
            Hiding it here would mean guessing at staff-ness client-side, which
            is the guess §62 exists to prevent. */}
        <TouchableOpacity
          testID="open-review-queue"
          onPress={() => router.push('/monetization/campaigns/reviews')}
          accessibilityRole="button"
          accessibilityLabel="Open the advertising review queue"
          className="mt-4 py-2 active:opacity-75"
        >
          <Text className="text-xs font-bold text-content-muted">Review queue</Text>
        </TouchableOpacity>

        {/* Create. The primary action on an advertising dashboard. */}
        <TouchableOpacity
          onPress={() => router.push('/monetization/campaigns/create')}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Create a campaign"
          accessibilityHint="Opens the campaign builder."
          style={{ backgroundColor: tokens.color.primary[500] }}
          className="flex-row items-center justify-center rounded-full h-14 mt-5"
        >
          <Ionicons name="add" size={20} color={fixedColours.white} />
          <Text style={{ color: fixedColours.white }} className="text-sm font-bold tracking-tight ml-1.5">
            Create a campaign
          </Text>
        </TouchableOpacity>

        <View className="mt-8">
          <MonetizationSection title="Your campaigns">
            {campaigns.length > 0 ? (
              <View className="flex-row flex-wrap mb-3" style={{ gap: 8 }}>
                {BUCKETS.map((entry) => {
                  const isSelected = bucket === entry.key;
                  const count =
                    entry.statuses.length === 0
                      ? campaigns.length
                      : campaigns.filter((campaign) => entry.statuses.includes(String(campaign.status)))
                          .length;

                  return (
                    <TouchableOpacity
                      key={entry.key}
                      onPress={() => setBucket(entry.key)}
                      activeOpacity={0.8}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`${entry.label}, ${count} ${count === 1 ? 'campaign' : 'campaigns'}`}
                      style={{
                        backgroundColor: isSelected ? tokens.color.primary[500] : tokens.color.surface.card,
                        borderColor: isSelected ? tokens.color.primary[500] : tokens.color.border.default,
                      }}
                      className="flex-row items-center rounded-full border px-3.5 py-2"
                    >
                      <Text
                        style={{ color: isSelected ? fixedColours.white : tokens.color.text.primary }}
                        className="text-xs font-bold"
                      >
                        {entry.label}
                      </Text>
                      {count > 0 ? (
                        <Text
                          style={{ color: isSelected ? fixedColours.white : tokens.color.text.placeholder }}
                          className="text-xs font-bold ml-1.5"
                        >
                          {count}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            <ListState
              loading={isLoading}
              skeleton={
                <View accessible accessibilityLabel="Loading your campaigns." style={{ gap: 10 }}>
                  {[0, 1].map((index) => (
                    <View
                      key={index}
                      style={{ backgroundColor: tokens.color.neutral[100], opacity: 1 - index * 0.3 }}
                      className="rounded-2xl h-32"
                    />
                  ))}
                </View>
              }
              // In this section rather than over the whole screen, which took the
              // create button and the review queue away with the list.
              error={
                isError && campaigns.length === 0 && error ? (
                  <FinancialErrorInline error={error} onRetry={refetch} />
                ) : null
              }
              isEmpty={filtered.length === 0}
              empty={{
                icon: 'albums-outline',
                title: campaigns.length === 0 ? 'No campaigns yet' : 'Nothing in here',
                message:
                  campaigns.length === 0
                    ? 'A campaign puts your business in front of people across Diaspora — the home feed, search, category directories and more.'
                    : 'Try another tab.',
                action:
                  campaigns.length === 0
                    ? {
                        label: 'Create your first campaign',
                        onPress: () => router.push('/monetization/campaigns/create'),
                      }
                    : undefined,
              }}
            >
              <View style={{ gap: 10 }}>
                {filtered.map((campaign) => (
                  <CampaignRow
                    key={campaign.campaignId}
                    campaign={campaign}
                    onPress={() => router.push(`/monetization/campaigns/${campaign.campaignId}`)}
                  />
                ))}
              </View>
            </ListState>
          </MonetizationSection>
        </View>
      </ScrollEndScrollView>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { tokens } = useTheme();

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['top', 'left', 'right']}
    >
      <ScreenHeader title="Advertising" showBack />
      {children}
    </SafeAreaView>
  );
}
