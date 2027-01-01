// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Placement detail (Frontend Phase 5)
//
// What every `billing.placement.*` notice opens: `/wallet/placements/{placementid}`.
//
// The placement is found in `GET /placements/me`, which the purchases screen has
// read already. Everything that can be done with it is on the page in
// `monetization/promotions/[id].tsx`, which this one leads to.
//
// Cancelling stops the placement. It does *not* promise a refund: B15 puts that
// decision in the refund-window policy, and `CancelPlacementRequest` has no
// refund flag precisely so a client cannot imply one. The confirmation dialog
// says so rather than leaving somebody to find out.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Icon } from '@/components/Icon';
import { ListGroup, ListRow } from '@/components/ListRow';
import { useTheme } from '@/design-system';
import {
  AccessGate,
  FinancialErrorInline,
  FinancialErrorView,
  ReviewDetailRow,
  StatusBanner,
} from '@/components/financial';
import { useCancelPlacement, useMyPlacements } from '@/hooks/financial';
import { useMonetizationCatalog } from '@/hooks/monetization';
import { checkAccess, FinancialPermissions } from '@/lib/domain/financial-access';
import { describeSubjectType, presentPlacementStatus } from '@/lib/domain/financial-status';
import { describePlacementKind, promotionDates, stopWords } from '@/lib/domain/monetization-catalog';
import { FinancialError, toFinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { formatRelativeTime } from '@/utils/format';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';
import { dateWords } from '@/lib/domain/date-words';

/** The list read, held while the app believes it is offline: no answer yet, and no failure. */
const HELD_READ = new FinancialError({
  kind: 'offline',
  message: 'You are offline.',
  hint: 'This promotion will open by itself when you are back online.',
  isRetryable: false,
  isTerminal: false,
  isIndeterminate: false,
});

export default function PlacementDetailScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { showAlert, showToast } = useNotification();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const query = useMyPlacements();
  const { data: products } = useMonetizationCatalog();
  const cancel = useCancelPlacement();
  const [error, setError] = useState<FinancialError | null>(null);

  // `useMyPlacements` sends nothing to an account below this, so the list it ends with is not an
  // answer either: say why, as the purchases screen does.
  const refusal = useMemo(
    () => checkAccess(FinancialPermissions.PurchasesRead, accountState, isAuthenticated),
    [accountState, isAuthenticated]
  );

  const placement = useMemo(
    () => query.data?.find((item) => item.placementId === id),
    [query.data, id]
  );

  const handleCancel = useCallback(() => {
    if (!placement) return;

    showAlert({
      type: 'warning',
      title: 'Stop this promotion?',
      message: stopWords(placement),
      buttons: [
        { text: placement.isActive ? 'Keep it running' : 'Keep it', style: 'cancel' },
        {
          text: 'Stop promotion',
          style: 'destructive',
          onPress: async () => {
            setError(null);
            try {
              await cancel.mutateAsync({ placementId: placement.placementId });
              showToast({ type: 'success', title: 'Promotion stopped' });
            } catch (cause) {
              setError(toFinancialError(cause, 'mutating'));
            }
          },
        },
      ],
    });
  }, [placement, cancel, showAlert, showToast]);

  if (!refusal.allowed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Promotion" showBack />
        <AccessGate refusal={refusal} />
      </SafeAreaView>
    );
  }

  if (query.isLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Promotion" showBack />
        <View className="flex-1 items-center justify-center">
          <Text style={{ color: tokens.color.text.placeholder }} className="text-sm font-semibold">
            Loading…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // There is no promotion to show. That the member's list was read without it is the only thing
  // that says it is not theirs; a list that failed, or is held while the app believes it is
  // offline, says nothing about it either way. This said "We could not find that promotion" for
  // all three (20 Dec 2026).
  const unread = query.isError ? (query.error as FinancialError) : query.isSuccess ? null : HELD_READ;

  if (!placement && unread) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Promotion" showBack />
        <FinancialErrorView error={unread} onRetry={() => void query.refetch()} />
      </SafeAreaView>
    );
  }

  if (!placement) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Promotion" showBack />
        <FinancialErrorView
          error={
            new FinancialError({
              kind: 'notFound',
              message: 'We could not find that promotion.',
              hint: 'It may have finished and been removed from your list.',
              isRetryable: false,
              isTerminal: true,
              isIndeterminate: false,
            })
          }
          action={{ label: 'See your purchases', onPress: () => router.replace('/wallet/purchases') }}
        />
      </SafeAreaView>
    );
  }

  const status = presentPlacementStatus(placement.status);
  const isScheduled = placement.status === 'Scheduled';
  const canStop = placement.isActive || isScheduled || placement.status === 'Paused';
  const waitsForPayment = isScheduled && placement.isPaid === false;
  const [starts] = promotionDates(placement);
  const productName = products?.find((product) => product.code === placement.productCode)?.name;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="Promotion" showBack />

      <ScrollEndScrollView contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: insets.bottom + 40 }}>
        <View className="items-center py-4">
          <View
            style={{ backgroundColor: tokens.color.neutral[100] }}
            className="w-16 h-16 rounded-full items-center justify-center mb-4"
          >
            <Icon name="flash-outline" size="lg" tone="primary" />
          </View>
          <Text
            style={{ color: tokens.color.text.primary }}
            className="text-xl font-bold text-center tracking-tight"
            accessibilityRole="header"
          >
            {describePlacementKind(placement.kind).label}
          </Text>
          <Text style={{ color: tokens.color.text.secondary }} className="text-sm font-semibold text-center mt-1">
            on {describeSubjectType(placement.subjectType)}
          </Text>
        </View>

        <StatusBanner
          status={status}
          detail={
            waitsForPayment
              ? 'It starts as soon as its payment comes in, and has all its days from then.'
              : isScheduled && starts
                ? `It starts on ${dateWords(starts.at)}.`
                : placement.isActive && placement.endsAt
                  ? `Running until ${dateWords(placement.endsAt)}.`
                  : null
          }
        />

        <Card className="mt-4">
          {promotionDates(placement).map(({ label, at }) => (
            <ReviewDetailRow key={label} label={label} value={formatRelativeTime(at)} />
          ))}
          {productName ? <ReviewDetailRow label="What you bought" value={productName} /> : null}
          {/* The weight is what the ranking engine actually reads. Shown as a
              multiplier rather than a raw number, because "1.6" means nothing
              and "1.6× more visible" means something. */}
          <ReviewDetailRow label="Visibility" value={`${placement.priorityWeight}× normal`} />
          {placement.countryCode ? <ReviewDetailRow label="Country" value={placement.countryCode} /> : null}
        </Card>

        <ListGroup className="mt-4">
          <ListRow
            icon="options-outline"
            title={waitsForPayment ? 'Finish the payment' : canStop ? 'Add days or pause it' : 'Promote it again'}
            onPress={() => router.push(`/monetization/promotions/${placement.placementId}`)}
            accessibilityLabel={`${
              waitsForPayment ? 'Finish the payment' : canStop ? 'Add days or pause it' : 'Promote it again'
            }. Opens the page of this promotion.`}
          />
        </ListGroup>

        {error ? (
          <View className="mt-4">
            <FinancialErrorInline error={error} />
          </View>
        ) : null}

        {canStop ? (
          <TouchableOpacity
            onPress={handleCancel}
            disabled={cancel.isPending}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Stop this promotion"
            accessibilityState={{ disabled: cancel.isPending }}
            style={{ borderColor: tokens.color.error.default }}
            className="h-12 rounded-full border items-center justify-center mt-8"
          >
            <Text style={{ color: tokens.color.error.default }} className="text-xs font-bold uppercase tracking-wider">
              {cancel.isPending ? 'Stopping…' : 'Stop promotion'}
            </Text>
          </TouchableOpacity>
        ) : null}
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}
