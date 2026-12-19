// ─────────────────────────────────────────────────────────────────────────────
// Rewards: the member's points, where they came from, and converting them.
//
// Real reads throughout (`GET /financial/rewards/me`, `/me/history`,
// `/conversion`). Until 20 Oct 2026 the screen still refused to render unless
// the simulation flag was on, so a release build showed "not available" over
// working routes.
// ─────────────────────────────────────────────────────────────────────────────

import { conversionReasonText } from '@/lib/platform/reward-conversion-text';
import { describeRewardSource } from '@/lib/domain/reward-source';
import { POINTS_ARE_NOT_XP, POINTS_CAN_CONVERT } from '@/lib/platform/reward-copy';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { ScrollEndFlashList } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { useTheme } from '@/design-system';
import {
  AccessGate,
  FinancialErrorInline,
  FinancialErrorView,
  TransactionListSkeleton,
} from '@/components/financial';
import { ListState } from '@/components/ListState';
import {
  useConversionPolicy,
  useRewardBalance,
  useRewardHistory,
} from '@/hooks/financial-gaps';
import { checkAccess, FinancialPermissions } from '@/lib/domain/financial-access';
import { useAuthStore } from '@/store/auth';
import { formatRelativeTime } from '@/utils/format';
import type { FinancialError } from '@/lib/transport/financial-errors';
import type { RewardHistoryEntry } from '@/types/financial-gaps';
import { Card } from '@/components/Card';
import { BleedScrollView, Gutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';
import { dateWords } from '@/lib/domain/date-words';

/**
 * Points earned but not vested yet, and when the first of them are ready. Only
 * the next date is known, so the sentence promises no more than that.
 */
function vestingSentence(pending: number, nextVestsAt?: string | null): string {
  const count = `${pending.toLocaleString()} more still vesting`;

  return nextVestsAt ? `${count}, the first ready on ${dateWords(nextVestsAt)}` : count;
}

/** How many entries the default view shows before a range is chosen. */
const RECENT_COUNT = 10;

type RewardRange = 'recent' | '30d' | '90d' | 'all';

const REWARD_RANGES: { key: RewardRange; label: string; accessibilityLabel: string }[] = [
  { key: 'recent', label: 'Latest 10', accessibilityLabel: 'Show the ten most recent entries' },
  { key: '30d', label: '30 days', accessibilityLabel: 'Show the last thirty days' },
  { key: '90d', label: '90 days', accessibilityLabel: 'Show the last ninety days' },
  { key: 'all', label: 'All', accessibilityLabel: 'Show every entry' },
];

/** One entry. Module-level, so the list keeps a row until its entry changes (FARCH-004). */
function renderReward({ item }: ListRenderItemInfo<RewardHistoryEntry>) {
  return <RewardRow entry={item} />;
}

export default function RewardsScreen() {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const balanceQuery = useRewardBalance();
  const historyQuery = useRewardHistory();
  const policyQuery = useConversionPolicy();

  const [isRefreshing, setRefreshing] = useState(false);
  const [range, setRange] = useState<RewardRange>('recent');

  const refusal = useMemo(
    () => checkAccess(FinancialPermissions.WalletRead, accountState, isAuthenticated),
    [accountState, isAuthenticated]
  );

  const allEntries = useMemo(
    () => historyQuery.data?.pages.flatMap((page) => page.entries) ?? [],
    [historyQuery.data]
  );

  // ── The ledger, filtered ──────────────────────────────────────────────────
  //
  // This was an unbounded infinite list. Every point a member has ever earned,
  // newest first, with nothing to hold on to — which is fine for ten entries
  // and unusable for four hundred.
  //
  // `recent` is the default and shows ten. It answers the question somebody
  // opens this screen with: what did I just earn?
  //
  // **The ranges filter what has been loaded, not the server.** The endpoint
  // takes a cursor and a limit and no dates, so a "last 90 days" that promised
  // completeness would be lying whenever the ninetieth day sat beyond the pages
  // fetched so far. Infinite scroll keeps running underneath, so the range
  // fills in as the member scrolls, and the count beside each chip is the
  // honest one: how many of the loaded entries fall inside it.
  const entries = useMemo(() => {
    if (range === 'recent') return allEntries.slice(0, RECENT_COUNT);
    if (range === 'all') return allEntries;

    const days = range === '30d' ? 30 : 90;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return allEntries.filter((entry) => new Date(entry.occurredAt).getTime() >= cutoff);
  }, [allEntries, range]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([balanceQuery.refetch(), historyQuery.refetch(), policyQuery.refetch()]);
    setRefreshing(false);
  }, [balanceQuery, historyQuery, policyQuery]);

  if (!refusal.allowed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Rewards" showBack />
        <AccessGate refusal={refusal} />
      </SafeAreaView>
    );
  }

  if (balanceQuery.isError && balanceQuery.error) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Rewards" showBack />
        <FinancialErrorView error={balanceQuery.error as FinancialError} onRetry={balanceQuery.refetch} />
      </SafeAreaView>
    );
  }

  const balance = balanceQuery.data;
  const policy = policyQuery.data;
  const canConvert = Boolean(policy?.isEligible && balance && balance.available >= (policy?.minimumPoints ?? 0));

  // Why the button is off, in one sentence used for both the label a screen
  // reader announces and the line under the button. The label said "You need
  // at least N points" whenever it was off — including when conversion was
  // switched off, or the account was held, where the minimum is beside the
  // point. The server's reason now, through the one shared map.
  const blockedText = policy
    ? policy.isEligible
      ? `You need at least ${policy.minimumPoints.toLocaleString()} ${countNoun(policy.minimumPoints, 'point')} to convert.`
      : conversionReasonText(policy.ineligibleReason)
    : 'Conversion unavailable';

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="Rewards" showBack />

      {/* A FlashList since 27 Nov 2026 (FARCH-004): the history pages as the member
          scrolls, and its rows are recycled rather than every page staying mounted. */}
      <ScrollEndFlashList
        data={entries}
        keyExtractor={(item) => item.entryId}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={tokens.color.primary[500]} />
        }
        onEndReached={() => {
          if (historyQuery.hasNextPage && !historyQuery.isFetchingNextPage) {
            void historyQuery.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.6}
        ListHeaderComponent={
          <Gutter className="py-5">

            {balanceQuery.isLoading || !balance ? (
              <View className="py-10 items-center">
                <ActivityIndicator size="small" color={tokens.color.primary[500]} />
              </View>
            ) : (
              <>
                {/* The balance. A count with a unit — never a currency. */}
                <View
                  style={{ backgroundColor: tokens.color.secondary[500] }}
                  className="rounded-2xl p-5 mt-5"
                  accessible
                  accessibilityLabel={`${balance.available.toLocaleString()} ${countNoun(balance.available, 'point')} available${balance.pending > 0 ? `, ${vestingSentence(balance.pending, balance.nextVestsAt)}` : ''}.`}
                >
                  {/*
                    "Reward points", not "Contribution points": no content
                    activity grants them — publishing and helping earn XP — so
                    the old name described the wrong thing.
                  */}
                  <Text className="text-white/75 text-[11px] font-bold uppercase tracking-widest mb-2">
                    Reward points
                  </Text>
                  <Text
                    className="text-white text-5xl font-bold tracking-tight"
                    style={{ fontVariant: ['tabular-nums'] }}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {balance.available.toLocaleString()}
                  </Text>

                  {/*
                    D-9: a grant vests a week after it lands, and until then it
                    can be neither converted nor spent. The number above is what
                    can; this is what is on its way.
                  */}
                  {balance.pending > 0 ? (
                    <Text className="text-white/70 text-[11px] font-bold mt-2">
                      {vestingSentence(balance.pending, balance.nextVestsAt)}
                    </Text>
                  ) : null}

                  <View className="flex-row mt-5 pt-4 border-t border-white/20">
                    <View className="flex-1">
                      <Text className="text-white/65 text-[11px] font-bold uppercase tracking-widest mb-1">
                        Earned in total
                      </Text>
                      <Text className="text-white text-sm font-bold">
                        {balance.lifetimeEarned.toLocaleString()}
                      </Text>
                    </View>
                    <View className="flex-1">
                      <Text className="text-white/65 text-[11px] font-bold uppercase tracking-widest mb-1">
                        Converted
                      </Text>
                      <Text className="text-white text-sm font-bold">
                        {balance.lifetimeConverted.toLocaleString()}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Progress toward the next threshold, when there is one. */}
                {balance.nextThreshold && balance.nextThresholdLabel ? (
                  <Card
                    className="mt-4"
                    accessible
                    accessibilityLabel={`${balance.nextThreshold - balance.available} ${countNoun(balance.nextThreshold - balance.available, 'point')} until ${balance.nextThresholdLabel}.`}
                  >
                    <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold mb-2">
                      {Math.max(0, balance.nextThreshold - balance.available).toLocaleString()} {countNoun(Math.max(0, balance.nextThreshold - balance.available), 'point')} until{' '}
                      {balance.nextThresholdLabel}
                    </Text>
                    <View
                      style={{ backgroundColor: tokens.color.neutral[200] }}
                      className="h-1.5 rounded-full overflow-hidden"
                      accessibilityRole="progressbar"
                    >
                      <View
                        style={{
                          backgroundColor: tokens.color.primary[500],
                          width: `${Math.min(100, (balance.available / balance.nextThreshold) * 100)}%`,
                        }}
                        className="h-full rounded-full"
                      />
                    </View>
                  </Card>
                ) : null}

                {/* Conversion. The rate is displayed from the policy; the value
                    of any specific conversion comes from the preview. */}
                <Button
                  label="Convert to wallet credit"
                  size="lg"
                  className="mt-4"
                  onPress={() => router.push('/wallet/rewards/convert')}
                  disabled={!canConvert}
                  accessibilityLabel={canConvert ? 'Convert points into wallet credit' : blockedText}
                />

                {policy && !canConvert ? (
                  <Text
                    style={{ color: tokens.color.text.placeholder }}
                    className="text-[11px] font-semibold text-center mt-2.5 leading-relaxed"
                  >
                    {blockedText}
                  </Text>
                ) : null}

                {/* What these are, in the words every screen uses — lib/reward-copy.ts. */}
                <Text
                  style={{ color: tokens.color.text.secondary }}
                  className="text-[11px] font-medium leading-relaxed mt-6"
                >
                  {POINTS_ARE_NOT_XP} {POINTS_CAN_CONVERT}
                </Text>

                <Text
                  style={{ color: tokens.color.text.primary }}
                  className="text-base font-bold tracking-tight mt-8 mb-1"
                  accessibilityRole="header"
                >
                  How you earned them
                </Text>

                <BleedScrollView
                  contentContainerStyle={{ flexDirection: 'row', alignItems: 'center' }}
                  className="mt-3 mb-1"
                  accessibilityRole="tablist"
                >
                  {REWARD_RANGES.map((option) => (
                    <Chip
                      key={option.key}
                      label={option.label}
                      selected={range === option.key}
                      onPress={() => setRange(option.key)}
                      size="sm"
                      accessibilityRole="tab"
                      accessibilityLabel={option.accessibilityLabel}
                      className="mr-2"
                    />
                  ))}
                </BleedScrollView>

                {range !== 'recent' && allEntries.length > entries.length ? (
                  <Text
                    style={{ color: tokens.color.text.placeholder }}
                    className="text-[11px] font-medium leading-relaxed mb-1"
                  >
                    In this period: {entries.length} of {allEntries.length} loaded {countNoun(allEntries.length, 'entry', 'entries')}.
                    Scroll to load more.
                  </Text>
                ) : null}
              </>
            )}
          </Gutter>
        }
        renderItem={renderReward}
        // A failed history read said "No points yet" (FARCH-007, 27 Nov 2026): the
        // empty branch was the only one there was.
        ListEmptyComponent={
          <ListState
            loading={historyQuery.isLoading}
            skeleton={<TransactionListSkeleton rows={5} spansScreen />}
            error={
              historyQuery.isError && historyQuery.error ? (
                <Gutter>
                  <FinancialErrorInline error={historyQuery.error as FinancialError} onRetry={historyQuery.refetch} />
                </Gutter>
              ) : null
            }
            isEmpty
            empty={{
              icon: 'sparkles-outline',
              title: 'No points yet',
              message: 'Publishing guides, writing reviews and helping others all earn points.',
            }}
          />
        }
        ListFooterComponent={
          historyQuery.isFetchingNextPage ? (
            <View className="py-6 items-center">
              <ActivityIndicator size="small" color={tokens.color.primary[500]} />
            </View>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function RewardRow({ entry }: { entry: RewardHistoryEntry }) {
  const { tokens, colorScheme } = useTheme();
  const isDark = colorScheme === 'dark';
  const { label, icon } = describeRewardSource(entry.source);
  const isNegative = entry.points < 0;

  return (
    <Gutter
      accessible
      accessibilityLabel={`${entry.reason}. ${isNegative ? 'minus ' : 'plus '}${Math.abs(entry.points)} ${countNoun(Math.abs(entry.points), 'point')}. ${formatRelativeTime(entry.occurredAt)}.`}
      style={{ borderBottomColor: tokens.color.border.default }}
      className="flex-row items-center border-b py-3.5"
    >
      <View
        style={{ backgroundColor: isDark ? tokens.color.surface.elevated : tokens.color.neutral[100] }}
        className="w-10 h-10 rounded-full items-center justify-center mr-3"
      >
        <Icon name={icon as never} size="xs" tone="secondary" />
      </View>

      <View className="flex-1 mr-3">
        <Text style={{ color: tokens.color.text.primary }} className="text-sm font-bold tracking-tight" numberOfLines={2}>
          {entry.reason}
        </Text>
        <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-semibold mt-0.5">
          {label} · {formatRelativeTime(entry.occurredAt)}
        </Text>
      </View>

      <Text
        style={{
          color: isNegative ? tokens.color.text.secondary : tokens.color.success.default,
          fontVariant: ['tabular-nums'],
        }}
        className="text-base font-bold tracking-tight"
      >
        {isNegative ? '−' : '+'}
        {Math.abs(entry.points).toLocaleString()}
      </Text>
    </Gutter>
  );
}
