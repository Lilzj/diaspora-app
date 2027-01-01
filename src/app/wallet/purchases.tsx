// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Purchases and placements (Frontend Phase 5)
//
// `GET /purchases` and `GET /placements/me` in one screen, because from a
// member's point of view they are one thing: "what have I paid to promote, and
// is it running".
//
// They are separate on the backend for a reason worth preserving in the copy.
// A **purchase** is the money; a **placement** is what the money bought and how
// long it lasts. A purchase can complete while its placement is still
// `Scheduled`, and a placement can expire long after the purchase settled —
// B15 activates on capture and expires on a sweep.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListState } from '@/components/ListState';
import { useTheme } from '@/design-system';
import {
  AccessGate,
  AmountDisplay,
  FinancialErrorInline,
  FinancialErrorView,
  StatusBadge,
  TransactionListSkeleton,
} from '@/components/financial';
import { describeTiming } from '@/components/monetization';
import { useMyPlacements, usePurchases } from '@/hooks/financial';
import { useMonetizationCatalog } from '@/hooks/monetization';
import { checkAccess, FinancialPermissions } from '@/lib/domain/financial-access';
import {
  describeSubjectType,
  presentPlacementStatus,
  presentPurchaseStatus,
} from '@/lib/domain/financial-status';
import { purchaseName, toPromotion } from '@/lib/domain/monetization-catalog';
import { useAuthStore } from '@/store/auth';
import { formatRelativeTime } from '@/utils/format';
import type { FinancialError } from '@/lib/transport/financial-errors';
import type { MonetizationPurchase, Placement } from '@/types/financial';
import { Card } from '@/components/Card';
import { ListGroup, ListRow } from '@/components/ListRow';
import { useScreenGutter } from '@/components/layout/gutter';

export default function PurchasesScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const purchasesQuery = usePurchases();
  const placementsQuery = useMyPlacements();
  // Only for the names of what was bought.
  const { data: products } = useMonetizationCatalog();
  const [isRefreshing, setRefreshing] = useState(false);

  const refusal = useMemo(
    () => checkAccess(FinancialPermissions.PurchasesRead, accountState, isAuthenticated),
    [accountState, isAuthenticated]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([purchasesQuery.refetch(), placementsQuery.refetch()]);
    setRefreshing(false);
  }, [purchasesQuery, placementsQuery]);

  if (!refusal.allowed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Purchases" showBack />
        <AccessGate refusal={refusal} />
      </SafeAreaView>
    );
  }

  const purchases = purchasesQuery.data ?? [];
  const placements = placementsQuery.data ?? [];
  const running = placements.filter((placement) => placement.isActive);
  const waiting = placements.filter(
    (placement) => !placement.isActive && (placement.status === 'Scheduled' || placement.status === 'Paused')
  );
  const finished = placements.filter((placement) => !running.includes(placement) && !waiting.includes(placement));

  const isEmpty = purchases.length === 0 && placements.length === 0;
  const readError = (purchasesQuery.error ?? placementsQuery.error) as FinancialError | null;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="Purchases" showBack />

      <ScrollEndScrollView
        contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: insets.bottom + 40 }}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={tokens.color.primary[500]} />
        }
      >
        {/* Two reads, one list. With nothing to show, either one failing is the
            screen's error, where it used to read as "You have not bought anything
            yet"; with rows to show, a failed read is said above them. */}
        <ListState
          loading={purchasesQuery.isLoading || placementsQuery.isLoading}
          skeleton={<TransactionListSkeleton rows={5} />}
          error={isEmpty && readError ? <FinancialErrorView error={readError} onRetry={() => void handleRefresh()} /> : null}
          isEmpty={isEmpty}
          empty={{
            icon: 'bag-handle-outline',
            title: 'You have not bought anything yet',
            message:
              'Boosts, featured placements and premium listings you buy will be listed here, along with how long each one runs for.',
          }}
        >
          <>
            {purchasesQuery.isError && purchasesQuery.error && purchases.length === 0 ? (
              <View className="mb-4">
                <FinancialErrorInline
                  error={purchasesQuery.error as FinancialError}
                  onRetry={purchasesQuery.refetch}
                />
              </View>
            ) : null}

            {placementsQuery.isError && placementsQuery.error ? (
              <View className="mb-4">
                <FinancialErrorInline
                  error={placementsQuery.error as FinancialError}
                  onRetry={placementsQuery.refetch}
                />
              </View>
            ) : null}

            {running.length > 0 ? (
              <>
                <SectionHeading title="Running now" />
                <ListGroup>
                  {running.map((placement) => (
                    <PlacementCard key={placement.placementId} placement={placement} />
                  ))}
                </ListGroup>
              </>
            ) : null}

            {waiting.length > 0 ? (
              <>
                <SectionHeading title="Not running at the moment" spacedAbove={running.length > 0} />
                <ListGroup>
                  {waiting.map((placement) => (
                    <PlacementCard key={placement.placementId} placement={placement} />
                  ))}
                </ListGroup>
              </>
            ) : null}

            {purchases.length > 0 ? (
              <>
                <SectionHeading
                  title="Everything you have bought"
                  spacedAbove={running.length > 0 || waiting.length > 0}
                />
                <Card padding="none" className="overflow-hidden">
                  {purchases.map((purchase) => (
                    <PurchaseRow
                      key={purchase.purchaseId}
                      purchase={purchase}
                      name={purchaseName(purchase, products)}
                    />
                  ))}
                </Card>
              </>
            ) : null}

            {finished.length > 0 ? (
              <>
                <SectionHeading title="Finished" spacedAbove />
                <ListGroup>
                  {finished.map((placement) => (
                    <PlacementCard key={placement.placementId} placement={placement} />
                  ))}
                </ListGroup>
              </>
            ) : null}
          </>
        </ListState>
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}

function SectionHeading({ title, spacedAbove }: { title: string; spacedAbove?: boolean }) {
  const { tokens } = useTheme();

  return (
    <Text
      style={{ color: tokens.color.text.primary }}
      className={`text-base font-bold tracking-tight mb-3 ${spacedAbove ? 'mt-8' : ''}`}
      accessibilityRole="header"
    >
      {title}
    </Text>
  );
}

function PlacementCard({ placement }: { placement: Placement }) {
  const status = presentPlacementStatus(placement.status);
  const timing = describeTiming(toPromotion(placement));

  return (
    <ListRow
      icon="flash-outline"
      title={`${placement.kind} · ${describeSubjectType(placement.subjectType)}`}
      subtitle={timing.label}
      trailing={<StatusBadge status={status} size="sm" />}
      onPress={() => router.push(`/wallet/placements/${placement.placementId}`)}
      accessibilityLabel={`${placement.kind} on ${describeSubjectType(placement.subjectType)}. ${status.description} ${timing.spoken}.`}
    />
  );
}

function PurchaseRow({ purchase, name }: { purchase: MonetizationPurchase; name: string }) {
  const { tokens } = useTheme();
  const status = presentPurchaseStatus(purchase.status);

  return (
    <View
      accessible
      accessibilityLabel={`${name}. ${status.description} ${formatRelativeTime(purchase.createdAt)}.`}
      style={{ borderBottomColor: tokens.color.border.default }}
      className="flex-row items-center border-b px-4 py-3.5"
    >
      <View className="flex-1 mr-3">
        <Text style={{ color: tokens.color.text.primary }} className="text-sm font-bold tracking-tight">
          {name}
        </Text>
        <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-semibold mt-0.5">
          {describeSubjectType(purchase.subjectType)} · {formatRelativeTime(purchase.createdAt)}
        </Text>
        <View className="mt-1.5">
          <StatusBadge status={status} size="sm" />
        </View>
      </View>

      <View className="items-end">
        <AmountDisplay value={purchase.paid} size="medium" tone={status.isSettled ? 'default' : 'muted'} />
        {purchase.discount.minorUnits > 0 ? (
          <Text style={{ color: tokens.color.success.default }} className="text-[11px] font-bold mt-0.5">
            {purchase.promotionCode ?? 'Discount'} applied
          </Text>
        ) : null}
      </View>
    </View>
  );
}
