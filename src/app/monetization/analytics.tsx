// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Premium analytics (Frontend Phase 6)
//
// §16's upsell, and §12's locked-feature experience applied to it.
//
// **The gate is real.** `analytics.advanced` is a live entitlement key on real
// plans in the certified catalogue, and the decision about whether this member
// has it comes from their actual subscription through `useEntitlements()`. The
// lock, the required plan, the price and the trial offer are all driven by real
// data.
//
// **What is behind the gate is real too**, since 20 Oct 2026:
// `GET /analytics/premium/summary` (MON-GAP-010) answers the member's own views,
// engagements, saves, enquiries and profile visits with their change, the
// breakdowns, the top items and a daily series. The server enforces the same
// gate — 403 `analytics.premium.not-entitled` without `analytics.advanced` — and
// that refusal is drawn as the upgrade state, not as an error. What the summary
// cannot produce (audience country and type are not recorded) arrives in
// `unavailable` and is listed with the server's reason, never filled in.
//
// The important rule is §12's last line, and it shapes the whole screen: the
// locked state shows the *shape* of the reports and their names, never the
// member's own figures obscured. `usePremiumAnalytics` is passed the entitlement
// decision and does not fire at all while it is false — premium data is never
// sent to a device that has not bought it and then hidden in the UI, because
// anything on the device is available to anybody with a debugger.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback } from 'react';
import { Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useTheme } from '@/design-system';
import { FinancialErrorView } from '@/components/financial';
import {
  LockedFeature,
  LockedPerformancePreview,
  MonetizationSection,
  renderMetric,
} from '@/components/monetization';
import { useEntitlement, usePromotions } from '@/hooks/monetization';
import { usePremiumAnalytics } from '@/hooks/monetization-gaps';
import { useFinancialAccess, useMyPlacements, useMySubscription, useSubscriptionPlans } from '@/hooks/financial';
import { ListError, ListLoading } from '@/components/ListState';
import { usePricing } from '@/providers/pricing-provider';
import { GATED_FEATURES } from '@/types/monetization';
import { useRefreshControl } from '@/hooks/usePullToRefresh';
import { Card } from '@/components/Card';
import { ListGroup, ListRow } from '@/components/ListRow';
import { useScreenGutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';
import { dateRangeWords } from '@/lib/domain/date-words';

const PREMIUM_KEY = 'analytics.advanced';

export default function AnalyticsScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const pricing = usePricing();

  const decision = useEntitlement(PREMIUM_KEY);
  const subscriptionQuery = useMySubscription();
  const plansQuery = useSubscriptionPlans();
  const access = useFinancialAccess();
  const promotions = usePromotions('all');
  // The same read `usePromotions` counts from, asked for its state.
  const placements = useMyPlacements();

  // Fired only when the entitlement resolves true. See the header.
  const premium = usePremiumAnalytics(decision.isAvailable);

  // The gate is drawn from answers only (held-reads audit, 20 Dec 2026). With
  // the subscription or the plans unread, `decision` has nothing to go on, and
  // the locked card said "Advanced analytics is not available on any plan at the
  // moment." and "You are on the free plan" on every visit until they arrived,
  // and for as long as either read was held or had failed. The plans matter
  // only to a member who could subscribe: the others' reason is their account.
  const subscriptionFailed = subscriptionQuery.isError && subscriptionQuery.data === undefined;
  const plansFailed = access.canManageSubscription && plansQuery.isError && plansQuery.data === undefined;
  const gate = decision.isAvailable
    ? 'open'
    : subscriptionFailed || plansFailed
      ? 'unchecked'
      : (subscriptionQuery.data === undefined && subscriptionQuery.fetchStatus !== 'idle') ||
          (access.canManageSubscription && plansQuery.data === undefined)
        ? 'checking'
        : 'locked';
  const checkPlanAgain = () => {
    if (subscriptionQuery.isError) void subscriptionQuery.refetch();
    if (plansQuery.isError) void plansQuery.refetch();
  };

  // Counted only once the promotions have answered, or were never asked for
  // because this member cannot hold any: three zeros were drawn while they loaded.
  const counted =
    placements.data !== undefined || (placements.fetchStatus === 'idle' && !placements.isError);

  const handleUpgrade = useCallback(() => {
    router.push({
      pathname: '/monetization/plans',
      params: decision.requiredPlan ? { highlight: decision.requiredPlan.code } : {},
    });
  }, [decision.requiredPlan]);

  // The spinner used to be given a literal `false`, so the refetch ran but
  // the control snapped straight back and the pull read as inert.
  const refreshControl = useRefreshControl([promotions.refetch, premium.refetch]);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="Analytics" showBack />

      <ScrollEndScrollView
        contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: insets.bottom + 32 }}
        refreshControl={refreshControl}
      >
        {/* The free tier. Real counts of the member's own promotions — not a
            performance metric, which is exactly why it survives the gate: it is
            a count of things they bought, which the platform genuinely knows. */}
        <MonetizationSection
          title="What you have running"
          subtitle="Free for everybody."
        >
          {!counted ? (
            placements.isError ? (
              <ListError
                title="We could not load your promotions"
                message="Check your connection and try again."
                onRetry={promotions.refetch}
              />
            ) : (
              <ListLoading label="Loading your promotions" />
            )
          ) : (
            <Card
              className="flex-row"
              accessible
              accessibilityRole="text"
              accessibilityLabel={`You have ${promotions.counts.active} ${countNoun(promotions.counts.active, 'promotion')} running, ${promotions.counts.scheduled} scheduled and ${promotions.counts.ended} finished.`}
            >
              {[
                { label: 'Running', value: promotions.counts.active },
                { label: 'Scheduled', value: promotions.counts.scheduled },
                { label: 'Finished', value: promotions.counts.ended },
              ].map((metric) => (
                <View key={metric.label} className="flex-1">
                  <Text
                    style={{ color: tokens.color.text.placeholder }}
                    className="text-[11px] font-bold uppercase tracking-widest"
                  >
                    {metric.label}
                  </Text>
                  <Text
                    style={{ color: tokens.color.text.primary }}
                    className="text-2xl font-bold tracking-tight mt-0.5"
                  >
                    {metric.value}
                  </Text>
                </View>
              ))}
            </Card>
          )}
        </MonetizationSection>

        {/* The member's paid promotions: shown, tapped, actions and spend,
            from the advertising module's own rollup. Free to reach — it is the
            member's own spend, not the premium dataset. */}
        <MonetizationSection title="Go further">
          <ListGroup>
            <ListRow
              icon="trending-up-outline"
              title="Promotion performance"
              subtitle="Shown, tapped, actions and spend"
              onPress={() => router.push('/analytics/monetization')}
              accessibilityLabel="Promotions analytics. What your promotions were shown, tapped and cost."
            />
          </ListGroup>
        </MonetizationSection>

        {/* The gate. The server's refusal counts as much as the device's
            reading of the subscription: either one draws the upgrade state.
            Neither is read from a subscription or a plan list that has not
            answered, which is checking, or could not be checked. */}
        {gate !== 'open' || premium.notEntitled ? (
          <MonetizationSection title="Go deeper">
            {gate === 'checking' ? (
              <ListLoading label="Checking your plan" />
            ) : gate === 'unchecked' ? (
              <ListError
                title="We could not check your plan"
                message="Check your connection and try again."
                onRetry={checkPlanAgain}
              />
            ) : (
              <LockedFeature
                decision={decision}
                feature={GATED_FEATURES[PREMIUM_KEY]}
                subscription={subscriptionQuery.data ?? null}
                onUpgrade={handleUpgrade}
                onLearnMore={() => router.push('/monetization/plans')}
                preview={<LockedPerformancePreview />}
              />
            )}
          </MonetizationSection>
        ) : (
          <>
            {premium.isLoading ? (
              <View className="mt-5" accessible accessibilityLabel="Loading your analytics." style={{ gap: 10 }}>
                {[0, 1].map((index) => (
                  <View
                    key={index}
                    style={{ backgroundColor: tokens.color.neutral[100], opacity: 1 - index * 0.3 }}
                    className="rounded-2xl h-36"
                  />
                ))}
              </View>
            ) : premium.analytics ? (
              <View className="mt-6">
                <MonetizationSection
                  title="Headline"
                  subtitle={dateRangeWords(premium.analytics.periodStart, premium.analytics.periodEnd)}
                >
                  <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                    {premium.analytics.headline.map((metric) => (
                      <Card
                        padding="sm"
                        key={metric.key}
                        accessible
                        accessibilityRole="text"
                        accessibilityLabel={`${metric.label}: ${renderMetric(metric, (money) =>
                          pricing.format(money)
                        )}. ${metric.definition}.`}
                        style={{ flexBasis: '48%', flexGrow: 1 }}
                      >
                        <Text
                          style={{ color: tokens.color.text.placeholder }}
                          className="text-[11px] font-bold uppercase tracking-widest"
                        >
                          {metric.label}
                        </Text>
                        <Text
                          style={{ color: tokens.color.text.primary }}
                          className="text-xl font-bold tracking-tight mt-1"
                        >
                          {renderMetric(metric, (money) => pricing.format(money))}
                        </Text>
                      </Card>
                    ))}
                  </View>
                </MonetizationSection>

                {premium.analytics.breakdowns.map((breakdown) => (
                  <MonetizationSection key={breakdown.dimension} title={breakdown.label}>
                    <Card
                      accessible
                      accessibilityRole="text"
                      accessibilityLabel={`${breakdown.label}. ${breakdown.buckets
                        .map((bucket) => `${bucket.label}, ${Math.round(bucket.ratio * 100)} percent`)
                        .join('. ')}.`}
                    >
                      {breakdown.buckets.map((bucket) => (
                        <View key={bucket.label} className="py-1.5">
                          <View className="flex-row items-center justify-between mb-1">
                            <Text style={{ color: tokens.color.text.primary }} className="text-xs font-semibold">
                              {bucket.label}
                            </Text>
                            <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-bold">
                              {Math.round(bucket.ratio * 100)}%
                            </Text>
                          </View>
                          <View
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                            style={{ backgroundColor: tokens.color.neutral[200] }}
                            className="h-1.5 rounded-full overflow-hidden"
                          >
                            <View
                              style={{
                                backgroundColor: tokens.color.primary[500],
                                width: `${Math.round(bucket.ratio * 100)}%`,
                              }}
                              className="h-full rounded-full"
                            />
                          </View>
                        </View>
                      ))}
                    </Card>
                  </MonetizationSection>
                ))}

                {premium.analytics.topSubjects.length > 0 ? (
                  <MonetizationSection title="Your best performing">
                    <Card padding="none" className="overflow-hidden">
                      {premium.analytics.topSubjects.map((subject, index) => (
                        <View
                          key={`${subject.subjectType}-${subject.subjectId}`}
                          accessible
                          accessibilityRole="text"
                          accessibilityLabel={`${subject.title}. ${subject.views} ${countNoun(subject.views, 'view')}, ${subject.engagements} ${countNoun(subject.engagements, 'interaction')}.`}
                          style={{
                            borderTopColor: tokens.color.border.default,
                            borderTopWidth: index === 0 ? 0 : 1,
                          }}
                          className="flex-row items-center px-4 py-3.5"
                        >
                          <Text
                            style={{ color: tokens.color.text.placeholder }}
                            className="text-sm font-bold mr-3"
                          >
                            {index + 1}
                          </Text>
                          <View className="flex-1 mr-3">
                            <Text
                              style={{ color: tokens.color.text.primary }}
                              className="text-sm font-semibold"
                              numberOfLines={1}
                            >
                              {subject.title}
                            </Text>
                            <Text
                              style={{ color: tokens.color.text.placeholder }}
                              className="text-[11px] font-medium mt-0.5"
                            >
                              {subject.views.toLocaleString()} {countNoun(subject.views, 'view')} ·{' '}
                              {subject.engagements.toLocaleString()} {countNoun(subject.engagements, 'interaction')}
                            </Text>
                          </View>
                          <Icon name="chevron-forward" size="xs" tone="muted" />
                        </View>
                      ))}
                    </Card>
                  </MonetizationSection>
                ) : null}

                {premium.analytics.unavailable.length > 0 ? (
                  <MonetizationSection title="Not recorded">
                    <View testID="premium-analytics-unavailable" style={{ gap: 8 }}>
                      {premium.analytics.unavailable.map((part) => (
                        <View
                          key={part.key}
                          accessible
                          accessibilityRole="text"
                          accessibilityLabel={`${part.label}: not recorded. ${part.reason}`}
                        >
                          <Text
                            style={{ color: tokens.color.text.secondary }}
                            className="text-[12px] font-semibold"
                          >
                            {part.label}
                          </Text>
                          <Text
                            style={{ color: tokens.color.text.placeholder }}
                            className="text-[11px] font-medium leading-relaxed"
                          >
                            {part.reason}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </MonetizationSection>
                ) : null}
              </View>
            ) : premium.isError && premium.error ? (
              <View className="mt-5">
                <FinancialErrorView error={premium.error} onRetry={() => void premium.refetch()} />
              </View>
            ) : null}
          </>
        )}
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}
