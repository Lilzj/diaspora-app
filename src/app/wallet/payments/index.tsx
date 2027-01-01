// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Payment history (Frontend Phase 5)
//
// `GET /payment-intents?status&take`. One page, like every list on this
// platform except the statement — the endpoint binds `status` and `take` and
// no cursor. GAP-06.
//
// A payment is not a transaction. A payment is the attempt; a transaction is
// what the ledger recorded when it succeeded. A failed payment appears here and
// leaves no transaction at all, which is why this list exists separately from
// the transactions screen rather than being a filter on it.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndFlatList } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListEmpty, ListState } from '@/components/ListState';
import { Chip } from '@/components/Chip';
import { StatusPill } from '@/components/StatusPill';
import { useTheme } from '@/design-system';
import {
  AccessGate,
  AmountDisplay,
  FinancialErrorView,
  StatusBadge,
  TransactionListSkeleton,
} from '@/components/financial';
import { usePaymentHistory, useReceivedPayments } from '@/hooks/financial';
import { checkAccess, FinancialPermissions } from '@/lib/domain/financial-access';
import { describePaymentMethod, presentPaymentStatus } from '@/lib/domain/financial-status';
import { describeMoney, isZero } from '@/lib/domain/money';
import { useAuthStore } from '@/store/auth';
import { formatRelativeTime } from '@/utils/format';
import type { FinancialError } from '@/lib/transport/financial-errors';
import type { PaymentIntent } from '@/types/financial';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

/** What other members paid this one. A list of its own on the server, and no status of a payment. */
const RECEIVED = 'received';

const FILTERS: { key: string | undefined; label: string }[] = [
  { key: undefined, label: 'All' },
  { key: RECEIVED, label: 'Paid to you' },
  { key: 'Captured', label: 'Paid' },
  { key: 'Pending', label: 'In progress' },
  { key: 'Failed', label: 'Failed' },
  { key: 'Refunded', label: 'Refunded' },
];

const TAKE = 50;

export default function PaymentHistoryScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const [status, setStatus] = useState<string | undefined>(undefined);
  const [isRefreshing, setRefreshing] = useState(false);

  const isReceived = status === RECEIVED;
  const own = usePaymentHistory(isReceived ? undefined : status, TAKE);
  const received = useReceivedPayments(TAKE, isReceived);
  const query = isReceived ? received : own;

  const refusal = useMemo(
    () => checkAccess(FinancialPermissions.PaymentsRead, accountState, isAuthenticated),
    [accountState, isAuthenticated]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await query.refetch();
    setRefreshing(false);
  }, [query]);

  if (!refusal.allowed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Payments" showBack />
        <AccessGate refusal={refusal} />
      </SafeAreaView>
    );
  }

  const payments: { payment: PaymentIntent; from?: string }[] = isReceived
    ? (received.data ?? []).map(({ payment, otherParty }) => ({ payment, from: otherParty?.name ?? 'Another member' }))
    : (own.data ?? []).map((payment) => ({ payment }));

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="Payments" showBack />

      <View style={{ borderBottomColor: tokens.color.border.default }} className="border-b">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 12, gap: 8 }}
          accessibilityRole="tablist"
        >
          {FILTERS.map((option) => (
            <Chip
              key={option.label}
              label={option.label}
              selected={status === option.key}
              onPress={() => setStatus(option.key)}
              size="sm"
              accessibilityRole="tab"
              accessibilityLabel={`${option.label} payments`}
            />
          ))}
        </ScrollView>
      </View>

      <ListState
        loading={query.isLoading}
        skeleton={<TransactionListSkeleton rows={7} spansScreen />}
        error={
          query.isError && payments.length === 0 ? (
            <FinancialErrorView error={query.error as FinancialError} onRetry={query.refetch} />
          ) : null
        }
      >
        {/* Mounted when empty too, so pulling still refreshes an empty list. */}
        <ScrollEndFlatList
          data={payments}
          keyExtractor={(item) => item.payment.paymentIntentId}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={tokens.color.primary[500]}
            />
          }
          renderItem={({ item }) => <PaymentRow payment={item.payment} from={item.from} />}
          ListEmptyComponent={
            <ListEmpty
              icon="card-outline"
              title={isReceived ? 'Nobody has paid you yet' : status ? 'Nothing here' : 'No payments yet'}
              message={
                isReceived
                  ? 'When somebody pays you from their wallet for something you offer, it is listed here.'
                  : status
                  ? 'Try another filter to see your other payments.'
                  : 'Anything you pay for on Diaspora will be listed here, including attempts that did not go through.'
              }
            />
          }
          ListFooterComponent={
            payments.length >= TAKE ? (
              <Gutter className="py-6">
                <Text
                  style={{ color: tokens.color.text.placeholder }}
                  className="text-[11px] font-semibold text-center"
                >
                  Showing your {TAKE} most recent payments.
                </Text>
              </Gutter>
            ) : undefined
          }
        />
      </ListState>
    </SafeAreaView>
  );
}

/** `from` is who paid, for a payment that came in. */
function PaymentRow({ payment, from }: { payment: PaymentIntent; from?: string }) {
  const gutter = useScreenGutter();
  const { tokens, colorScheme } = useTheme();
  const isDark = colorScheme === 'dark';

  const status = presentPaymentStatus(payment.status);
  const method = from
    ? { label: `From ${from}`, icon: 'arrow-down-circle-outline' }
    : describePaymentMethod(payment.methodKind);
  const partiallyRefunded = !isZero(payment.refunded) && !isZero(payment.refundableRemaining);

  return (
    <TouchableOpacity
      onPress={() => router.push(`/wallet/payments/${payment.paymentIntentId}`)}
      activeOpacity={0.6}
      accessibilityRole="button"
      accessibilityLabel={`${payment.description}. ${from ? `From ${from}. ` : ''}${describeMoney(payment.amount)}. ${status.description} ${formatRelativeTime(payment.createdAt)}.`}
      accessibilityHint="Opens the full details of this payment"
      style={{ borderBottomColor: tokens.color.border.default, paddingHorizontal: gutter }}
      className="flex-row items-center border-b py-3.5"
    >
      <View
        style={{ backgroundColor: isDark ? tokens.color.surface.elevated : tokens.color.neutral[100] }}
        className="w-10 h-10 rounded-full items-center justify-center mr-3"
      >
        <Icon name={method.icon as never} size="xs" tone="secondary" />
      </View>

      <View className="flex-1 mr-3">
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-sm font-bold tracking-tight"
          numberOfLines={1}
        >
          {payment.description}
        </Text>
        <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-semibold mt-1">
          {method.label} · {formatRelativeTime(payment.createdAt)}
        </Text>
        <View className="mt-1.5 flex-row" style={{ gap: 6 }}>
          <StatusBadge status={status} size="sm" />
          {partiallyRefunded ? (
            <StatusPill tone="warning" label={from ? 'Part given back' : 'Part refunded'} size="sm" />
          ) : null}
        </View>
      </View>

      <AmountDisplay
        value={payment.amount}
        size="medium"
        tone={!status.isSettled ? 'muted' : from ? 'credit' : 'default'}
        signed={status.isSettled && from !== undefined}
      />
    </TouchableOpacity>
  );
}
