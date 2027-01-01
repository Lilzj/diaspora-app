// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Payment status and result (Frontend Phase 5)
//
// The screen that says what happened, and the strictest rule in this phase:
//
//   **"Paid" is a word only the backend may cause to appear.**
//
// `PaymentResultView` decides which of four things to render from the payment's
// own `status` — never from whether a request returned 200, never from a local
// flag set when the member tapped:
//
//   settled       → success
//   still open    → "we are confirming this"      (§22, verbatim)
//   timed out     → "taking longer than usual"    (still not a failure)
//   terminal-fail → failure, with the reason
//
// The third state is the one that is easy to get wrong. A payment that has not
// answered within five minutes has not failed; the client has simply stopped
// asking. Telling somebody it failed would be inventing an outcome, and telling
// them it succeeded would be worse.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { ActivityIndicator, Linking, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/design-system';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { STATUS_ICON_TONE } from '@/components/StatusPill';
import { AmountDisplay } from './AmountDisplay';
import { StatusBadge } from './StatusBadge';
import { presentPaymentStatus, presentRefundStatus, describeRefundReason } from '@/lib/domain/financial-status';
import { describeMoney, isZero } from '@/lib/domain/money';
import { parseNextAction } from '@/lib/integrations/payments';
import { formatRelativeTime } from '@/utils/format';
import type { PaymentIntent, Refund } from '@/types/financial';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';

// ── The in-flight state ──────────────────────────────────────────────────────

/**
 * "Payment status is being confirmed."
 *
 * The §22 screen. It shows the amount, says plainly that nothing is decided,
 * and offers a check-again button — because the one thing a member must not do
 * while a payment is unresolved is start a second one.
 */
export function PaymentPendingView({
  payment,
  hasTimedOut,
  onCheckNow,
  isChecking,
}: {
  payment: PaymentIntent;
  hasTimedOut: boolean;
  onCheckNow: () => void;
  isChecking?: boolean;
}) {
  const { tokens } = useTheme();

  // The provider's page is there for as long as the payment is open, and cannot be paid on twice. Somebody who closed
  // it before paying is not waiting for an answer: they need the page again (1 Jan 2027).
  const page = parseNextAction(payment.nextAction)?.url ?? null;

  const title = page
    ? 'Waiting for your payment'
    : hasTimedOut
      ? 'This is taking longer than usual'
      : 'Confirming your payment';
  const explanation = page
    ? 'If you have not paid yet, you can still do that on the payment page. If you have paid, there is nothing more to do: this changes as soon as the payment is confirmed.'
    : hasTimedOut
      ? 'Your payment has not been confirmed yet. We will send you a notification the moment it is — you do not need to stay on this screen, and you should not pay again.'
      : 'We are checking with the payment provider. This usually takes a few seconds. Please do not pay again.';

  // The whole of the payment screen, or of the payment sheet's full-screen page:
  // on the screen gutter (Wave 2l).
  return (
    <Gutter>
      <View
        className="items-center py-10"
        accessible={!page}
        accessibilityLiveRegion="polite"
        accessibilityLabel={
          page
            ? undefined
            : hasTimedOut
              ? `This is taking longer than usual. Your payment of ${describeMoney(payment.amount)} has not been confirmed yet. We will notify you when it is.`
              : `Confirming your payment of ${describeMoney(payment.amount)}. Please do not pay again.`
        }
      >
        <View className="w-20 h-20 rounded-full bg-surface-muted items-center justify-center mb-6">
          {hasTimedOut || page ? (
            <Icon name="hourglass-outline" size="lg" tone={STATUS_ICON_TONE.pending} />
          ) : (
            <ActivityIndicator size="large" color={tokens.color.info.default} />
          )}
        </View>

        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-xl font-bold text-center tracking-tight mb-2"
          accessibilityRole="header"
        >
          {title}
        </Text>

        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-sm font-medium text-center leading-relaxed mb-6"
        >
          {explanation}
        </Text>

        <Card className="w-full mb-6">
          <View className="flex-row items-center justify-between">
            <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-semibold">
              {payment.description}
            </Text>
            <AmountDisplay value={payment.amount} size="medium" />
          </View>
        </Card>

        {page ? (
          <Button
            label="Go to the payment page"
            size="lg"
            className="mb-3"
            accessibilityHint="Opens the payment provider's page in your browser"
            onPress={() => void Linking.openURL(page)}
          />
        ) : null}

        <TouchableOpacity
          onPress={onCheckNow}
          disabled={isChecking}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Check the payment status again"
          accessibilityState={{ busy: isChecking }}
          style={{ borderColor: tokens.color.border.default }}
          className="h-12 px-6 rounded-full border items-center justify-center"
        >
          <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold uppercase tracking-wider">
            {isChecking ? 'Checking…' : 'Check again'}
          </Text>
        </TouchableOpacity>
      </View>
    </Gutter>
  );
}

// ── The outcome ──────────────────────────────────────────────────────────────

interface PaymentResultProps {
  payment: PaymentIntent;
  /** What the payment bought, for the success line. */
  subjectLabel?: string;
  /** What is left to do once it is paid, under the success line. */
  nextStep?: string;
  primaryAction?: { label: string; onPress: () => void };
  secondaryAction?: { label: string; onPress: () => void };
}

export function PaymentResultView({
  payment,
  subjectLabel,
  nextStep,
  primaryAction,
  secondaryAction,
}: PaymentResultProps) {
  const { tokens } = useTheme();
  const status = presentPaymentStatus(payment.status);

  const succeeded = status.isSettled && payment.status !== 'Refunded';

  const headline = succeeded
    ? 'Payment complete'
    : payment.status === 'Refunded'
      ? 'Refunded'
      : payment.status === 'Cancelled'
        ? 'Payment cancelled'
        : payment.status === 'Expired'
          ? 'Payment expired'
          : 'Payment could not be completed';

  const recorded = subjectLabel
    ? `You paid for ${subjectLabel}. A record of this is in your wallet.`
    : 'A record of this is in your wallet.';

  const body = succeeded
    ? nextStep
      ? `${recorded} ${nextStep}`
      : recorded
    : payment.failureMessage
      ? payment.failureMessage
      : payment.status === 'Cancelled'
        ? 'Nothing was charged.'
        : payment.status === 'Expired'
          ? 'This payment took too long and nothing was charged. You can start again.'
          : 'Nothing was charged.';

  // The payment sheet's full-screen page, on the screen gutter like the
  // confirming state before it (Wave 2l).
  return (
    <Gutter>
      <View
        className="items-center py-10"
        accessible
        accessibilityLiveRegion="assertive"
        accessibilityLabel={`${headline}. ${describeMoney(payment.amount)}. ${body}`}
      >
        <View className="w-20 h-20 rounded-full bg-surface-muted items-center justify-center mb-6">
          <Icon name={status.icon as IconName} size="lg" tone={STATUS_ICON_TONE[status.tone]} />
        </View>

        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-xl font-bold text-center tracking-tight mb-2"
          accessibilityRole="header"
        >
          {headline}
        </Text>

        <AmountDisplay value={payment.amount} size="large" tone={succeeded ? 'default' : 'muted'} />

        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-sm font-medium text-center leading-relaxed mt-3 mb-6"
        >
          {body}
        </Text>

        {/* The reference. Shown for a completed payment because it is what
            support will ask for, and because a member's only handle on a payment
            is the one the platform gave them. */}
        {succeeded ? (
          <Card className="w-full mb-6">
            <ResultDetailRow label="Reference" value={payment.paymentIntentId} mono />
            {payment.capturedAt ? (
              <ResultDetailRow label="Paid" value={formatRelativeTime(payment.capturedAt)} />
            ) : null}
          </Card>
        ) : null}

        <View className="w-full" style={{ gap: 10 }}>
          {primaryAction ? (
            <Button label={primaryAction.label} size="lg" onPress={primaryAction.onPress} />
          ) : null}

          {secondaryAction ? (
            <TouchableOpacity
              onPress={secondaryAction.onPress}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={secondaryAction.label}
              className="py-3 items-center justify-center"
            >
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-xs font-bold uppercase tracking-wider"
              >
                {secondaryAction.label}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Gutter>
  );
}

function ResultDetailRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const { tokens } = useTheme();

  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} className="flex-row items-center justify-between py-1.5">
      <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-semibold">
        {label}
      </Text>
      <Text
        style={{ color: tokens.color.text.primary, fontFamily: mono ? 'monospace' : undefined }}
        className="text-xs font-bold"
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

// ── Refunds ──────────────────────────────────────────────────────────────────

/**
 * A refund against a payment: what has happened, for whoever paid and for whoever was paid.
 *
 * Money that comes back is a gain for the one and a loss for the other, so only
 * the payer sees it in green with its "+".
 */
export function RefundStatusList({
  refunds,
  reader = 'payer',
}: {
  refunds: Refund[];
  reader?: 'payer' | 'payee';
}) {
  const { tokens } = useTheme();

  if (refunds.length === 0) return null;

  return (
    <View style={{ gap: 8 }}>
      {refunds.map((refund) => {
        const status = presentRefundStatus(refund.status);

        return (
          <Card
            key={refund.refundId}
            accessible
            accessibilityLabel={`${status.description} ${describeMoney(refund.amount)}. ${describeRefundReason(refund.reason, reader)}. ${formatRelativeTime(refund.issuedAt)}.`}
          >
            <View className="flex-row items-center justify-between mb-2">
              <StatusBadge status={status} size="sm" />
              {/* Green with its "+" once the money is back, and plain while it is not. */}
              {status.isSettled && reader === 'payer' ? (
                <AmountDisplay value={refund.amount} size="medium" tone="credit" signed />
              ) : (
                <AmountDisplay value={refund.amount} size="medium" />
              )}
            </View>

            <Text style={{ color: tokens.color.text.primary }} className="text-xs font-semibold">
              {describeRefundReason(refund.reason, reader)}
            </Text>

            {refund.note ? (
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-[11px] font-medium mt-1 leading-relaxed"
              >
                {refund.note}
              </Text>
            ) : null}

            <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-semibold mt-2">
              {formatRelativeTime(refund.issuedAt)}
            </Text>
          </Card>
        );
      })}
    </View>
  );
}

/**
 * How much of a payment to Diaspora is still refundable, and how somebody asks.
 *
 * Rendered only where there is something to say. A payment to another member has
 * `DirectPaymentPanel` instead, where asking is a button. The server takes the
 * same request for these payments too; the app has no form for it yet.
 */
export function RefundEligibilityNote({ payment }: { payment: PaymentIntent }) {
  const status = presentPaymentStatus(payment.status);
  if (!status.isSettled || isZero(payment.refundableRemaining)) return null;

  const partial = !isZero(payment.refunded);
  const remaining = describeMoney(payment.refundableRemaining);
  const spoken = `${remaining} of this payment can still be refunded. `
    + 'Refunds are issued by Diaspora staff — contact support to ask for one.';

  return (
    <Notice tone="info" title={partial ? 'Partially refunded' : 'Refunds'} accessibilityLabel={spoken}>
      {remaining} of this payment can still be refunded. Refunds are issued by the Diaspora team — contact support
      if you think one is due.
    </Notice>
  );
}
