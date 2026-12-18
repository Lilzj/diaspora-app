// ── Where this screen's data comes from, after Wave D-4 ──────────────────────
//
// `GET /trust/reputation/me` and `GET /trust/reputation/me/events`, replacing
// `mockUserReputation` — a fixture the store loaded behind a 300 ms timer that
// made it look like a request — and a five-row `pointsLedger` array declared
// inside this component.
//
// Three pieces of hard-coded copy went with them, and they are worth naming
// because each was a statement about the member that the data contradicted:
//
//   * `"Level 3: Expert Guide"` was rendered under the level badge regardless
//     of the member's actual level.
//   * `"Progress to Level 4 (Master Guide)"` labelled the progress bar. There
//     is no Master Guide. The ladder ends at Community Ambassador.
//   * The capabilities checklist hard-coded which five things were unlocked,
//     with the first three always true.
//
// All three now read the server's `level`, `nextLevel.name` and
// `levelBenefits`.

import React from 'react';
import { ActivityIndicator, View, Text } from 'react-native';
import { router } from 'expo-router';
import { useMyReputation, useMyReputationEvents, useReputationRules } from '@/hooks/trust';
import { HOW_TO_EARN_WITHOUT_RULES, waysToEarn, waysToLose } from '@/lib/domain/reputation-rules';
import { XP_IS_NOT_MONEY } from '@/lib/platform/reward-copy';
import { ReputationDimensionCard, type ReputationBreakdownRow } from '@/components/ReputationDimension';
import { ReputationBadge } from '@/components/ReputationBadge';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { StatusPill } from '@/components/StatusPill';
import { ListState } from '@/components/ListState';
import { REPUTATION_LEVEL_LABELS, type ReputationLevel } from '@/types/reputation';
import type { WireReputationDimension, WireReputationProfile } from '@/types/trust';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';

/** A relative date for the ledger, without dragging in a formatting library. */
function relativeDay(iso: string): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const days = Math.floor((Date.now() - then) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} ${countNoun(days, 'day')} ago`;
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  return new Date(then).toISOString().slice(0, 10);
}

/**
 * One dimension card's rows, exactly as the server totalled and named them.
 *
 * These were the profile's counters multiplied by figures written here —
 * thirty a phone where the server pays twenty, forty a country where it pays
 * thirty, minus twenty a violation where it costs seventy-five — and content
 * removed by moderation, which has no counter, moved the trust score with no
 * row at all. A server that sends no breakdown gets no rows, not invented ones.
 */
function breakdownOf(
  reputation: WireReputationProfile,
  dimension: WireReputationDimension
): { breakdown: ReputationBreakdownRow[]; adjustment: number } {
  const served = reputation.breakdown?.find((entry) => entry.dimension === dimension);

  return {
    breakdown: (served?.lines ?? []).map((line) => ({
      label: line.label,
      points: line.points,
      count: line.count,
    })),
    adjustment: served?.adjustment ?? 0,
  };
}

export default function ReputationDashboard() {
  // ── This screen used to render nothing at all ────────────────────────────
  //
  // It read `reputation` from the store and returned `null` when it was empty,
  // and the only caller of `loadReputation()` in the app was the Profile tab.
  // So the screen worked when a member tapped through from there, and was a
  // blank white page from any other route — a deep link, a back-navigation
  // that had dropped the tab, or a cold start.
  //
  // Found by a Maestro flow opening `diaspora://profile/reputation` directly,
  // which is the one way nobody reaches it by hand and therefore the one way
  // nobody had tried.
  //
  // The hook owns the fetch now, so the screen cannot be reached without it.
  const { reputation, error, refresh } = useMyReputation();
  const ledger = useMyReputationEvents();
  const { rules, isLoading: rulesLoading, error: rulesError } = useReputationRules();
  const gutter = useScreenGutter();
  const earning = waysToEarn(rules);
  const losing = waysToLose(rules);

  if (!reputation) {
    return (
      <View className="flex-1 bg-surface-card">
        <ScreenHeader title="Reputation progression" />
        {error === null ? (
          <View className="flex-1 items-center justify-center" accessibilityLabel="Loading your reputation">
            <ActivityIndicator />
          </View>
        ) : (
          <EmptyState
            alert
            layout="screen"
            icon="cloud-offline-outline"
            title="We could not load your reputation"
            message={error}
            actions={[{ label: 'Try again', onPress: refresh }]}
          />
        )}
      </View>
    );
  }

  const combinedProgress = reputation.nextLevel
    ? Math.min(reputation.combinedScore / reputation.nextLevel.minScore, 1)
    : 1;

  const levelLabel =
    REPUTATION_LEVEL_LABELS[reputation.level as ReputationLevel] ?? reputation.level;
  const nextLevelLabel = reputation.nextLevel
    ? (REPUTATION_LEVEL_LABELS[reputation.nextLevel.name as ReputationLevel] ??
      reputation.nextLevel.name)
    : null;

  /**
   * The capabilities checklist, from `levelBenefits`.
   *
   * The server computes these from the member's level; the previous version
   * hard-coded five rows with the first three permanently unlocked, which told
   * a brand-new member they could publish guides.
   *
   * "Take part in community rewards" is not listed. It rendered
   * `isRewardsEligible`, which nothing on the server reads (gap matrix REP-18),
   * so "unlocked" promised nothing and "locked" withheld nothing. It comes
   * back if reputation is ever made to gate rewards (decision D-2).
   */
  const benefits = [
    { title: 'Publish without waiting for review', unlocked: reputation.levelBenefits.canPublishImmediately },
    { title: 'Moderate local flags and verify alerts', unlocked: reputation.levelBenefits.canModerate },
    { title: 'Be featured in community discovery', unlocked: reputation.levelBenefits.isFeaturedEligible },
    { title: 'Early access to new features', unlocked: reputation.levelBenefits.hasBetaAccess },
    { title: 'Exclusive profile badge', unlocked: reputation.levelBenefits.hasExclusiveBadge },
  ];

  return (
    <View className="flex-1 bg-surface-card">
      <ScreenHeader title="Reputation progression" />

      <ScrollEndScrollView className="flex-1 pt-6" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter }}>
        
        {/* Core Progress Level Panel */}
        <Card padding="xl" className="mb-6 items-center">
          <ReputationBadge level={reputation.level} size="lg" />
          <Text className="text-xl font-bold text-content-primary mt-3.5">{levelLabel}</Text>
          {/*
            `combinedScore` is the sum of the three dimensions: every award less
            every penalty, ever. "XP SCORE: N POINTS" called it points, the
            word the wallet uses for something that can become money.
          */}
          <Text className="text-[11px] text-content-muted font-bold uppercase mt-1 mb-5">Lifetime XP: {reputation.combinedScore}</Text>

          {reputation.nextLevel && (
            <View className="w-full">
              <View className="flex-row justify-between mb-1.5">
                <Text className="text-xs text-content-tertiary font-bold">Progress to {nextLevelLabel}</Text>
                <Text className="text-xs text-content-brand font-bold">{Math.floor(combinedProgress * 100)}%</Text>
              </View>
              <View className="h-2.5 bg-surface-muted rounded-full overflow-hidden mb-1.5">
                <View className="h-full bg-primary-500 rounded-full" style={{ width: `${combinedProgress * 100}%` }} />
              </View>
              <Text className="text-[11px] text-content-muted font-semibold text-center">
                {reputation.nextLevel.pointsNeeded} XP needed to level up
              </Text>
            </View>
          )}
        </Card>

        {/*
          How to earn XP — from `GET /trust/reputation/rules`; see lib/reputation-rules.ts.

          The rules are neutral, and colour sits only on the signed figures: a gain
          green, a loss red, each with its sign. The whole panel used to be info-blue,
          beside red penalties, green activity and amber progress: four status hues as
          decoration, so none of them meant anything (VI-050). Amber is the progress
          bar's alone (OD-2).
        */}
        <Card variant="inset" className="mb-6">
          <Text className="text-xs font-bold text-content-primary mb-1">How to earn XP & leveling up</Text>
          <ListState
            loading={rulesLoading}
            loadingLabel="Loading how XP is earned"
            // The hook exposes no refetch, so this error offers no retry.
            error={
              rulesError !== null && rules.length === 0
                ? { title: 'How XP is earned could not be loaded', message: rulesError }
                : null
            }
          >
            {/* Not an empty message: what earns XP is true without the figures, so it stays as written. */}
            {earning.length === 0 ? (
              <Text className="text-[11px] text-content-secondary leading-relaxed font-semibold">
                {HOW_TO_EARN_WITHOUT_RULES}
              </Text>
            ) : (
              earning.map((row) => (
                <View key={row.actionType} className="flex-row items-center justify-between py-0.5">
                  <Text className="text-[11px] text-content-secondary font-semibold flex-1 mr-3">
                    {row.label}
                    {row.limit ? ` (${row.limit})` : ''}
                  </Text>
                  <Text className="text-[11px] text-success-default font-bold">{row.amount}</Text>
                </View>
              ))
            )}
          </ListState>
          {losing.length > 0 && (
            <>
              <Text className="text-xs font-bold text-content-primary mt-3 mb-1">What lowers it</Text>
              {losing.map((row) => (
                <View key={row.actionType} className="flex-row items-center justify-between py-0.5">
                  <Text className="text-[11px] text-content-secondary font-semibold flex-1 mr-3">{row.label}</Text>
                  <Text className="text-[11px] text-error-default font-bold">{row.amount}</Text>
                </View>
              ))}
            </>
          )}
          <Text className="text-[11px] text-content-muted leading-relaxed font-semibold mt-3">{XP_IS_NOT_MONEY}</Text>
        </Card>

        {/* Capabilities Benefits Checklist */}
        <Card padding="lg" className="mb-6">
          <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-3.5">Capabilities progression</Text>
          {benefits.map((b, idx) => (
            <View key={idx} className="flex-row items-center justify-between py-2 border-b border-faint last:border-b-0">
              <View className="flex-1 mr-3 flex-row items-center">
                <Text className={`text-xs ${b.unlocked ? 'text-content-strong font-bold' : 'text-content-muted font-medium'}`}>
                  {b.title}
                </Text>
              </View>
              <StatusPill
                tone={b.unlocked ? 'positive' : 'neutral'}
                label={b.unlocked ? 'Unlocked' : 'Locked'}
                size="sm"
                className="self-center"
              />
            </View>
          ))}
        </Card>

        {/* Point Statement / History ledger — `GET /trust/reputation/me/events` */}
        <Card padding="lg" className="mb-6">
          {/*
            The newest first, from the whole history — not a period, which
            "Recent XP Statement" implied.
          */}
          <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-3.5">Latest XP activity</Text>

          <ListState
            loading={ledger.isLoading}
            loadingLabel="Loading your XP activity"
            // The hook exposes no refetch, so this error offers no retry.
            error={
              ledger.error !== null && ledger.events.length === 0
                ? { title: 'Your XP activity could not be loaded', message: ledger.error }
                : null
            }
            isEmpty={ledger.isEmpty}
            // It said confirming a neighbour's update starts this off. Confirming
            // pays the neighbour who wrote it, not the member who confirms.
            empty={{
              icon: 'sparkles-outline',
              title: 'Nothing scored yet.',
              message: 'Publishing a guide or verifying where you live starts this off.',
            }}
          >
            {ledger.events.map((item) => (
              <View key={item.eventId} className="flex-row items-center justify-between py-2.5 border-b border-faint last:border-b-0">
                <View className="flex-1 mr-3">
                  <Text className="text-xs font-bold text-content-strong leading-snug">
                    {item.description ?? item.eventType}
                  </Text>
                  <Text className="text-[11px] text-content-muted font-semibold mt-0.5">
                    {relativeDay(item.createdAt)}
                  </Text>
                </View>
                {/*
                  `points` is signed, and a violation is negative. The old ledger
                  rendered `+{points}` unconditionally over a fixture that had no
                  negative rows; against the real feed that prints "+-20".
                */}
                <Text
                  className={`text-xs font-bold ${item.points < 0 ? 'text-error-default' : 'text-success-default'}`}
                >
                  {item.points < 0 ? '' : '+'}
                  {item.points} XP
                </Text>
              </View>
            ))}
          </ListState>
        </Card>

        {/* Dimension breakdowns (Original 3D charts card preserved but styled cleanly) */}
        <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-3">Dimensional breakdown metrics</Text>
        <ReputationDimensionCard
          dimension="contribution"
          score={reputation.contributionScore}
          {...breakdownOf(reputation, 'contribution')}
        />
        <View className="h-4" />
        <ReputationDimensionCard
          dimension="verification"
          score={reputation.verificationScore}
          {...breakdownOf(reputation, 'verification')}
        />
        <View className="h-4" />
        <ReputationDimensionCard
          dimension="trust"
          score={reputation.trustScore}
          {...breakdownOf(reputation, 'trust')}
        />

        <View className="h-10" />
      </ScrollEndScrollView>
    </View>
  );
}
