// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — What your plan includes (Frontend Phase 6)
//
// §11 and §19: the member's own view of their entitlements and limits, and the
// screen that answers "why can I not do this?"
//
// Three sections, in the order somebody asks the questions:
//
//   What you have — real, from `Subscription.entitlements`.
//   Your limits — the ceiling real, the consumption simulated (MON-GAP-008).
//   What you do not have — real: every gated feature this build knows about,
//   with the plan that would grant it and what it costs.
//
// The third section is the one that makes this more than a list. A member
// looking at their plan wants to know what they are missing at least as much as
// what they have, and answering it here is cheaper than making them read a
// comparison table.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useTheme } from '@/design-system';
import {
  EntitlementList,
  MonetizationSection,
  UpgradeNudge,
  UsageMeter,
} from '@/components/monetization';
import { FinancialErrorView } from '@/components/financial';
import { useCertifiedEntitlementSnapshot, useEntitlements } from '@/hooks/monetization';
import { useMySubscription, useSubscriptionPlans } from '@/hooks/financial';
import { toFinancialError } from '@/lib/transport/financial-errors';
import { GATED_FEATURES } from '@/types/monetization';
import { useRefreshControl } from '@/hooks/usePullToRefresh';
import { useScreenGutter } from '@/components/layout/gutter';

/** The em dash the usage note uses. JSX will not take it inline unescaped. */
const EM_DASH = '—';

export default function EntitlementsScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const entitlements = useEntitlements();
  const subscriptionQuery = useMySubscription();
  // The two reads `useEntitlements` composes, through the same cache entries, so
  // the screen can tell an answer from a failure. Without the subscription it
  // said "On the free plan.", and without the plans it listed every feature as
  // on no plan at all, after a read that failed or was held offline (held-reads
  // audit, 7 Dec 2026). Only an answer is drawn as one.
  const plansQuery = useSubscriptionPlans();
  const snapshot = useCertifiedEntitlementSnapshot();
  const reads = [subscriptionQuery, plansQuery];
  const isWaiting = reads.some((query) => query.isPending && query.fetchStatus !== 'idle');
  const failed = reads.find((query) => query.isError && query.data === undefined);

  /**
   * Every gated feature the member does not have.
   *
   * Only the ones an upgrade would actually fix are listed as upgrades — a
   * feature no plan grants, or one blocked by verification rather than by
   * subscription, is a different conversation and `decideEntitlement` tells them
   * apart.
   */
  const missing = useMemo(
    () =>
      Object.values(GATED_FEATURES)
        .map((feature) => entitlements.decide(feature.entitlementKey))
        .filter((decision) => !decision.isAvailable),
    [entitlements]
  );

  const hasLimits = entitlements.limits.length > 0;

  // Which meters the platform has no consumption figure for. Counted rather

  // than flagged per-meter, so the screen can say it once instead of

  // repeating it under every bar.

  const unmeasured = entitlements.limits.filter((limit) => !limit.isMeasured);

  // The spinner used to be given a literal `false`, so the refetch ran but
  // the control snapped straight back and the pull read as inert. It asks
  // again for every read the screen draws from.
  const refreshControl = useRefreshControl([subscriptionQuery.refetch, plansQuery.refetch, snapshot.refetch]);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="What you get" showBack />

      <ScrollEndScrollView
        contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: insets.bottom + 32 }}
        refreshControl={refreshControl}
      >
        {isWaiting ? (
          <View accessible accessibilityLabel="Loading what your plan includes." style={{ gap: 10 }}>
            {[0, 1].map((index) => (
              <View
                key={index}
                style={{ backgroundColor: tokens.color.neutral[100], opacity: 1 - index * 0.3 }}
                className="rounded-2xl h-32"
              />
            ))}
          </View>
        ) : failed ? (
          <FinancialErrorView
            error={toFinancialError(failed.error)}
            onRetry={() => {
              void subscriptionQuery.refetch();
              void plansQuery.refetch();
            }}
          />
        ) : (
          <>
            <MonetizationSection
              title="What you have"
              subtitle={
                subscriptionQuery.data
                  ? `On your ${subscriptionQuery.data.planCode} plan.`
                  : 'On the free plan.'
              }
              action={{ label: 'Your plan', onPress: () => router.push('/monetization/subscription') }}
            >
              <EntitlementList
                entitlements={entitlements.entitlements}
                emptyMessage="The free plan covers the basics: post listings, publish guides and message people about them."
              />
            </MonetizationSection>

            {hasLimits ? (
              <MonetizationSection
                title="Your limits"
                subtitle="How much of each your plan allows."
              >
                <View style={{ gap: 8 }}>
                  {/* `isSimulated` is now always false and is left explicit
                      rather than dropped, because the badge it drives is the one
                      thing that would silently start lying if a future wave
                      pointed this screen back at an adapter. The consumption
                      figures come from `GET /financial/entitlements/me`; a meter
                      with none says so itself. */}
                  {entitlements.limits.map((limit) => (
                    <UsageMeter
                      key={limit.key}
                      usage={limit}
                      isSimulated={entitlements.isUsageSimulated}
                    />
                  ))}
                </View>

                {/* MON-GAP-008's notice used to stand here, saying Diaspora does
                    not report usage counts. It does. What replaces it is the one
                    thing the meters cannot say for themselves: which of them the
                    platform has a figure for at all, and that an absent figure is
                    silence rather than a zero. A snapshot that did not load is
                    neither: nobody was asked, so the note says that instead. */}
                {snapshot.isError && snapshot.data === undefined ? (
                  <View className="mt-3">
                    <Text
                      style={{ color: tokens.color.text.placeholder }}
                      className="text-[11px] font-semibold leading-relaxed"
                    >
                      How much of each you have used could not be loaded, so no number is shown. That is not
                      the same as none used. Pull down to try again.
                    </Text>
                  </View>
                ) : unmeasured.length > 0 ? (
                  <View className="mt-3">
                    <Text
                      style={{ color: tokens.color.text.placeholder }}
                      className="text-[11px] font-semibold leading-relaxed"
                    >
                      {unmeasured.length === 1
                        ? 'One of these limits has no usage figure yet. That is not the same as none used '
                        : `${unmeasured.length} of these limits have no usage figure yet. That is not the same as none used `}
                      {EM_DASH} nobody has reported against them, so Diaspora is
                      not showing a number rather than showing you a zero.
                    </Text>
                  </View>
                ) : null}
              </MonetizationSection>
            ) : null}

            {missing.length > 0 ? (
              <MonetizationSection
                title="What you are missing"
                subtitle="Available on a paid plan."
              >
                <View style={{ gap: 8 }}>
                  {missing.map((decision) => (
                    <UpgradeNudge
                      key={decision.key}
                      decision={decision}
                      onUpgrade={() =>
                        router.push({
                          pathname: '/monetization/plans',
                          params: decision.requiredPlan ? { highlight: decision.requiredPlan.code } : {},
                        })
                      }
                    />
                  ))}
                </View>
              </MonetizationSection>
            ) : null}

            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-medium leading-relaxed mt-2"
            >
              What you can do is decided by Diaspora when you do it, not by this screen. If something here
              looks out of date, pull down to refresh.
            </Text>
          </>
        )}
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}
