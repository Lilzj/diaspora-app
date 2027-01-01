// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Promotion detail and management (Frontend Phase 6)
//
// The management screen for one placement: status, dates, what was paid, what it
// is doing, and the four things a member can want to do with it.
//
// Real: the placement, its status and dates, the purchase behind it, the payment
// and the cancellation (`DELETE /placements/{id}`).
//
// Real since B15.1, and the reason this header shrank: pause, resume
// (MON-GAP-005) and the renewal itself (MON-GAP-004).
//
//   · Pause and resume call `POST /placements/{id}/pause` and `/resume`. They
//     move no money, so their answer is authoritative the moment it arrives.
//     The paused days are banked and handed back on resume — which is why this
//     screen shows no countdown while a promotion is paused: `endsAt` is a date
//     that is going to move.
//   · Renewal calls `POST /placements/{id}/renew`, which **extends this
//     placement** rather than queueing a second one behind it. It is paid for in
//     the same sheet as a first purchase, which shows the price first and says
//     what became of the payment (1 Jan 2027). Until then a press ordered the
//     days at once, and no provider was ever asked for the money.
//
// There is no switch for renewing by itself. The backend stores that wish
// (`PUT /placements/{id}/auto-renew`) and nothing acts on it, so the switch that
// stood here promised days that nobody bought. It comes back with the thing that
// does it.
//
// Still not real, and marked: the performance panel (MON-GAP-002).
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useTheme } from '@/design-system';
import { FinancialErrorInline, FinancialErrorView, PaymentSheet, StatusBadge } from '@/components/financial';
import {
  MonetizationEmpty,
  MonetizationSection,
  PerformancePanel,
  describeTiming,
} from '@/components/monetization';
import {
  usePausePromotion,
  usePromotion,
  usePromotionPackages,
  useRenewPromotion,
  useResumePromotion,
} from '@/hooks/monetization';
import { usePlacementPerformance } from '@/hooks/monetization-gaps';
import { useCancelPlacement } from '@/hooks/financial';
import { usePricing } from '@/providers/pricing-provider';
import { presentPlacementStatus, presentPurchaseStatus } from '@/lib/domain/financial-status';
import { describePlacementKind, promotionDates, stopWords } from '@/lib/domain/monetization-catalog';
import { toFinancialError, type FinancialError } from '@/lib/transport/financial-errors';
import { useLocationStore } from '@/store/location';
import type { PaymentIntent, PaymentMethodKind } from '@/types/financial';
import { useNotification } from '@/providers/notification-provider';
import { Icon, type IconName } from '@/components/Icon';
import { Card } from '@/components/Card';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';
import { dateWords } from '@/lib/domain/date-words';
import { countNoun } from '@/lib/domain/value-words';

export default function PromotionDetailScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const pricing = usePricing();
  const { showAlert, showToast } = useNotification();

  const { id } = useLocalSearchParams<{ id: string }>();

  const { promotion, isLoading, isError, error, refetch } = usePromotion(id);
  const performance = usePlacementPerformance(promotion?.isActive ? id : undefined);
  const cancel = useCancelPlacement();
  const renew = useRenewPromotion();
  const pause = usePausePromotion();
  const resume = useResumePromotion();
  const country = useLocationStore((state) => state.currentLocation?.countryCode);

  // What the same days cost now. They are bought again, at today's price.
  const offer = usePromotionPackages(promotion?.target ?? null, promotion?.subjectId);
  const product = offer.products.find((candidate) => candidate.code === promotion?.productCode) ?? null;
  const price = pricing.resolve({
    price: product?.price,
    isAvailable: product?.isAvailable ?? true,
    unavailableReason: product?.unavailableReason,
  });
  const [isAddingDays, setIsAddingDays] = useState(false);

  // One error slot for every management action. They are mutually exclusive in
  // practice — each sits behind a confirmation and each disables its row while it
  // runs — and a slot per action would put four empty banners on the screen.
  const [actionError, setActionError] = useState<FinancialError | null>(null);

  const kind = useMemo(
    () => describePlacementKind(promotion?.kind),
    [promotion?.kind]
  );

  /**
   * Ordering more days for this promotion, from the payment sheet.
   *
   * `POST /placements/{id}/renew` moves the end of the placement that already
   * exists, rather than queueing a second one behind it. The sheet sends the
   * member to the payment and says what became of it, so nothing here says
   * "extended".
   */
  const addDays = useCallback(
    async (methodKind: PaymentMethodKind): Promise<PaymentIntent | null> => {
      if (!promotion) return null;

      const purchase = await renew.mutateAsync({ promotion, methodKind, countryCode: country ?? undefined });
      refetch();
      return purchase.payment ?? null;
    },
    [promotion, renew, country, refetch]
  );

  /**
   * A promotion that has finished has no end left to move, so that one goes to
   * the purchase flow, which buys a fresh one and says so.
   */
  const handlePromoteAgain = useCallback(() => {
    if (!promotion) return;

    router.push({
      pathname: '/monetization/promote',
      params: {
        subjectType: String(promotion.subjectType),
        subjectId: promotion.subjectId,
        productCode: promotion.productCode,
      },
    });
  }, [promotion]);

  /**
   * Pausing and resuming.
   *
   * The confirmation states the arithmetic rather than assuming the member knows
   * it: pausing banks the remaining days and resuming hands them back, which is
   * the one thing that distinguishes it from stopping and buying again.
   */
  const handlePause = useCallback(() => {
    if (!promotion) return;

    showAlert({
      type: 'warning',
      title: 'Pause this promotion?',
      message:
        'It stops being shown straight away, and the days you have left are kept. When you start it again it runs for exactly as long as it had left.',
      buttons: [
        { text: 'Keep it running', style: 'cancel' },
        {
          text: 'Pause it',
          onPress: async () => {
            setActionError(null);
            try {
              await pause.mutateAsync(promotion.placementId);
              showToast({
                type: 'success',
                title: 'Promotion paused',
                message: 'Your remaining days are kept until you start it again.',
              });
              refetch();
            } catch (cause) {
              setActionError(toFinancialError(cause, 'mutating'));
            }
          },
        },
      ],
    });
  }, [promotion, pause, showAlert, showToast, refetch]);

  const handleResume = useCallback(async () => {
    if (!promotion) return;

    setActionError(null);
    try {
      await resume.mutateAsync(promotion.placementId);
      showToast({
        type: 'success',
        title: 'Promotion running again',
        message: 'It runs for exactly as long as it had left when you paused it.',
      });
      refetch();
    } catch (cause) {
      setActionError(toFinancialError(cause, 'mutating'));
    }
  }, [promotion, resume, showToast, refetch]);

  /** Stopping a promotion, or an order that is not paid for yet. */
  const handleCancel = useCallback(() => {
    if (!promotion) return;

    showAlert({
      type: 'warning',
      title: 'Stop this promotion?',
      message: stopWords(promotion),
      buttons: [
        { text: promotion.isActive ? 'Keep it running' : 'Keep it', style: 'cancel' },
        {
          text: 'Stop it',
          style: 'destructive',
          onPress: async () => {
            setActionError(null);
            try {
              await cancel.mutateAsync({ placementId: promotion.placementId, reason: 'MemberRequested' });
              showToast({
                type: 'success',
                title: 'Promotion stopped',
                message: promotion.isActive ? 'It is no longer being shown.' : 'It will not be shown.',
              });
              refetch();
            } catch (cause) {
              setActionError(toFinancialError(cause, 'mutating'));
            }
          },
        },
      ],
    });
  }, [promotion, cancel, showAlert, showToast, refetch]);

  if (isError && error) {
    return (
      <Shell title="Promotion">
        <FinancialErrorView error={error} onRetry={refetch} />
      </Shell>
    );
  }

  if (isLoading) {
    return (
      <Shell title="Promotion">
        <Gutter className="py-5" accessible accessibilityLabel="Loading the promotion." style={{ gap: 12 }}>
          <View style={{ backgroundColor: tokens.color.neutral[100] }} className="rounded-2xl h-40" />
          <View style={{ backgroundColor: tokens.color.neutral[100], opacity: 0.6 }} className="rounded-2xl h-24" />
        </Gutter>
      </Shell>
    );
  }

  if (!promotion) {
    return (
      <Shell title="Promotion">
        <Gutter className="py-5">
          <MonetizationEmpty
            icon="megaphone-outline"
            title="Promotion not found"
            message="This promotion is not on your account. It may have finished and dropped off your list."
            action={{
              label: 'See your promotions',
              onPress: () => router.replace('/monetization/promotions'),
            }}
          />
        </Gutter>
      </Shell>
    );
  }

  // `pausedAt` is the authoritative signal and `status` is the readable one; a
  // deployment that sets one without the other is still paused, so both count.
  const isPaused = promotion.pausedAt != null || promotion.status === 'Paused';
  const isScheduled = promotion.status === 'Scheduled';
  const waitsForPayment = isScheduled && promotion.isPaid === false;
  const isOver = !promotion.isActive && !isScheduled && !isPaused;
  // What the renew route can actually act on. One that is not paid for yet gets no more days, and neither does one
  // whose product has no days to add or cannot be bought now.
  const days = product?.isRenewable ? product.durationDays : null;
  const canAddDays = !isOver && !waitsForPayment && Boolean(days && price.isActionable && price.effective);
  const openPayment = waitsForPayment ? promotion.purchase?.payment?.paymentIntentId : null;

  const status = presentPlacementStatus(promotion.status);
  const timing = describeTiming(promotion);
  const purchaseStatus = promotion.purchase ? presentPurchaseStatus(promotion.purchase.status) : null;

  return (
    <Shell title={kind.label}>
      <ScrollEndScrollView contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: insets.bottom + 32 }}>
        {/* Headline: what it is, what state it is in, when it ends. */}
        <Card
          padding="lg"
          accessible
          accessibilityRole="summary"
          accessibilityLabel={`${kind.label} promotion on your ${promotion.target?.noun ?? 'item'}. ${status.description} ${timing.spoken}.`}
        >
          <View className="flex-row items-start justify-between mb-3">
            <View
              style={{ backgroundColor: tokens.color.neutral[100] }}
              className="w-12 h-12 rounded-2xl items-center justify-center"
            >
              <Icon name={kind.icon as IconName} size="md" tone="primary" />
            </View>
            <StatusBadge status={status} />
          </View>

          <Text style={{ color: tokens.color.text.primary }} className="text-xl font-bold tracking-tight">
            {kind.label}
          </Text>
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-sm font-medium leading-relaxed mt-1"
          >
            on your {promotion.target?.noun ?? 'item'} · {kind.where}
          </Text>

          <View
            style={{ borderTopColor: tokens.color.border.default }}
            className="border-t mt-4 pt-3.5"
          >
            <DetailRow label="Status" value={status.label} />
            {promotionDates(promotion).map(({ label, at }) => (
              <DetailRow key={label} label={label} value={dateWords(at)} />
            ))}
            <DetailRow label={timing.label.includes('left') ? 'Time left' : 'Timing'} value={timing.label} />
            <DetailRow label="Visibility" value={`${promotion.priorityWeight}× normal`} />
            {promotion.paid ? (
              <DetailRow label="Paid" value={pricing.format(promotion.paid)} emphasise />
            ) : null}
          </View>
        </Card>

        {/* The thing being promoted, so the member can get to it. */}
        {promotion.target ? (
          <ListGroup className="mt-3">
            <ListRow
              icon={promotion.target.icon as IconName}
              title={`See the ${promotion.target.noun}`}
              onPress={() => router.push(promotion.target!.entityRoute(promotion.subjectId) as never)}
              accessibilityLabel={`Open the ${promotion.target.noun} this promotion is on`}
            />
          </ListGroup>
        ) : null}

        {/* The payment behind it. Real, and linked to the real receipt. */}
        {promotion.purchase ? (
          <View className="mt-7">
            <MonetizationSection title="Payment">
              <Card
                onPress={() =>
                  promotion.purchase?.payment
                    ? router.push(`/wallet/payments/${promotion.purchase.payment.paymentIntentId}`)
                    : router.push('/wallet/purchases')
                }
                accessibilityRole="button"
                accessibilityLabel={`Payment for this promotion. ${purchaseStatus?.description ?? ''} ${
                  promotion.paid ? pricing.describe(promotion.paid) : ''
                }`}
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 mr-3">
                    {purchaseStatus ? <StatusBadge status={purchaseStatus} size="sm" /> : null}
                    <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-medium mt-2">
                      {dateWords(promotion.purchase.createdAt)}
                    </Text>
                  </View>

                  <View className="items-end">
                    {promotion.purchase.discount.minorUnits > 0 ? (
                      <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] font-bold">
                        {pricing.format(promotion.purchase.discount)} off
                      </Text>
                    ) : null}
                    <Text style={{ color: tokens.color.text.primary }} className="text-base font-bold">
                      {pricing.format(promotion.purchase.paid)}
                    </Text>
                  </View>
                </View>
              </Card>
            </MonetizationSection>
          </View>
        ) : null}

        {/* Performance. Entirely simulated, and the panel says so. */}
        {performance.isEnabled ? (
          <View className="mt-2">
            <MonetizationSection title="Performance">
              <PerformancePanel
                report={performance.report}
                isLoading={performance.isLoading}
                title="Since it started"
              />
            </MonetizationSection>
          </View>
        ) : null}

        {/* Actions. */}
        <MonetizationSection title="Manage">
          <View style={{ gap: 8 }}>
            {openPayment ? (
              <ActionButton
                icon="card-outline"
                label="Finish the payment"
                hint="It starts as soon as the payment comes in, and has all its days from then."
                onPress={() => router.push(`/wallet/payments/${openPayment}`)}
              />
            ) : null}

            {canAddDays ? (
              <ActionButton
                icon="refresh-outline"
                label="Run it for longer"
                hint={`Adds ${days} ${countNoun(days ?? 0, 'day')} for ${price.formatted}. They are added when the payment comes in.`}
                onPress={() => setIsAddingDays(true)}
                isBusy={renew.isPending}
              />
            ) : null}

            {isOver && promotion.isRenewable ? (
              <ActionButton
                icon="refresh-outline"
                label="Promote it again"
                hint="This one has finished, so this buys a new promotion."
                onPress={handlePromoteAgain}
              />
            ) : null}

            {/* Pause and resume. Offered only where the backend can act: a
                scheduled placement has no clock running to stop, and a finished
                one has nothing left to bank. */}
            {isPaused ? (
              <ActionButton
                icon="play-circle-outline"
                label="Start it again"
                hint="It runs for exactly as long as it had left when you paused it."
                onPress={handleResume}
                isBusy={resume.isPending}
              />
            ) : promotion.isActive ? (
              <ActionButton
                icon="pause-circle-outline"
                label="Pause this promotion"
                hint="Stops it being shown and keeps the days you have left."
                onPress={handlePause}
                isBusy={pause.isPending}
              />
            ) : null}

            {!isOver ? (
              <ActionButton
                icon="stop-circle-outline"
                label="Stop this promotion"
                hint={
                  waitsForPayment
                    ? 'It will not start, and you are not asked to pay for it any more.'
                    : 'It stops being shown for good, and the days you have left are not kept. A refund is not guaranteed.'
                }
                tone="destructive"
                onPress={handleCancel}
                isBusy={cancel.isPending}
              />
            ) : null}
          </View>

          {actionError ? (
            <View className="mt-3">
              <FinancialErrorInline error={actionError} />
            </View>
          ) : null}

          {/* The pause gap notice that stood here is gone: `POST
              /placements/{id}/pause` and `/resume` ship, this screen calls them,
              and a notice saying the capability is missing would now be the
              inaccurate half of the pair. */}
          {isPaused ? (
            <View className="mt-3">
              <Text
                style={{ color: tokens.color.text.placeholder }}
                className="text-[11px] font-semibold leading-relaxed"
              >
                Paused. Your remaining days are kept and the end date will move by
                however long it stays paused, so there is no countdown to show
                until you start it again.
              </Text>
            </View>
          ) : null}
        </MonetizationSection>
      </ScrollEndScrollView>

      {(canAddDays || isAddingDays) && product && price.original && price.effective ? (
        <PaymentSheet
          visible={isAddingDays}
          onClose={() => setIsAddingDays(false)}
          title={product.name}
          description={`${days} more ${countNoun(days ?? 0, 'day')} for your ${promotion.target?.noun ?? 'item'}.`}
          subjectLabel={`more days for your ${promotion.target?.noun ?? 'item'}`}
          listPrice={price.original}
          payable={price.effective}
          details={[
            { label: 'Adds', value: `${days} ${countNoun(days ?? 0, 'day')}` },
            { label: 'From', value: promotion.endsAt && !isPaused ? dateWords(promotion.endsAt) : 'The end of this one' },
          ]}
          execute={addDays}
          onCompleted={refetch}
        />
      ) : null}
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const { tokens } = useTheme();

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title={title} showBack />
      {children}
    </SafeAreaView>
  );
}

function DetailRow({
  label,
  value,
  emphasise = false,
}: {
  label: string;
  value: string;
  emphasise?: boolean;
}) {
  const { tokens } = useTheme();

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}: ${value}`}
      className="flex-row items-center justify-between py-1.5"
    >
      <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-semibold">
        {label}
      </Text>
      <Text
        style={{ color: tokens.color.text.primary }}
        className={emphasise ? 'text-sm font-bold' : 'text-xs font-bold'}
      >
        {value}
      </Text>
    </View>
  );
}

function ActionButton({
  icon,
  label,
  hint,
  onPress,
  tone = 'default',
  isBusy = false,
}: {
  icon: IconName;
  label: string;
  hint: string;
  onPress: () => void;
  tone?: 'default' | 'destructive';
  isBusy?: boolean;
}) {
  const { tokens } = useTheme();
  const colour = tone === 'destructive' ? tokens.color.error.default : tokens.color.text.primary;

  // A destructive action says so in its icon and label, not with a red edge.
  return (
    <Card
      onPress={onPress}
      disabled={isBusy}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}`}
      accessibilityState={{ busy: isBusy }}
      style={{ opacity: isBusy ? 0.6 : 1 }}
      className="flex-row items-center"
    >
      <Icon name={icon} size="sm" tone={tone === 'destructive' ? 'error' : 'primary'} style={{ marginRight: 12 }} />
      <View className="flex-1">
        <Text style={{ color: colour }} className="text-sm font-bold">
          {label}
        </Text>
        <Text
          style={{ color: tokens.color.text.placeholder }}
          className="text-[11px] font-medium leading-relaxed mt-0.5"
        >
          {hint}
        </Text>
      </View>
    </Card>
  );
}
