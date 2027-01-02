// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — A payment between two members, and its way back (1 Jan 2027)
//
// The part of the payment page that is about the two people: whom it went to or
// came from, and how the money goes back.
//
// The owner's rule: whoever was paid can give it back at any time, by
// themselves. Whoever paid can ask for it, and staff decide when the two do not
// agree. So one of them has a button that moves money, and the other has one
// that asks.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceCard } from '@/components/ChoiceCard';
import { Input } from '@/components/Input';
import { Notice } from '@/components/Notice';
import { ModalScreen } from '@/components/overlays/AppModal';
import {
  useCurrencies,
  useDirectPayment,
  useGiveBackPayment,
  useRequestRefund,
  useWithdrawRefundRequest,
} from '@/hooks/financial';
import { formatMoney, isGreaterThan, isZero, toRequestAmount } from '@/lib/domain/money';
import { presentPaymentStatus } from '@/lib/domain/financial-status';
import { ConversationHub } from '@/lib/transport/conversation-hub';
import { FinancialErrorCodes, toFinancialError, withHint, type FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { formatRelativeTime } from '@/utils/format';
import type { ConversationContextType } from '@/types/conversation';
import type { AskableRefundReason, Money, PaymentIntent, RefundRequest } from '@/types/financial';
import { FinancialErrorInline } from './FinancialError';
import { AmountInput, useParsedAmount } from './PaymentInputs';
import { PaymentConfirmButton, ReviewDetailRow } from './PaymentReview';

/** The server's limit for a note, either way. */
const MAX_NOTE = 512;

/** Which of the two is reading it. */
export function useReaderOfPayment(payment: PaymentIntent | undefined): 'payer' | 'payee' {
  const memberId = useAuthStore((state) => state.user?.userId);
  if (!payment || !memberId) return 'payer';
  // Nobody but whoever paid and the people who run the organisation can open a payment to one.
  if (payment.payeeOrganizationId) return payment.payerUserId === memberId ? 'payer' : 'payee';
  return payment.payeeUserId === memberId ? 'payee' : 'payer';
}

/** What an amount in the field is, as the field writes it. */
function typed(amount: Money): string {
  return amount.exponent === 0 ? String(amount.minorUnits) : toRequestAmount(amount).toFixed(amount.exponent);
}

export function DirectPaymentPanel({ payment }: { payment: PaymentIntent }) {
  const reader = useReaderOfPayment(payment);
  const { data, isError, error, refetch } = useDirectPayment(payment.paymentIntentId);
  const [sheet, setSheet] = useState<'give' | 'ask' | null>(null);

  const other = data?.otherParty ?? null;
  const name = other?.name ?? (reader === 'payee' ? 'Whoever paid you' : 'Whoever you paid');
  const request = data?.refundRequest ?? null;
  const isOpen = request?.status === 'Requested';
  const isLeft = presentPaymentStatus(payment.status).isSettled && !isZero(payment.refundableRemaining);

  return (
    <View className="mt-4" style={{ gap: 16 }}>
      <Card>
        <ReviewDetailRow label={reader === 'payee' ? 'From' : 'To'} value={name} />
        {other?.organizationId ? (
          <Button
            label="See the organisation"
            variant="outline"
            icon="people-outline"
            className="mt-2"
            onPress={() => router.push(`/community-life/org/${other.organizationId}`)}
          />
        ) : other?.userId && !other.isErased ? (
          <Button
            label={`Message ${other.name}`}
            wrapLabel
            variant="outline"
            icon="chatbubble-outline"
            className="mt-2"
            onPress={() => void openChat(payment, other.userId!, other.name)}
          />
        ) : null}
      </Card>

      {/* Without the answer nobody can tell whether it is asked back, so that is said before the button. */}
      {isError ? <FinancialErrorInline error={toFinancialError(error)} onRetry={() => void refetch()} /> : null}

      {request ? <RefundRequestNotice request={request} reader={reader} name={name} paymentId={payment.paymentIntentId} /> : null}

      {isLeft && reader === 'payee' ? (
        <Button
          label={isOpen ? 'Give the money back' : 'Give money back'}
          variant={isOpen ? 'primary' : 'outline'}
          onPress={() => setSheet('give')}
        />
      ) : null}

      {isLeft && reader === 'payer' && data && !isOpen ? (
        <Button label="Ask for your money back" variant="outline" onPress={() => setSheet('ask')} />
      ) : null}

      <GiveBackSheet
        key={`give-${payment.refundableRemaining.minorUnits}-${request?.refundRequestId ?? 'none'}`}
        visible={sheet === 'give'}
        onClose={() => setSheet(null)}
        payment={payment}
        // What they ask for, when they ask for a part.
        suggested={
          isOpen && request && !isGreaterThan(request.amount, payment.refundableRemaining)
            ? request.amount
            : payment.refundableRemaining
        }
        name={name}
      />
      <AskBackSheet visible={sheet === 'ask'} onClose={() => setSheet(null)} payment={payment} name={name} />
    </View>
  );
}

/** What each thing that can be paid for is called in a conversation, and where its page is. */
const PAID_FOR: Record<string, { contextType: ConversationContextType; page: string }> = {
  MarketplaceListing: { contextType: 'MarketplaceListing', page: '/marketplace' },
  HousingListing: { contextType: 'HousingListing', page: '/housing' },
  Event: { contextType: 'CommunityEvent', page: '/community-life/event' },
};

function openChat(payment: PaymentIntent, recipientId: string, recipientName: string) {
  const { contextType, page } = PAID_FOR[payment.subjectType ?? ''] ?? PAID_FOR.MarketplaceListing;

  return ConversationHub.openOrCreateConversation({
    recipientId,
    recipientName,
    contextType,
    entityId: payment.subjectId ?? '',
    entityTitle: payment.description,
    entityPrice: formatMoney(payment.amount),
    deepLink: `${page}/${payment.subjectId}`,
    campaignSource: 'payment',
  });
}

/** Whose money it was paid into, for the one who reads it there. */
const paidInto = (payment: PaymentIntent) =>
  payment.payeeOrganizationId ? 'the wallet of your organisation' : 'your wallet';

// ── Where a request stands ───────────────────────────────────────────────────

const ASKED_BECAUSE: Record<string, string> = {
  NotDelivered: 'They say that they did not get what they paid for.',
  Duplicate: 'They say that they paid twice.',
};

function RefundRequestNotice({
  request,
  reader,
  name,
  paymentId,
}: {
  request: RefundRequest;
  reader: 'payer' | 'payee';
  name: string;
  paymentId: string;
}) {
  const withdraw = useWithdrawRefundRequest(paymentId);
  const amount = formatMoney(request.amount);
  const when = formatRelativeTime(request.requestedAt);

  if (request.status === 'Requested') {
    if (reader === 'payee') {
      const because = ASKED_BECAUSE[request.reason];

      return (
        <Notice tone="warning" title={`${name} asks for ${amount} back`}>
          {because ? `${because} ` : ''}They wrote: “{request.note}”{'\n\n'}If you do not give it back, Diaspora
          decides. Asked {when}.
        </Notice>
      );
    }

    return (
      <View style={{ gap: 12 }}>
        <Notice
          tone="info"
          title={`You asked for ${amount} back`}
          actions={[
            {
              label: 'Take back the request',
              isLoading: withdraw.isPending,
              disabled: withdraw.isPending,
              onPress: () => withdraw.mutate(request.refundRequestId),
            },
          ]}
        >
          {name} can give it back at any time. If they do not, Diaspora decides, and we tell you. Asked {when}.
        </Notice>
        {withdraw.isError ? <FinancialErrorInline error={toFinancialError(withdraw.error, 'mutating')} /> : null}
      </View>
    );
  }

  if (request.status === 'Rejected') {
    return reader === 'payee' ? (
      <Notice tone="info" title="The money stays where it is">
        {name} asked for {amount} back, and Diaspora decided against it.
      </Notice>
    ) : (
      <Notice
        tone="info"
        title="Diaspora turned your request down"
        actions={[{ label: 'Appeal', onPress: () => router.push('/profile/appeals') }]}
      >
        {request.decisionNote ?? `You asked for ${amount} back.`}
      </Notice>
    );
  }

  // Approved: what came back is listed as a refund. Withdrawn: there is nothing to say.
  return null;
}

// ── Giving it back ───────────────────────────────────────────────────────────

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  payment: PaymentIntent;
  name: string;
}

function GiveBackSheet({ visible, onClose, payment, name, suggested }: SheetProps & { suggested: Money }) {
  const { data: currencies } = useCurrencies();
  const { showToast } = useNotification();
  const giveBack = useGiveBackPayment(payment.paymentIntentId);

  const left = payment.refundableRemaining;
  const [amountText, setAmountText] = useState(typed(suggested));
  const [note, setNote] = useState('');
  const [error, setError] = useState<FinancialError | null>(null);

  const amount = useParsedAmount(amountText, left.currency, currencies);
  const tooMuch = amount !== null && isGreaterThan(amount, left);
  const isReady = amount !== null && !isZero(amount) && !tooMuch;

  const handleGiveBack = async () => {
    if (!amount || !isReady) return;
    setError(null);

    try {
      await giveBack.mutateAsync({ amount, note: note.trim() || undefined });
      onClose();
      showToast({
        type: 'success',
        title: `You gave ${formatMoney(amount)} back`,
        message: `It is in the wallet of ${name}.`,
      });
    } catch (cause) {
      setError(
        withHint(
          toFinancialError(cause, 'mutating'),
          FinancialErrorCodes.InsufficientFunds,
          'Add money to it first, or give back a part.'
        )
      );
    }
  };

  return (
    <ModalScreen
      visible={visible}
      onClose={onClose}
      title="Give money back"
      closeDisabled={giveBack.isPending}
      footer={
        <PaymentConfirmButton
          label="Give back"
          amount={isReady ? amount : null}
          onPress={() => void handleGiveBack()}
          isSubmitting={giveBack.isPending}
          disabled={!isReady}
        />
      }
    >
      <Text className="text-sm text-content-secondary mb-5 leading-relaxed">
        It goes from {paidInto(payment)} into the wallet of {name} at once, and you cannot undo it.
      </Text>

      <AmountInput
        value={amountText}
        onChangeText={setAmountText}
        currency={left.currency}
        currencies={currencies}
        label="How much"
        error={tooMuch ? `You can give back ${formatMoney(left)} at most.` : null}
      />

      <Input
        className="mt-5"
        label="A message for them (optional)"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={MAX_NOTE}
        placeholder="Why you give it back"
      />

      {error ? (
        <View className="mt-5">
          <FinancialErrorInline error={error} />
        </View>
      ) : null}
    </ModalScreen>
  );
}

// ── Asking for it back ───────────────────────────────────────────────────────

const REASONS: { value: AskableRefundReason; title: string }[] = [
  { value: 'NotDelivered', title: 'I did not get what I paid for' },
  { value: 'Duplicate', title: 'I paid twice' },
  { value: 'RequestedByPayer', title: 'Something else' },
];

function AskBackSheet({ visible, onClose, payment, name }: SheetProps) {
  const { data: currencies } = useCurrencies();
  const { showToast } = useNotification();
  const ask = useRequestRefund(payment.paymentIntentId);

  const left = payment.refundableRemaining;
  const [reason, setReason] = useState<AskableRefundReason | null>(null);
  const [amountText, setAmountText] = useState(typed(left));
  const [note, setNote] = useState('');
  const [error, setError] = useState<FinancialError | null>(null);

  const amount = useParsedAmount(amountText, left.currency, currencies);
  const tooMuch = amount !== null && isGreaterThan(amount, left);
  const missing = !reason
    ? 'Choose what went wrong.'
    : amount === null || isZero(amount) || tooMuch
      ? 'Say how much you ask for.'
      : note.trim().length === 0
        ? 'Say what happened.'
        : null;

  const handleAsk = async () => {
    if (!reason || !amount || missing) return;
    setError(null);

    try {
      await ask.mutateAsync({ amount, reason, note: note.trim() });
      onClose();
      showToast({
        type: 'success',
        title: 'We have your request',
        message: `${name} can give the money back at any time. If they do not, Diaspora decides, and we tell you.`,
      });
    } catch (cause) {
      setError(toFinancialError(cause, 'mutating'));
    }
  };

  return (
    <ModalScreen
      visible={visible}
      onClose={onClose}
      title="Ask for your money back"
      closeDisabled={ask.isPending}
      footer={
        <PaymentConfirmButton
          label="Send the request"
          onPress={() => void handleAsk()}
          isSubmitting={ask.isPending}
          disabled={missing !== null}
          disabledReason={missing}
        />
      }
    >
      <Text className="text-sm text-content-secondary mb-5 leading-relaxed">
        {name} {payment.payeeOrganizationId ? 'can read this request and give' : 'sees this request and can give'} the
        money back at once. If the two of you do not agree, Diaspora decides.
        Diaspora can only take back what is still in their wallet.
      </Text>

      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {REASONS.map((option) => (
          <ChoiceCard
            key={option.value}
            title={option.title}
            selected={reason === option.value}
            onPress={() => setReason(option.value)}
          />
        ))}
      </View>

      <View className="mt-5">
        <AmountInput
          value={amountText}
          onChangeText={setAmountText}
          currency={left.currency}
          currencies={currencies}
          label="How much"
          error={tooMuch ? `There is ${formatMoney(left)} left of this payment.` : null}
        />
      </View>

      <Input
        className="mt-5"
        label="What happened"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={MAX_NOTE}
        placeholder={`${name} and Diaspora read this`}
      />

      {error ? (
        <View className="mt-5">
          <FinancialErrorInline error={error} />
        </View>
      ) : null}
    </ModalScreen>
  );
}
