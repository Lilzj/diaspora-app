// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Paying another member from the wallet (1 Jan 2027)
//
// The page between "Pay" and the payment: what it is, what it costs, what is in
// the wallet, and one button. The money goes from the member's wallet into the
// other member's, at once. There is no provider and no card, so there is
// nothing to choose and nothing to wait for.
//
// Every figure is the server's. The page works none of them out, and sends back
// the price it showed: if that has changed, the server refuses and says so.
//
// **A lost answer is not a failure.** When the connection ends after "Pay", the
// payment may have been made. The quote names the member's last payment for this
// very thing, so the page reads it again and then knows. Only when it cannot
// read it either does it say that it does not know.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/design-system';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { useScreenGutter } from '@/components/layout/gutter';
import { ModalScreen } from '@/components/overlays/AppModal';
import { useDirectPaymentQuote, usePayDirectly } from '@/hooks/financial';
import { formatMoney, toRequestAmount } from '@/lib/domain/money';
import { FinancialError, FinancialErrorCodes, toFinancialError, withHint } from '@/lib/transport/financial-errors';
import type { PaymentIntent } from '@/types/financial';
import { FinancialErrorInline, FinancialErrorView } from './FinancialError';
import { PaymentConfirmButton, ReviewDetailRow, ReviewRow } from './PaymentReview';
import { PaymentResultView } from './PaymentResult';

type Phase = 'review' | 'sending' | 'unknown';

const NOT_MADE = new FinancialError({
  kind: 'network',
  message: 'Your payment did not go through.',
  hint: 'You have not been charged. You can try again.',
  isRetryable: true,
  isTerminal: false,
  isIndeterminate: false,
});

export interface WalletPaymentSheetProps {
  visible: boolean;
  /** `hasPaid` says whether a payment was made on it. */
  onClose: (hasPaid: boolean) => void;
  subjectType: string;
  subjectId: string;
  /** What is paid for, in the words of the page it is on. */
  title: string;
  /** Who gets the money, by name. */
  payeeName: string;
  details?: { label: string; value: string; icon?: string }[];
  /** What is left to agree on once it is paid. */
  nextStep?: string;
  /** Opens the chat with whoever was paid. */
  onMessage?: () => void;
}

export function WalletPaymentSheet({
  visible,
  onClose,
  subjectType,
  subjectId,
  title,
  payeeName,
  details,
  nextStep,
  onMessage,
}: WalletPaymentSheetProps) {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = useScreenGutter();

  const quote = useDirectPaymentQuote(subjectType, subjectId);
  const { refetch } = quote;
  const pay = usePayDirectly();

  const [phase, setPhase] = useState<Phase>('review');
  const [paid, setPaid] = useState<PaymentIntent | null>(null);
  const [error, setError] = useState<FinancialError | null>(null);
  /** The payment that stood before this one, so that reading the quote again can tell a new one from it. */
  const [earlierId, setEarlierId] = useState<string | null>(null);
  const [isChecking, setChecking] = useState(false);

  // The price and the balance are asked for again: whoever went to add money comes back to this page.
  useEffect(() => {
    if (visible) void refetch();
  }, [visible, refetch]);

  const price = quote.data?.price ?? null;
  const shortfall = quote.data?.shortfall ?? null;

  /** Asks whether the payment was made. */
  const findOut = async (earlier: string | null) => {
    setChecking(true);
    const again = await refetch();
    setChecking(false);

    if (!again.isSuccess) {
      setPhase('unknown');
      return;
    }

    const last = again.data.payment ?? null;

    if (last && last.paymentIntentId !== earlier) {
      setPaid(last);
      return;
    }

    setError(NOT_MADE);
    setPhase('review');
  };

  const handlePay = async () => {
    if (!price || phase !== 'review') return;

    const earlier = quote.data?.payment?.paymentIntentId ?? null;
    setEarlierId(earlier);
    setError(null);
    setPhase('sending');

    try {
      setPaid(await pay.mutateAsync({ subjectType, subjectId, price }));
    } catch (cause) {
      const failure = toFinancialError(cause, 'mutating');

      if (failure.isIndeterminate) {
        await findOut(earlier);
        return;
      }

      setError(withHint(failure, FinancialErrorCodes.InsufficientFunds, 'Add money to it first.'));
      setPhase('review');
    }
  };

  const close = () => onClose(paid !== null);

  const seePayment = () => {
    if (!paid) return;
    close();
    router.push(`/wallet/payments/${paid.paymentIntentId}`);
  };

  if (paid) {
    return (
      <ModalScreen visible={visible} onClose={close} title="Payment" scrollable={false}>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          <PaymentResultView
            payment={paid}
            subjectLabel={title}
            nextStep={nextStep}
            primaryAction={
              onMessage
                ? {
                    label: `Message ${payeeName}`,
                    onPress: () => {
                      close();
                      onMessage();
                    },
                  }
                : { label: 'Done', onPress: close }
            }
            secondaryAction={{ label: 'See the payment', onPress: seePayment }}
          />
        </ScrollView>
      </ModalScreen>
    );
  }

  const isBusy = phase === 'sending' || isChecking;
  const refusal = quote.data && !quote.data.canPay ? (quote.data.refusalMessage ?? 'You cannot pay for this here.') : null;

  const footer =
    phase === 'unknown' ? (
      <Button
        label="Check again"
        size="lg"
        isLoading={isChecking}
        loadingLabel="Checking…"
        onPress={() => void findOut(earlierId)}
      />
    ) : !quote.data || !price ? undefined : shortfall && !refusal ? (
      <Button
        label={`Add ${formatMoney(shortfall)} to your wallet`}
        size="lg"
        onPress={() => {
          close();
          router.push({
            pathname: '/wallet/add-money',
            params: { currency: shortfall.currency, amount: String(toRequestAmount(shortfall)) },
          });
        }}
      />
    ) : (
      <PaymentConfirmButton
        label="Pay"
        amount={price}
        onPress={() => void handlePay()}
        isSubmitting={isBusy}
        disabled={Boolean(refusal)}
        disabledReason={refusal}
      />
    );

  return (
    <ModalScreen
      visible={visible}
      onClose={close}
      title="Pay from your wallet"
      // Whoever closed the page while the money was being sent could not see what came of it.
      closeDisabled={isBusy}
      scrollable={false}
      footer={footer}
    >
      {phase === 'unknown' ? (
        <ScrollView contentContainerStyle={{ padding: gutter }}>
          <Notice tone="warning" title="We do not know yet whether you have paid" accessibilityLiveRegion="assertive">
            The connection ended before we got an answer. Check again before you pay any other way. If the payment was
            made, it is also in your wallet.
          </Notice>
        </ScrollView>
      ) : quote.data ? (
        <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: 24 }}>
          <Card padding="lg">
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-base font-bold tracking-tight"
              accessibilityRole="header"
            >
              {title}
            </Text>

            <View style={{ borderTopColor: tokens.color.border.default }} className="border-t mt-4 pt-2">
              <ReviewDetailRow label="To" value={payeeName} />
              {details?.map((detail) => (
                <ReviewDetailRow key={detail.label} {...detail} />
              ))}
              {price ? <ReviewRow label="You pay" value={price} emphasis /> : null}
            </View>

            {quote.data.balance ? (
              <View style={{ borderTopColor: tokens.color.border.default }} className="border-t mt-2 pt-2">
                <ReviewRow label="In your wallet" value={quote.data.balance} />
                {shortfall ? <ReviewRow label="Still missing" value={shortfall} /> : null}
              </View>
            ) : null}
          </Card>

          <Notice tone="info" className="mt-5" title="Diaspora does not hold this money">
            It goes straight into the wallet of {payeeName}. If something goes wrong, you can ask for it back, and
            Diaspora decides when the two of you do not agree. It can only be taken back while it is still in their
            wallet.
          </Notice>

          {error ? (
            <View className="mt-5">
              <FinancialErrorInline error={error} />
            </View>
          ) : null}
        </ScrollView>
      ) : quote.isError ? (
        <FinancialErrorView error={toFinancialError(quote.error)} onRetry={() => void refetch()} />
      ) : (
        <View
          className="flex-1 items-center justify-center"
          accessible
          accessibilityLabel="Loading the price and your balance"
        >
          <ActivityIndicator size="large" color={tokens.color.text.secondary} />
        </View>
      )}
    </ModalScreen>
  );
}
