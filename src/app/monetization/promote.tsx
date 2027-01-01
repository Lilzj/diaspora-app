// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Promote (Frontend Phase 6)
//
// §8 and §9: **one** promotion flow for all eight promotable entities. Provider,
// job, housing, marketplace, guide, update, event and organisation all arrive
// here with their subject injected as route parameters; there is no per-vertical
// promote screen, and a ninth content type would need no new screen at all.
//
//   Entity → package → duration → review → payment → processing → result
//
// Everything on the paying half is certified: `GET /catalog` for what can be
// bought, `POST /promotions/redeem` for a coupon quote, `POST /purchases` to buy
// it, and Phase 5's `PaymentSheet` for the payment itself. No second payment
// architecture — §18.
//
// Two states this screen exists to handle properly:
//
//   **Already promoted.** Several promotions can run on one thing at the same
//   time, and only the strongest counts then. So what runs is said first, and
//   what is bought now starts when the last of them ends.
//
//   **Promoting it again.** More days for a promotion that still runs are bought
//   on its own page (`promotions/[id].tsx`). One that has finished has no end
//   left to move: that page sends its product along (`productCode`), which is
//   picked here at once, and this buys a new promotion.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { useTheme } from '@/design-system';
import {
  AccessGate,
  FinancialErrorInline,
  FinancialErrorView,
  PaymentSheet,
  PromotionField,
} from '@/components/financial';
import {
  MonetizationEmpty,
  MonetizationRow,
  PromotionDurationSelector,
  PromotionPackageSelector,
  PromotionPreview,
  promotionReviewDetails,
} from '@/components/monetization';
import { usePromotionPackages, useSubjectPromotion } from '@/hooks/monetization';
import { useCanTransact, useMyPlacements, usePurchaseProduct, useRedeemPromotion } from '@/hooks/financial';
import { usePricing } from '@/providers/pricing-provider';
import { checkAccess, FinancialPermissions } from '@/lib/domain/financial-access';
import { describePlacementKind, startsAfter } from '@/lib/domain/monetization-catalog';
import { refusalWords, toFinancialError, type FinancialError } from '@/lib/transport/financial-errors';
import {
  PROMOTION_TARGETS,
  PROMOTION_TARGET_ORDER,
  targetForKey,
  targetForSubjectType,
  type PromotionOption,
  type PromotionPackage,
} from '@/types/monetization';
import { useAuthStore } from '@/store/auth';
import { useLocationStore } from '@/store/location';
import type { PaymentIntent, PaymentMethodKind, PromotionQuote } from '@/types/financial';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';
import { dateWords, spokenDate } from '@/lib/domain/date-words';

export default function PromoteScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const pricing = usePricing();

  const params = useLocalSearchParams<{
    subjectType?: string;
    subjectId?: string;
    title?: string;
    /** Set when arriving from a promotion that has finished. Picks the same product. */
    productCode?: string;
  }>();

  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);
  const country = useLocationStore((state) => state.currentLocation?.countryCode);

  // The route parameter may be either vocabulary: `MarketplaceListing` from the
  // creator workspace, `marketplace` from a monetization link. Both resolve.
  const target = useMemo(
    () => targetForSubjectType(params.subjectType) ?? targetForKey(params.subjectType),
    [params.subjectType]
  );

  const catalogue = usePromotionPackages(target, params.subjectId);
  const existing = useSubjectPromotion(target, params.subjectId);
  const mine = useMyPlacements();
  const purchase = usePurchaseProduct();
  const redeem = useRedeemPromotion();
  const { canTransact, blockedBy } = useCanTransact();

  const [selectedPackage, setSelectedPackage] = useState<PromotionPackage | null>(null);
  const [selectedOption, setSelectedOption] = useState<PromotionOption | null>(null);
  const [promoText, setPromoText] = useState('');
  const [quote, setQuote] = useState<PromotionQuote | null>(null);
  const [promoMessage, setPromoMessage] = useState<{ isApplicable: boolean; message: string } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [error, setError] = useState<FinancialError | null>(null);

  const buyRefusal = useMemo(
    () => checkAccess(FinancialPermissions.PurchasesCreate, accountState, isAuthenticated),
    [accountState, isAuthenticated]
  );

  /**
   * When what is bought now starts: after the last one that runs or that they have
   * paid for already. Null starts it as soon as the payment comes in.
   */
  const startsAt = useMemo(
    () =>
      target && params.subjectId
        ? startsAfter([...existing.placements, ...(mine.data ?? [])], String(target.subjectType), params.subjectId)
        : null,
    [target, params.subjectId, existing.placements, mine.data]
  );

  // Promoting it again arrives with a product code. Select it as soon as the
  // catalogue answers, so the member lands on the review rather than being asked
  // to re-choose what they already had.
  useEffect(() => {
    if (!params.productCode || selectedOption) return;

    for (const pkg of catalogue.packages) {
      const option = pkg.options.find((candidate) => candidate.code === params.productCode);
      if (option) {
        setSelectedPackage(pkg);
        setSelectedOption(option);
        return;
      }
    }
  }, [params.productCode, catalogue.packages, selectedOption]);

  const handleSelectPackage = useCallback((pkg: PromotionPackage) => {
    setSelectedPackage(pkg);
    // One option means no duration step; pick it now so the flow does not stall
    // on a list of one.
    const available = pkg.options.filter((option) => option.isAvailable);
    setSelectedOption(available.length === 1 ? available[0] : null);
    setQuote(null);
    setPromoMessage(null);
  }, []);

  /**
   * A coupon is quoted by the backend, never applied by subtraction here.
   *
   * `PromotionQuoteResponse` carries a `refusalCode` precisely so a code that
   * does nothing is refused with a reason rather than silently treated as zero.
   */
  const handleApplyPromotion = useCallback(async () => {
    if (!selectedOption || promoText.trim().length === 0) return;

    setPromoMessage(null);
    try {
      const result = await redeem.mutateAsync({
        code: promoText.trim(),
        productCode: selectedOption.code,
        countryCode: country ?? undefined,
      });

      setQuote(result);
      setPromoMessage({
        isApplicable: result.isApplicable,
        message: result.isApplicable
          ? `Code applied — ${pricing.format(result.discount)} off.`
          : (refusalWords(result.refusalCode) ?? 'That code does not apply to this purchase.'),
      });
    } catch (cause) {
      const failure = toFinancialError(cause, 'mutating');
      setQuote(null);
      setPromoMessage({ isApplicable: false, message: failure.message });
    }
  }, [selectedOption, promoText, country, redeem, pricing]);

  const execute = useCallback(
    async (methodKind: PaymentMethodKind): Promise<PaymentIntent | null> => {
      if (!selectedOption || !target || !params.subjectId) return null;

      setError(null);
      try {
        const result = await purchase.mutateAsync({
          productCode: selectedOption.code,
          subjectType: target.subjectType,
          subjectId: params.subjectId,
          promotionCode: quote?.isApplicable ? quote.code : undefined,
          methodKind,
          countryCode: country ?? undefined,
          startsAt: startsAt ?? undefined,
        });

        return result.payment ?? null;
      } catch (cause) {
        setError(toFinancialError(cause, 'mutating'));
        throw cause;
      }
    },
    [selectedOption, target, params.subjectId, quote, country, startsAt, purchase]
  );

  // ── No subject: explain where promotion starts from ────────────────────────

  if (!target || !params.subjectId) {
    return <PromoteEntryPoints />;
  }

  if (!buyRefusal.allowed) {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
        edges={['left', 'right']}
      >
        <ScreenHeader title={`${target.verb} your ${target.noun}`} showBack />
        <AccessGate refusal={buyRefusal} />
      </SafeAreaView>
    );
  }

  if (catalogue.isError && catalogue.error) {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
        edges={['left', 'right']}
      >
        <ScreenHeader title={`${target.verb} your ${target.noun}`} showBack />
        <FinancialErrorView error={catalogue.error} onRetry={catalogue.refetch} />
      </SafeAreaView>
    );
  }

  const price = pricing.resolve({
    price: selectedOption?.price,
    quote,
    isAvailable: selectedOption?.isAvailable ?? true,
    unavailableReason: selectedOption?.unavailableReason,
  });

  const canReview = Boolean(selectedOption && price.isActionable && price.effective);

  const running = existing.active;
  const runningWords = running
    ? `A ${describePlacementKind(running.kind).label.toLowerCase()} promotion is running on this`
    : 'You have paid for a promotion on this that has not started yet';
  // Spoken with the whole date, and written in the house style.
  const noticeWords = (words: (date: string) => string) =>
    [
      `${runningWords}${running?.endsAt ? ` until ${words(running.endsAt)}` : ''}.`,
      startsAt
        ? running && startsAt === running.endsAt
          ? 'Anything you buy now starts when that one ends.'
          : `Anything you buy now starts on ${words(startsAt)}, when the last one you have bought ends.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title={`${target.verb} your ${target.noun}`} showBack />

      {/* Same shape as the wallet screens: the promotion field is in the
          scroll body and the review footer is pinned, so both lift together. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollEndScrollView
        endNavigation={false}
        contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-xl font-bold tracking-tight"
          accessibilityRole="header"
        >
          {params.title ?? `Your ${target.noun}`}
        </Text>
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-sm font-medium leading-relaxed mt-1 mb-6"
        >
          {target.benefit}
        </Text>

        {/* Already running, or paid for — said up front, not at the payment step. */}
        {running || startsAt ? (
          <Notice
            tone="info"
            title={running ? 'Already promoted' : 'A promotion is waiting'}
            className="mb-5"
            accessibilityLabel={noticeWords(spokenDate)}
            actions={[
              running
                ? {
                    label: 'See it',
                    onPress: () => router.push(`/monetization/promotions/${running.placementId}`),
                    accessibilityHint: 'See the promotion that is running',
                  }
                : {
                    label: 'See your promotions',
                    onPress: () => router.push('/monetization/promotions'),
                    accessibilityHint: 'See all your promotions',
                  },
            ]}
          >
            {noticeWords(dateWords)}
          </Notice>
        ) : null}

        {/* Step 1 — package. */}
        {catalogue.isEmpty ? (
          <MonetizationEmpty
            icon="pricetags-outline"
            title="Nothing to buy here yet"
            message={`There are no promotion options for ${one(target.noun)} in your country at the moment.`}
          />
        ) : (
          <>
            <StepLabel index={1} label="Choose how to promote it" />
            <PromotionPackageSelector
              packages={catalogue.packages}
              selectedId={selectedPackage?.id ?? null}
              onSelect={handleSelectPackage}
              isLoading={catalogue.isLoading}
            />
          </>
        )}

        {/* Step 2 — duration, where there is more than one. */}
        {selectedPackage && selectedPackage.options.length > 1 ? (
          <View className="mt-8">
            <StepLabel index={2} label="Choose how long it runs" />
            <PromotionDurationSelector
              options={selectedPackage.options}
              selectedCode={selectedOption?.code ?? null}
              onSelect={(option) => {
                setSelectedOption(option);
                setQuote(null);
                setPromoMessage(null);
              }}
            />
          </View>
        ) : null}

        {/* Step 3 — what you get. */}
        {selectedOption ? (
          <View className="mt-8">
            <StepLabel
              index={selectedPackage && selectedPackage.options.length > 1 ? 3 : 2}
              label="What you get"
            />
            <PromotionPreview
              target={target}
              option={selectedOption}
              subjectTitle={params.title}
              startsAt={startsAt}
            />
          </View>
        ) : null}

        {/* Step 4 — a code, if there is one. */}
        {selectedOption ? (
          <View className="mt-8">
            <PromotionField
              value={promoText}
              onChangeText={setPromoText}
              onApply={handleApplyPromotion}
              isApplying={redeem.isPending}
              result={promoMessage}
            />
          </View>
        ) : null}

        {error ? (
          <View className="mt-5">
            <FinancialErrorInline error={error} />
          </View>
        ) : null}
      </ScrollEndScrollView>

      {canReview ? (
        <Gutter
          style={{
            paddingBottom: insets.bottom + 12,
            borderTopColor: tokens.color.border.default,
            backgroundColor: tokens.color.surface.card,
          }}
          className="pt-4 border-t"
        >
          <Button
            label={`Review · ${price.formatted}`}
            size="lg"
            onPress={() => setSheetOpen(true)}
            disabled={!canTransact}
            accessibilityLabel={`Review this promotion. ${price.spoken}`}
          />

          {blockedBy ? (
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-semibold text-center mt-2.5"
            >
              {blockedBy.hint ?? blockedBy.message}
            </Text>
          ) : null}
        </Gutter>
      ) : null}

      {/* Payment is Phase 5's sheet, unchanged. This screen knows nothing about
          methods, reconciliation or refunds — §18. */}
      {selectedOption && price.original && price.effective ? (
        <PaymentSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={selectedOption.name}
          description={selectedOption.description}
          subjectLabel={params.title ?? `your ${target.noun}`}
          listPrice={price.original}
          discount={price.discount}
          payable={price.effective}
          details={promotionReviewDetails(target, selectedOption, startsAt)}
          execute={execute}
          confirmLabel="Confirm and pay"
          onCompleted={() => router.replace('/monetization/promotions')}
        />
      ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** "a job", "an event". */
const one = (noun: string): string => `${/^[aeiou]/.test(noun) ? 'an' : 'a'} ${noun}`;

function StepLabel({ index, label }: { index: number; label: string }) {
  const { tokens } = useTheme();

  return (
    <View className="flex-row items-center mb-3">
      <View
        style={{ backgroundColor: tokens.color.primary[500] }}
        className="w-5 h-5 rounded-full items-center justify-center mr-2"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text style={{ color: tokens.color.onPrimary }} className="text-[11px] font-bold">
          {index}
        </Text>
      </View>
      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-sm font-bold tracking-tight"
        accessibilityRole="header"
      >
        {label}
      </Text>
    </View>
  );
}

/**
 * What the screen shows when it is opened without a subject.
 *
 * A promotion attaches to a specific thing, so there is no useful "promote"
 * action without one. Rather than a dead end, this lists the kinds of thing that a
 * promotion is sold for and sends somebody to where their own of that kind live — which is
 * the honest answer to "what can I promote?"
 */
function PromoteEntryPoints() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  /**
   * Where a member's own items of each type live.
   *
   * Each leads to a list of their own, whose rows open the page that offers the
   * promotion.
   */
  const destinations: Record<string, { route: string; hint: string }> = {
    marketplace: { route: '/my-listings', hint: 'Your marketplace listings.' },
    job: { route: '/job/mine', hint: 'Jobs you have posted.' },
    housing: { route: '/my-listings', hint: 'Properties you have listed.' },
    provider: { route: '/my-listings', hint: 'Your service profile.' },
    event: { route: '/creator', hint: 'Events you are running.' },
    guide: { route: '/creator', hint: 'Guides you have published.' },
    organization: { route: '/community-life/dashboard', hint: 'Organisations you manage.' },
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="Promote" showBack />

      <ScrollEndScrollView contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: insets.bottom + 32 }}>
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-sm font-medium leading-relaxed mb-6"
        >
          You can promote something of yours that others can find. Its own page offers it, and here is where to
          look for it.
        </Text>

        <Card padding="none" className="overflow-hidden">
          {PROMOTION_TARGET_ORDER.map((key, index) => {
            const target = PROMOTION_TARGETS[key];
            const destination = destinations[key];

            return (
              <MonetizationRow
                key={key}
                icon={target.icon}
                label={`${target.verb} ${one(target.noun)}`}
                hint={destination?.hint ?? target.benefit}
                onPress={() => router.push((destination?.route ?? '/(tabs)/profile') as never)}
                isLast={index === PROMOTION_TARGET_ORDER.length - 1}
              />
            );
          })}
        </Card>

        <Text
          style={{ color: tokens.color.text.placeholder }}
          className="text-[11px] font-medium leading-relaxed mt-5"
        >
          What you can promote depends on your country and on what Diaspora offers there. Prices are shown
          before you pay, and nothing is charged until you confirm.
        </Text>
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}

