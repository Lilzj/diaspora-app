// Financial hooks: from one member's wallet into another's. ./index.ts is the overview of the whole module.

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as api from '@/lib/api/financial-api';
import { financialKeys } from '@/lib/api/financial-api';
import { isLostRace, shouldRetryQuery } from '@/lib/transport/financial-errors';
import { acquireIdempotencyKey, releaseIdempotencyKey, type OperationScope } from '@/lib/domain/idempotency';
import { toRequestAmount } from '@/lib/domain/money';
import type { AskableRefundReason, Money } from '@/types/financial';
import { invalidateAfterMoneyMoved } from './payments';
import { mutationOptions, readOptions } from './shared';
import { useFinancialAccess } from './wallet';

/**
 * What something costs and whether the member can pay for it, asked of the server.
 *
 * `payment` in the answer is their last payment for it. It is how the app finds out whether a payment
 * went through when the answer to it was lost.
 */
export function useDirectPaymentQuote(subjectType: string, subjectId: string | undefined) {
  const access = useFinancialAccess();

  return useQuery({
    queryKey: financialKeys.directPaymentQuote(subjectType, subjectId ?? 'none'),
    queryFn: () => api.fetchDirectPaymentQuote(subjectType, subjectId!),
    enabled: Boolean(subjectId) && access.canReadPayments,
    retry: shouldRetryQuery,
    // A price, a balance and who came first: each can have changed since the page was last open.
    staleTime: 0,
  });
}

/**
 * Sends something that moves money, and sends it once more when another request was quicker.
 *
 * Only then, and with the same key: that request did nothing for us, and the key makes sure that a
 * second one cannot do it twice.
 */
async function sendOnceMoreAfterALostRace<T>(send: () => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (cause) {
    if (!isLostRace(cause)) throw cause;
    return send();
  }
}

/**
 * Keeps one key for one act until the server has answered it.
 *
 * An answer ends the key, whether it was yes or no: a refused payment was not made, so the next one is
 * another. Only a request without an answer keeps it, because that one may have been made.
 */
export async function withKey<T>(scope: OperationScope, act: (idempotencyKey: string) => Promise<T>): Promise<T> {
  const idempotencyKey = await acquireIdempotencyKey(scope);

  try {
    const answer = await sendOnceMoreAfterALostRace(() => act(idempotencyKey));
    await releaseIdempotencyKey(scope);
    return answer;
  } catch (cause) {
    if (!isUnanswered(cause)) await releaseIdempotencyKey(scope);
    throw cause;
  }
}

function isUnanswered(cause: unknown): boolean {
  return (cause as { isIndeterminate?: boolean } | null)?.isIndeterminate === true;
}

export interface PayForSubject {
  subjectType: string;
  subjectId: string;
  /** The price the member was shown, from the quote. */
  price: Money;
}

/** Pays another member from the wallet. */
export function usePayDirectly() {
  const queryClient = useQueryClient();

  return useMutation({
    ...mutationOptions,
    mutationFn: ({ subjectType, subjectId, price }: PayForSubject) =>
      withKey({ operation: 'direct-payment', subject: `${subjectType}:${subjectId}` }, (idempotencyKey) =>
        api.payDirectly({
          subjectType,
          subjectId,
          amount: toRequestAmount(price),
          currency: price.currency,
          idempotencyKey,
        })
      ),
    onSuccess: (payment) => {
      queryClient.setQueryData(financialKeys.payment(payment.paymentIntentId), payment);
      invalidateAfterMoneyMoved(queryClient);
    },
    // A refusal says that the quote on the screen is out of date: sold, paid for, or a new price.
    onError: (_cause, { subjectType, subjectId }) =>
      queryClient.invalidateQueries({ queryKey: financialKeys.directPaymentQuote(subjectType, subjectId) }),
  });
}

/** What other members paid the caller. */
export function useReceivedPayments(take = 50, enabled = true) {
  const access = useFinancialAccess();

  return useQuery({
    queryKey: financialKeys.receivedPayments(),
    queryFn: () => api.fetchReceivedPayments({ take }),
    enabled: enabled && access.canReadPayments,
    ...readOptions,
  });
}

/** One payment between two members, and whether its money is asked back. */
export function useDirectPayment(paymentIntentId: string | undefined, enabled = true) {
  const access = useFinancialAccess();

  return useQuery({
    queryKey: financialKeys.directPayment(paymentIntentId ?? 'none'),
    queryFn: () => api.fetchDirectPayment(paymentIntentId!),
    enabled: enabled && Boolean(paymentIntentId) && access.canReadPayments,
    retry: shouldRetryQuery,
    staleTime: 0,
  });
}

/** Gives back what another member paid, in whole or in part. */
export function useGiveBackPayment(paymentIntentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...mutationOptions,
    mutationFn: ({ amount, note }: { amount: Money; note?: string }) =>
      withKey(
        // The amount too: giving back a second part of a payment is another act, not the first one again.
        {
          operation: 'give-back',
          subject: paymentIntentId,
          discriminator: `${amount.minorUnits}${amount.currency}`,
        },
        (idempotencyKey) =>
          api.giveBackPayment(paymentIntentId, { amount: toRequestAmount(amount), note, idempotencyKey })
      ),
    onSuccess: (payment) => {
      queryClient.setQueryData(financialKeys.payment(paymentIntentId), payment);
      invalidateAfterMoneyMoved(queryClient);
    },
    onError: () => refreshPayment(queryClient, paymentIntentId),
  });
}

/** Asks for money back. */
export function useRequestRefund(paymentIntentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...mutationOptions,
    mutationFn: ({ amount, reason, note }: { amount?: Money; reason: AskableRefundReason; note: string }) =>
      api.requestRefund(paymentIntentId, { amount: amount && toRequestAmount(amount), reason, note }),
    onSettled: () => refreshPayment(queryClient, paymentIntentId),
  });
}

/** Takes back a request that nobody has answered. */
export function useWithdrawRefundRequest(paymentIntentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...mutationOptions,
    mutationFn: (refundRequestId: string) => api.withdrawRefundRequest(refundRequestId),
    onSettled: () => refreshPayment(queryClient, paymentIntentId),
  });
}

function refreshPayment(queryClient: QueryClient, paymentIntentId: string): void {
  void queryClient.invalidateQueries({ queryKey: financialKeys.payment(paymentIntentId) });
  void queryClient.invalidateQueries({ queryKey: financialKeys.directPayment(paymentIntentId) });
}
