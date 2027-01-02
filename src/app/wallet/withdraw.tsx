// ─────────────────────────────────────────────────────────────────────────────
// Withdraw — take money off the platform.
//
// **Real, as of the payout phase.** This screen ran against simulated
// persistence for as long as `ISettlementProvider` had no implementation; it
// now calls `/api/v1/financial` and the gap register no longer lists
// `withdrawal`. The flow did not change, which was the point of building it
// against the gap: amount, destination, limits, review, confirmation,
// processing, result.
//
// Three things the real contract does that the simulation could not:
//
//   **`isCancellable` is the server's answer, not an inference.** Once a
//   settlement provider has taken the instruction the member may not call it
//   back, because releasing a hold on money that may be in flight is how a
//   platform pays somebody twice.
//
//   **`Processing` can last.** If a provider's answer was lost, the platform
//   holds the money until something establishes what happened rather than
//   guessing. The screen says so instead of implying failure.
//
//   **`Reversed` exists.** Money that went out and came back. The simulated
//   status union had no such state.
//
// **No payout credential is held anywhere in this client.** A destination is a
// server-issued id and a masked label; the contract never returns an account
// number, so there is none to leak.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListState } from '@/components/ListState';
import { Button } from '@/components/Button';
import { ChoiceCard } from '@/components/ChoiceCard';
import { Notice } from '@/components/Notice';
import { useTheme } from '@/design-system';
import {
  AccessGate,
  AmountInput,
  FinancialErrorInline,
  FinancialErrorView,
  PaymentConfirmButton,
  ReviewDetailRow,
  ReviewRow,
  StatusBanner,
  StepUpSheet,
  WalletBalanceInline,
  useParsedAmount,
} from '@/components/financial';
import {
  useCanTransact,
  useCreateWithdrawal,
  useStepUp,
  useCurrencies,
  useFinancialCapabilities,
  usePayoutAvailability,
  usePayoutDestinations,
  usePrimaryWallet,
  useWithdrawalLimits,
  useWithdrawalReconciliation,
} from '@/hooks/financial';
import { checkAccess, FinancialPermissions } from '@/lib/domain/financial-access';
import {
  estimateWithdrawalFee,
  formatMoney,
  isGreaterThan,
  isLessThan,
  subtract,
  toRequestAmount,
} from '@/lib/domain/money';
import { toFinancialError, type FinancialError } from '@/lib/transport/financial-errors';
import { useAuthStore } from '@/store/auth';
import { useMemberCurrency } from '@/lib/domain/member-currency';
import { useNotification } from '@/providers/notification-provider';
import { formatRelativeTime } from '@/utils/format';
import type { StatusPresentation } from '@/lib/domain/financial-status';
import type { PayoutDestination } from '@/types/financial';
import { Card } from '@/components/Card';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

function presentWithdrawalStatus(status: string): StatusPresentation {
  switch (status) {
    case 'Completed':
      return {
        label: 'Sent', tone: 'positive', icon: 'checkmark-circle-outline',
        description: 'Sent. The money is on its way to your account.',
        isTerminal: true, isSettled: true, needsReconciliation: false,
      };
    case 'Failed':
      return {
        label: 'Failed', tone: 'negative', icon: 'close-circle-outline',
        description: 'Failed. The money is back in your wallet.',
        isTerminal: true, isSettled: false, needsReconciliation: false,
      };
    // ── Reversed, which was unreachable (FSEC-007, 18 Nov 2026) ────────────
    //
    // This block existed, labelled "Refused", with no `case` above it -- so it
    // sat after `case 'Failed'`'s return and no input could ever reach it. The
    // first run of the linter this project did not have reported it as
    // `no-unreachable`, and what it was hiding is the part that mattered:
    // `Reversed` had no case at all and fell through to `default`, which reads
    // "On its way. Bank transfers usually take one to two working days."
    //
    // `Reversed` is the backend's term for a withdrawal that completed and then
    // came back -- a bounced transfer, a recalled payment, settled by a
    // compensating entry rather than by undoing the payout. So the wallet was
    // telling a member whose money had already returned that it was still in
    // flight, on a terminal state, with `needsReconciliation` left true.
    //
    // "Refused" is not a withdrawal status on this platform and never was; the
    // backend's six are Requested, Processing, Completed, Failed, Cancelled and
    // Reversed. The tone and icon match `financial-status.ts`'s own `Reversed`,
    // and `isSettled` is true there and here for the same reason: the money did
    // move, twice.
    case 'Reversed':
      return {
        label: 'Reversed', tone: 'warning', icon: 'swap-horizontal-outline',
        description: 'Reversed. The transfer came back and the money is in your wallet again.',
        isTerminal: true, isSettled: true, needsReconciliation: false,
      };
    case 'Cancelled':
      return {
        label: 'Cancelled', tone: 'neutral', icon: 'ban-outline',
        description: 'Cancelled. The money is back in your wallet.',
        isTerminal: true, isSettled: false, needsReconciliation: false,
      };
    default:
      return {
        label: 'On its way', tone: 'pending', icon: 'time-outline',
        description: 'On its way. Bank transfers usually take one to two working days.',
        isTerminal: false, isSettled: false, needsReconciliation: true,
      };
  }
}

export default function WithdrawScreen() {
  const gutter = useScreenGutter();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { showAlert } = useNotification();

  const payouts = usePayoutAvailability();
  // The report `usePayoutAvailability` reads, through the same cache entry, so
  // the screen can tell its answer from its absence.
  const capabilities = useFinancialCapabilities();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const { wallet } = usePrimaryWallet();
  // Before the wallet loads, the member's own currency, never GBP for everyone.
  const memberCurrency = useMemberCurrency();
  const { data: currencies } = useCurrencies();
  const { canTransact, blockedBy } = useCanTransact();

  const currency = wallet?.currency ?? memberCurrency.code;
  const limitsQuery = useWithdrawalLimits(currency);
  const destinationsQuery = usePayoutDestinations();
  const createWithdrawal = useCreateWithdrawal();
  const stepUp = useStepUp();

  const [amountText, setAmountText] = useState('');
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [withdrawalId, setWithdrawalId] = useState<string | undefined>();
  const [error, setError] = useState<FinancialError | null>(null);

  const reconciliation = useWithdrawalReconciliation(withdrawalId);
  const amount = useParsedAmount(amountText, currency, currencies);
  const limits = limitsQuery.data;
  const destinations = destinationsQuery.data ?? [];
  const destination = destinations.find((item) => item.destinationId === destinationId) ?? null;

  const payRefusal = useMemo(
    () => checkAccess(FinancialPermissions.PaymentsManage, accountState, isAuthenticated),
    [accountState, isAuthenticated]
  );

  const amountError = useMemo(() => {
    if (amountText.length === 0 || !amount) return null;
    if (amount.minorUnits <= 0) return 'Enter an amount greater than zero.';

    // Insufficient funds is checked here as well as by the server, because the
    // client can see the balance and telling somebody after they confirm is a
    // worse experience than telling them as they type.
    if (wallet && wallet.currency === amount.currency && isGreaterThan(amount, wallet.available)) {
      return `You have ${formatMoney(wallet.available)} available.`;
    }
    // Both bounds are optional server-side, and an absent one is "no limit we
    // know of" rather than a limit of zero. Treating null as a bound would
    // refuse every withdrawal on a deployment that set neither.
    if (limits?.minimum && isLessThan(amount, limits.minimum)) {
      return `The smallest withdrawal is ${formatMoney(limits.minimum)}.`;
    }
    if (limits?.maximum && isGreaterThan(amount, limits.maximum)) {
      return `The largest single withdrawal is ${formatMoney(limits.maximum)}.`;
    }
    if (limits?.dailyRemaining && isGreaterThan(amount, limits.dailyRemaining)) {
      return `You can withdraw ${formatMoney(limits.dailyRemaining)} more today.`;
    }
    return null;
  }, [amountText, amount, wallet, limits]);

  /**
   * The platform's fee on this amount, from the two components the limits
   * endpoint publishes. An estimate for display: the server computes and stores
   * its own figure when the withdrawal is raised, and `estimateWithdrawalFee`
   * mirrors its arithmetic so the two agree.
   */
  const fee = useMemo(() => {
    if (!amount || !limits) return null;
    return estimateWithdrawalFee(amount, limits.flatFee, limits.feePercentage);
  }, [amount, limits]);

  /** What actually arrives: the amount less the fee. Integer maths. */
  const netAmount = useMemo(() => {
    if (!amount || !fee) return null;
    try {
      return subtract(amount, fee);
    } catch {
      return null;
    }
  }, [amount, fee]);

  // `isUsable` rather than `isVerified`: a destination that was verified and has
  // since been removed is not one money can be sent to, and only the server
  // knows the difference.
  const unusableDestination = destination != null && !destination.isUsable;

  // The limits endpoint carries no list of outstanding verification steps — the
  // contract never had one. What it does carry is whether payouts are enabled at
  // all and why not, and a withdrawal that needs verification is refused with
  // `financial.payout.verification_required` naming it.
  const payoutsDisabled = limits?.isEnabled === false;
  // The server's reason is a code (`financial.payout.not_supported`), and a code is not for the screen (VI-069).
  const payoutsOffReason = limits?.disabledReason?.includes(' ')
    ? limits.disabledReason
    : 'Withdrawals are switched off for this currency.';

  const canSubmit = Boolean(
    amount && amount.minorUnits > 0 && !amountError && destination
      && !unusableDestination && !payoutsDisabled && canTransact
  );

  const handleSubmit = useCallback(() => {
    if (!amount || !destination || !netAmount) return;

    // Withdrawing is irreversible from the member's side once it is processing,
    // so it gets an explicit confirmation naming the destination and the net —
    // §28's confirmation-dialog requirement, and the fee is the part people
    // most often do not notice until afterwards.
    showAlert({
      type: 'question',
      title: 'Withdraw to your account?',
      message: `${formatMoney(netAmount)} will arrive at ${destination.label} after a ${formatMoney(fee!)} fee. This usually takes one to two working days.`,
      buttons: [
        { text: 'Not now', style: 'cancel' },
        {
          text: 'Withdraw',
          onPress: async () => {
            setError(null);
            try {
              const withdrawal = await stepUp.run(() =>
                createWithdrawal.mutateAsync({
                  amount: toRequestAmount(amount),
                  currency: amount.currency,
                  destinationId: destination.destinationId,
                })
              );
              if (withdrawal) setWithdrawalId(withdrawal.withdrawalId);
            } catch (cause) {
              setError(toFinancialError(cause, 'mutating'));
            }
          },
        },
      ],
    });
  }, [amount, destination, netAmount, fee, createWithdrawal, stepUp, showAlert]);

  // A capability report that did not arrive says nothing about withdrawals. A
  // failed one, or one held offline, used to read as `payoutsEnabled: false`, and
  // the screen told a member whose payouts were working that withdrawals were
  // not available yet (held-reads audit, 7 Dec 2026). A failure is said, with a
  // way to ask again; a held read shows the form, as a loading one does.
  if (capabilities.isError && capabilities.data === undefined) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Withdraw" showBack />
        <FinancialErrorView
          error={toFinancialError(capabilities.error)}
          onRetry={() => void capabilities.refetch()}
        />
      </SafeAreaView>
    );
  }

  // Registration is not coverage: a deployment with a settlement adapter and an
  // empty capability matrix can pay nobody, and `payoutsEnabled` is the
  // intersection of the two. Offering the form on anything less produces a
  // screen that refuses every amount.
  if (capabilities.data !== undefined && !payouts.isAvailable) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Withdraw" showBack />
        <Gutter className="pt-6">
          <Card
            padding="lg"
            accessible
            accessibilityLabel="Withdrawals are not available yet. Your balance is safe and you can still spend it here."
          >
            <Text style={{ color: tokens.color.text.primary }} className="text-base font-bold mb-2">
              Withdrawals are not available yet
            </Text>
            <Text
              style={{ color: tokens.color.text.secondary }}
              className="text-xs font-semibold leading-relaxed"
            >
              This community cannot send money out at the moment. Your balance is safe and you can
              still spend it here.
            </Text>
          </Card>
        </Gutter>
      </SafeAreaView>
    );
  }

  if (!payRefusal.allowed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Withdraw" showBack />
        <AccessGate refusal={payRefusal} />
      </SafeAreaView>
    );
  }

  // ── Result ──────────────────────────────────────────────────────────────
  if (reconciliation.withdrawal) {
    const withdrawal = reconciliation.withdrawal;
    const status = presentWithdrawalStatus(withdrawal.status);

    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.color.surface.background }} edges={['left', 'right']}>
        <ScreenHeader title="Withdraw" showBack />

        <ScrollView contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: insets.bottom + 40 }}>

          <View className="items-center py-8">
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-3xl font-bold tracking-tight"
              accessibilityLabel={formatMoney(withdrawal.net)}
            >
              {formatMoney(withdrawal.net)}
            </Text>
            <Text style={{ color: tokens.color.text.secondary }} className="text-sm font-semibold mt-2">
              to {withdrawal.destinationLabel}
            </Text>
          </View>

          <StatusBanner
            status={status}
            detail={
              status.needsReconciliation
                ? 'With the payout provider. We will confirm as soon as they do — if their answer is delayed the money stays held rather than being returned in error.'
                : withdrawal.failureMessage
            }
          />

          <Card className="mt-4">
            <ReviewRow label="Taken from your wallet" value={withdrawal.gross} />
            <ReviewRow label="Fee" value={withdrawal.fee} />
            <ReviewRow label="Arriving" value={withdrawal.net} emphasis />
          </Card>

          <Button
            label="Back to wallet"
            className="mt-8"
            onPress={() => router.replace('/wallet')}
            accessibilityLabel="Back to your wallet"
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Form ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: tokens.color.surface.background }}
      edges={['left', 'right']}
    >
      <ScreenHeader title="Withdraw" showBack />

            {/* The amount is in the scroll body and the confirm control is in a
          pinned footer, so both lift together. `padding` rather than the
          platform default: on Android 15+ the window does not resize, so there
          is nothing for the default to react to. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingVertical: 20, paddingHorizontal: gutter, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">

        {wallet ? (
          <Card className="mt-5">
            <WalletBalanceInline wallet={wallet} />
          </Card>
        ) : null}

        <View className="mt-6">
          <AmountInput
            value={amountText}
            onChangeText={setAmountText}
            currency={currency}
            currencies={currencies}
            label="How much would you like to withdraw?"
            error={amountError}
          />
        </View>

        {limits ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-semibold mt-2.5 leading-relaxed"
          >
            {limits.minimum && limits.maximum
              ? `Between ${formatMoney(limits.minimum)} and ${formatMoney(limits.maximum)} at a time. `
              : limits.minimum
                ? `${formatMoney(limits.minimum)} at least. `
                : limits.maximum
                  ? `Up to ${formatMoney(limits.maximum)} at a time. `
                  : ''}
            {fee ? `A ${formatMoney(fee)} fee applies.` : ''}
          </Text>
        ) : null}

        {/* Payouts switched off for this currency or country. The limits contract
            carries `isEnabled` and a reason; it has never carried a list of
            outstanding verification steps, and a withdrawal that needs
            verification is refused with `financial.payout.verification_required`
            naming it at the moment it applies. Something Diaspora cannot do
            here, so `unavailable`, not a warning. */}
        {payoutsDisabled ? (
          <Notice
            tone="unavailable"
            title="Not available right now"
            className="mt-5"
            accessibilityLabel={`Withdrawals unavailable. ${payoutsOffReason}`}
          >
            {payoutsOffReason}
          </Notice>
        ) : null}

        <View className="mt-8">
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-[11px] font-bold uppercase tracking-widest mb-2.5"
          >
            Where should it go?
          </Text>

          {/*
            **This said only that no account had been added, and there was
            nowhere to add one.** No screen in the application called
            `registerPayoutDestination`, so the sentence was true for every
            member on the platform and was the end of the road — a withdraw
            screen that could never complete, reached from a wallet holding
            money. The empty state now leads somewhere. And a failed read is
            not "no account yet": it used to be drawn as one.
          */}
          <ListState
            // In flight or held offline: either way there is no answer yet.
            loading={destinationsQuery.isPending && destinationsQuery.fetchStatus !== 'idle'}
            loadingLabel="Loading your accounts…"
            error={
              destinationsQuery.isError && destinations.length === 0 ? (
                <FinancialErrorInline
                  error={destinationsQuery.error as FinancialError}
                  onRetry={() => void destinationsQuery.refetch()}
                />
              ) : null
            }
            isEmpty={destinations.length === 0}
            empty={{
              icon: 'business-outline',
              title: 'You have not added an account to withdraw to yet.',
              action: { label: 'Add an account', onPress: () => router.push('/wallet/payout-accounts') },
            }}
          >
            <View style={{ gap: 8 }}>
              {destinations.map((item) => (
                <DestinationRow
                  key={item.destinationId}
                  destination={item}
                  isSelected={destinationId === item.destinationId}
                  onSelect={() => setDestinationId(item.destinationId)}
                />
              ))}
            </View>
          </ListState>
        </View>

        {/* The arithmetic, shown before confirmation rather than discovered on
            the receipt. Computed on integer minor units, never on floats. */}
        {amount && netAmount && fee && limits && !amountError ? (
          <Card className="mt-6">
            <ReviewRow label="You withdraw" value={amount} />
            <ReviewRow label="Fee" value={fee} />
            <View style={{ borderTopColor: tokens.color.border.default }} className="border-t mt-1 pt-1">
              <ReviewRow label="Arriving in your account" value={netAmount} emphasis />
            </View>
          </Card>
        ) : null}

        {error ? (
          <View className="mt-5">
            <FinancialErrorInline error={error} />
          </View>
        ) : null}
      </ScrollView>

      <Gutter
        style={{
          paddingBottom: insets.bottom + 12,
          borderTopColor: tokens.color.border.default,
          backgroundColor: tokens.color.surface.card,
        }}
        className="pt-4 border-t"
      >
        <PaymentConfirmButton
          label="Withdraw"
          amount={netAmount}
          onPress={handleSubmit}
          isSubmitting={createWithdrawal.isPending}
          disabled={!canSubmit}
          disabledReason={
            blockedBy?.hint ??
            (payoutsDisabled
              ? 'Complete the requirements above first.'
              : unusableDestination
                ? 'This account has not been verified yet.'
                : !destination
                  ? 'Choose where the money should go.'
                  : amountError)
          }
        />
      </Gutter>
    </KeyboardAvoidingView>
      <StepUpSheet {...stepUp.sheet} />
    </SafeAreaView>
  );
}

function DestinationRow({
  destination,
  isSelected,
  onSelect,
}: {
  destination: PayoutDestination;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { tokens } = useTheme();

  return (
    <ChoiceCard
      title={destination.label}
      icon={destination.kind === 'MobileMoney' ? 'phone-portrait-outline' : 'business-outline'}
      selected={isSelected}
      onPress={onSelect}
      accessibilityLabel={`${destination.label}. ${destination.isVerified ? 'Verified' : 'Not verified yet'}.`}
      className={destination.isVerified ? undefined : 'opacity-60'}
    >
      <Text
        style={{
          color: destination.isVerified ? tokens.color.text.placeholder : tokens.color.warning.default,
        }}
        className="text-[11px] font-semibold mt-0.5"
      >
        {destination.currency}
        {destination.isVerified ? '' : ' · not verified yet'}
      </Text>
    </ChoiceCard>
  );
}
