// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Creator revenue dashboard (Frontend Phase 7, §16 · §17)
//
// The most carefully hedged screen in the phase, because it is the one where
// getting it wrong means telling somebody they have money they do not.
//
// **All of this screen is now real.** The available balance is B15's — the
// actual wallet, the actual figure a withdrawal would draw on. The attribution
// beside it — which earning came from a sponsorship rather than a referral, what
// is pending versus cleared, the per-source breakdown — was CREATOR-GAP-008 and
// is now `Diaspora.Modules.Creator`, which records an earning against every
// payment the platform can attribute.
//
// **The markers came off at the call site, not by a flag.** `<SimulatedFigure>`
// gates on the build, not on the register, so leaving it here would have gone on
// stamping "simulated" over served figures in every development build. The
// `<PartiallyRealNotice>` went with it: there is no longer a split for it to
// name. Both are still used by `creator/sponsored.tsx`, where the split is real.
//
// §17's rule — "Do not represent pending revenue as available money" — is
// enforced three times over: separate fields on the DTO, separate cells with
// separate tones in `<RevenueHeadline>`, and no addition anywhere in this file.
// The screen never computes a total; the only totals shown are the server's.
//
// Every earning pages, so the screen is one FlashList (FARCH-004, 27 Nov 2026):
// the earnings are its rows, recycled rather than every page staying mounted.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { fixedColours, useTheme } from '@/design-system';
import { useAuthStore } from '@/store/auth';
import {
  CreatorCard,
  CreatorScreen,
  CreatorSection,
  EarningRow,
  PayoutRow,
  RevenueBreakdown,
  RevenueHeadline,
} from '@/components/creator-economy';
import { CreatorCardSlice } from '@/components/creator-economy/CreatorCardSlice';
import { AmountDisplay, FinancialErrorInline, LabelledAmount } from '@/components/financial';
import { ListState } from '@/components/ListState';
import { useCreatorAccess, useCreatorEarnings, useCreatorRevenue } from '@/hooks/creator-economy';
import { useWithdrawals } from '@/hooks/financial';
import { checkCreatorAccess, CreatorCapabilities } from '@/lib/domain/creator-access';
import { earningDestination, presentEarningState } from '@/lib/domain/creator-economy';
import { trackCreatorEvent } from '@/lib/platform/creator-analytics';
import { CREATOR_EARNING_FILTER_STATES } from '@/types/creator-economy';
import type { CreatorEarning } from '@/types/creator-economy';
import type { FinancialError } from '@/lib/transport/financial-errors';

/** Stable, so an empty list is the same empty list on every render. */
const NO_EARNINGS: CreatorEarning[] = [];

export default function CreatorRevenueScreen() {
  const { tokens } = useTheme();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const [stateFilter, setStateFilter] = useState<string | undefined>(undefined);
  const [sourceFilter, setSourceFilter] = useState<string | undefined>(undefined);
  const [isRefreshing, setRefreshing] = useState(false);

  const revenue = useCreatorRevenue();
  const earnings = useCreatorEarnings({ state: stateFilter, source: sourceFilter });
  const payouts = useWithdrawals();
  const access = useCreatorAccess();

  useEffect(() => {
    trackCreatorEvent('creator.revenue.viewed');
  }, []);

  const refusal = checkCreatorAccess(CreatorCapabilities.ViewRevenue, {
    accountState,
    isAuthenticated,
    creatorStatus: access.creatorStatus,
  });

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    revenue.refetch();
    void payouts.refetch();
    await earnings.refetch();
    setRefreshing(false);
  }, [earnings, payouts, revenue]);

  // What an earning opens, and what it used to.
  //
  // This opened `/wallet/transactions/{earning.transactionId}` and the screen
  // answered "We could not find that transaction" for every row. A donation
  // capture posts clearing to platform revenue: the earner owns neither leg and
  // did not initiate the payment, so the server 404s — deliberately, so an
  // identifier cannot be used to discover a transaction exists. The tap was an
  // affordance that could only fail, and the server no longer serves the field.
  //
  // The campaign is what the earner does own and can open, and it is what they
  // are looking for anyway: "who gave me a thousand pounds" is answered by the
  // campaign page, not by a payment record.
  const openEarning = useCallback((earning: CreatorEarning) => {
    const destination = earningDestination(earning);

    if (!destination) {
      return;
    }

    trackCreatorEvent('creator.revenue.subject_opened', {
      source: String(earning.source),
      subjectType: String(earning.subjectType),
    });

    router.push(destination as never);
  }, []);

  const summary = revenue.summary;
  const wallet = revenue.wallet;

  // The earnings, once the first page is in: until then the list's loading and
  // its error stand in for them, as they did.
  const earningRows = earnings.isLoading ? NO_EARNINGS : earnings.earnings;
  const moreEarnings = earningRows.length > 0 && earnings.hasNextPage;

  // One earning, in its slice of the card the rows share. The last row closes the
  // card unless "Load more" follows, so the rows redraw when either changes.
  const renderEarning = useCallback(
    ({ item, index }: ListRenderItemInfo<CreatorEarning>) => (
      <View className="px-5">
        <CreatorCardSlice first={index === 0} last={index === earningRows.length - 1 && !moreEarnings}>
          <View className="px-4">
            <EarningRow earning={item} onPress={earningDestination(item) ? openEarning : undefined} />
          </View>
        </CreatorCardSlice>
      </View>
    ),
    [earningRows, moreEarnings, openEarning]
  );

  return (
    <CreatorScreen
      title="Revenue"
      subtitle="What you have earned, and what has cleared"
      availability={{ isEnabled: revenue.isEnabled, refusal }}
      load={{
        isLoading: revenue.isLoading,
        error: revenue.error,
        onRetry: revenue.refetch,
        onRefresh: handleRefresh,
        isRefreshing,
      }}
      list={{
        data: earningRows,
        keyExtractor: (earning) => earning.earningId,
        renderItem: renderEarning,
        ListEmptyComponent: (
          <View className="px-5">
            <ListState
              loading={earnings.isLoading}
              loadingLabel="Loading your earnings"
              error={
                /*
                  **A failure is not an empty list, and this rendered it as one.**

                  The branch below keys on `earnings.length === 0`, which is equally
                  true when the request never succeeded. `GET /creators/me/earnings`
                  answered 500 for every call — an untranslatable LINQ expression —
                  and this screen told the member "Nothing here. Donations and shares
                  of what people buy against your work will appear here as you earn
                  them", beside a summary that said they had earned a thousand
                  pounds.

                  Two reads of the same data disagreeing on one screen, with the
                  wrong one presented as calm and the right one as an error nobody
                  saw. The retry matters too: without it a member's only recovery
                  from a transient failure was to guess that pulling to refresh
                  might help.
                */
                earnings.error && earnings.earnings.length === 0 ? (
                  <View className="py-6">
                    <FinancialErrorInline error={earnings.error} onRetry={() => earnings.refetch()} />
                  </View>
                ) : null
              }
              isEmpty
              empty={{
                icon: 'cash-outline',
                title: 'Nothing here',
                message:
                  stateFilter || sourceFilter
                    ? 'No earnings match that filter.'
                    : 'Donations and shares of what people buy against your work will appear here as you earn them.',
                action:
                  stateFilter || sourceFilter
                    ? {
                        label: 'Clear filters',
                        onPress: () => {
                          setStateFilter(undefined);
                          setSourceFilter(undefined);
                        },
                      }
                    : undefined,
              }}
            />
          </View>
        ),
        ListFooterComponent: (
          <View className="px-5">
            {/* The card closes with its next page, then the section's own margin. */}
            <View className="mb-6">
              {moreEarnings ? (
                <CreatorCardSlice last>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Load more earnings"
                    accessibilityState={{ busy: earnings.isFetchingNextPage }}
                    disabled={earnings.isFetchingNextPage}
                    onPress={() => earnings.fetchNextPage()}
                    className="py-4 items-center"
                  >
                    <Text
                      style={{ color: tokens.color.primary[500] }}
                      className="text-[11px] font-bold uppercase tracking-wider"
                    >
                      {earnings.isFetchingNextPage ? 'Loading…' : 'Load more'}
                    </Text>
                  </Pressable>
                </CreatorCardSlice>
              ) : null}
            </View>

            {/* ── Money lives in the wallet ────────────────────────────────── */}
            <CreatorSection
              title="Payouts"
              subtitle="Money you have moved out of Diaspora"
            >
              <ListState
                loading={payouts.isLoading}
                loadingLabel="Loading your payouts"
                error={
                  payouts.error && (payouts.data?.length ?? 0) === 0 ? (
                    <View className="py-6">
                      <FinancialErrorInline error={payouts.error as FinancialError} onRetry={() => void payouts.refetch()} />
                    </View>
                  ) : null
                }
                isEmpty={(payouts.data?.length ?? 0) === 0}
                empty={{
                  icon: 'arrow-up-circle-outline',
                  title: 'You have not withdrawn anything yet',
                  message:
                    'When you move money out of your Diaspora wallet, each payout appears here with what arrived and where it went.',
                  action: { label: 'Withdraw', onPress: () => router.push('/wallet/withdraw') },
                }}
              >
                <CreatorCard padded={false}>
                  <View className="px-4">
                    {payouts.data?.map((payout) => (
                      <PayoutRow key={payout.withdrawalId} payout={payout} />
                    ))}
                  </View>
                </CreatorCard>
              </ListState>
            </CreatorSection>

            <CreatorSection title="Your money">
              <CreatorCard padded={false}>
                <WalletLink
                  icon="wallet-outline"
                  label="Wallet"
                  hint="Balance, statement and receipts"
                  onPress={() => router.push('/wallet')}
                />
                <WalletLink
                  icon="swap-horizontal-outline"
                  label="Transactions"
                  hint="Every movement, from Diaspora"
                  onPress={() => router.push('/wallet/transactions')}
                />
                <WalletLink
                  icon="arrow-up-circle-outline"
                  label="Withdraw"
                  hint="Move money out of your wallet"
                  onPress={() => router.push('/wallet/withdraw')}
                />
                <WalletLink
                  icon="receipt-outline"
                  label="Billing"
                  hint="What you have paid Diaspora"
                  onPress={() => router.push('/monetization/billing')}
                  isLast
                />
              </CreatorCard>
            </CreatorSection>

            {summary ? (
              <Text
                style={{ color: tokens.color.text.disabled }}
                className="text-[11px] font-semibold text-center mb-4 leading-relaxed"
              >
                Totalled {new Date(summary.generatedAt).toLocaleTimeString()}. Your wallet balance is
                live.
              </Text>
            ) : null}
          </View>
        ),
      }}
    >
      {/* Above the rows. "Every earning" closes in the footer, which draws its margin. */}
      <View className="px-5 pt-5 -mb-6">
        {/* ── Headline ─────────────────────────────────────────────────── */}
        <View>
          {wallet ? (
            <RevenueHeadline
              available={wallet.available}
              pending={summary?.pending ?? null}
              isAvailableReal
              onOpenWallet={() => {
                trackCreatorEvent('creator.revenue.wallet_opened');
                router.push('/wallet');
              }}
            />
          ) : (
            <CreatorCard>
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-[13px] font-semibold leading-relaxed"
              >
                You do not have a wallet yet. One is created when your Diaspora verification is
                approved.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open the Trust Centre to verify"
                onPress={() => router.push('/profile/trust-center')}
                style={{ backgroundColor: tokens.color.primary[500] }}
                className="self-start rounded-full px-4 py-2.5 mt-3"
              >
                <Text className="text-white text-[11px] font-bold uppercase tracking-wider">
                  Verify
                </Text>
              </Pressable>
            </CreatorCard>
          )}
        </View>

        {/* ── The four figures ─────────────────────────────────────────── */}
        {summary ? (
          <CreatorSection
            title="Where you stand"
            subtitle={`${summary.currentPeriodLabel.toLowerCase()} and lifetime`}
          >
            <CreatorCard>
              <Text
                style={{ color: tokens.color.text.placeholder }}
                className="text-[11px] font-bold uppercase tracking-widest mb-4"
              >
                Attribution
              </Text>

              <View className="flex-row flex-wrap -mx-2">
                <View className="w-1/2 px-2 mb-4">
                  <LabelledAmount
                    label={summary.currentPeriodLabel}
                    value={summary.currentPeriod}
                    size="medium"
                  />
                </View>
                <View className="w-1/2 px-2 mb-4">
                  <LabelledAmount
                    label="Lifetime"
                    value={summary.lifetimeEarned}
                    size="medium"
                  />
                </View>
                {/* The waiting period is Diaspora's rule and Diaspora states it. A
                    client holding its own copy of the number would promise a date the
                    platform had already changed. */}
                <View className="w-1/2 px-2">
                  <LabelledAmount
                    label="Pending"
                    value={summary.pending}
                    size="small"
                    tone="muted"
                    hint={
                      summary.clearingDays
                        ? `Clears ${summary.clearingDays} days after it is earned`
                        : 'Not yours to withdraw yet'
                    }
                  />
                </View>
                <View className="w-1/2 px-2">
                  {/*
                    **"Paid out" used to sit here, and it was a figure that could
                    not move.** It reads earnings in the `Paid` state, which is
                    reached by attaching one to a bank payout — and nothing does
                    that. It showed GBP 0.00 directly above a Payouts section
                    listing real withdrawals, so the two halves of one screen
                    disagreed about whether the member had been paid.

                    Cleared is what the earnings ledger actually knows: money
                    that has finished its waiting period and been paid into the
                    member's wallet. What has left Diaspora is the Payouts
                    section's question, and it is the only one that answers it.
                  */}
                  <LabelledAmount
                    label="Cleared"
                    value={summary.available}
                    size="small"
                    tone="muted"
                    hint="Paid into your wallet"
                  />
                </View>
              </View>

              {summary.processing.minorUnits > 0 ? (
                <View
                  style={{ backgroundColor: tokens.color.info.surface }}
                  className="flex-row items-center rounded-xl p-3 mt-4"
                >
                  <Ionicons name="sync-outline" size={15} color={tokens.color.info.default} />
                  <Text
                    style={{ color: tokens.color.text.primary }}
                    className="text-[11px] font-semibold ml-2 flex-1"
                  >
                    On its way to your payout destination
                  </Text>
                  <AmountDisplay value={summary.processing} size="small" />
                </View>
              ) : null}

              {/* Shown rather than netted away, because the lifetime figure above
                  deliberately excludes it. Without this row a creator whose
                  sponsorship was refunded sees a total that dropped for no stated
                  reason. */}
              {summary.reversed && summary.reversed.minorUnits > 0 ? (
                <View
                  style={{ backgroundColor: tokens.color.surface.elevated }}
                  className="flex-row items-center rounded-xl p-3 mt-2"
                >
                  <Ionicons
                    name="arrow-undo-outline"
                    size={15}
                    color={tokens.color.text.placeholder}
                  />
                  <Text
                    style={{ color: tokens.color.text.secondary }}
                    className="text-[11px] font-semibold ml-2 flex-1"
                  >
                    Refunded or reversed. Not counted in your lifetime total.
                  </Text>
                  <AmountDisplay value={summary.reversed} size="small" />
                </View>
              ) : null}

              {/* Diaspora sums one currency and says so. Dropping the flag would
                  turn an honest partial total into a wrong complete one. */}
              {summary.hasOtherCurrencies ? (
                <Text
                  style={{ color: tokens.color.text.placeholder }}
                  className="text-[11px] font-bold mt-3 leading-relaxed"
                >
                  These totals are in {summary.currency}. You have earned in other currencies too,
                  and Diaspora does not add currencies together.
                </Text>
              ) : null}
            </CreatorCard>
          </CreatorSection>
        ) : null}

        {/* ── Breakdown ────────────────────────────────────────────────── */}
        {summary ? (
          <CreatorSection
            title="Where it came from"
            subtitle="Percentages are Diaspora's, not worked out on your phone"
          >
            <CreatorCard>
              <RevenueBreakdown
                summary={summary}
                onSelectSource={(source) => {
                  trackCreatorEvent('creator.revenue.source_viewed', { source });
                  setSourceFilter((current) => (current === source ? undefined : source));
                }}
              />
            </CreatorCard>
          </CreatorSection>
        ) : null}

        {/* ── Filters ──────────────────────────────────────────────────── */}
        <CreatorSection
          title="Every earning"
          subtitle={
            sourceFilter
              ? `Filtered to ${sourceFilter}. Tap the source again to clear.`
              : 'Newest first'
          }
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingRight: 16, paddingBottom: 12 }}
          >
            <FilterChip
              label="All"
              isActive={!stateFilter}
              onPress={() => setStateFilter(undefined)}
            />
            {CREATOR_EARNING_FILTER_STATES.map((state) => (
              <FilterChip
                key={state}
                label={presentEarningState(state).label}
                isActive={stateFilter === state}
                onPress={() => setStateFilter((current) => (current === state ? undefined : state))}
              />
            ))}
          </ScrollView>
        </CreatorSection>
      </View>
    </CreatorScreen>
  );
}

function FilterChip({
  label,
  isActive,
  onPress,
}: {
  label: string;
  isActive: boolean;
  onPress: () => void;
}) {
  const { tokens } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={`Filter by ${label}`}
      onPress={onPress}
      style={{
        backgroundColor: isActive ? tokens.color.primary[500] : tokens.color.surface.card,
        borderColor: isActive ? tokens.color.primary[500] : tokens.color.border.default,
      }}
      className="rounded-full border px-3 py-1.5 mr-2"
    >
      <Text
        style={{ color: isActive ? fixedColours.white : tokens.color.text.secondary }}
        className="text-[11px] font-bold"
      >
        {label}
      </Text>
    </Pressable>
  );
}

function WalletLink({
  icon,
  label,
  hint,
  onPress,
  isLast = false,
}: {
  icon: string;
  label: string;
  hint: string;
  onPress: () => void;
  isLast?: boolean;
}) {
  const { tokens } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}.`}
      onPress={onPress}
      style={{
        borderBottomColor: tokens.color.border.default,
        borderBottomWidth: isLast ? 0 : 1,
      }}
      className="flex-row items-center px-4 py-3.5"
    >
      <Ionicons name={icon as never} size={17} color={tokens.color.text.secondary} />
      <View className="flex-1 mx-3">
        <Text style={{ color: tokens.color.text.primary }} className="text-[13px] font-bold">
          {label}
        </Text>
        <Text
          style={{ color: tokens.color.text.placeholder }}
          className="text-[11px] font-semibold mt-0.5"
        >
          {hint}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={tokens.color.text.placeholder} />
    </Pressable>
  );
}
