// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Paying a member for something (Frontend Phase 5)
//
// One component that lets Marketplace, Events and Housing take a payment
// without any of them containing payment logic. §14's division, made concrete:
//
//   the vertical owns the listing, the event, the property
//   B15 owns the money
//   this composes the two, and belongs to neither
//
// **The money goes from the member's wallet into the other member's (owner,
// 1 Jan 2027).** Before that the button finished no payment. The server says what
// the thing costs, whether it can be had and whether this member has paid for it
// already, and one tap on the page that opens pays for it.
//
// The button says nothing about the thing itself: the server marks an item sold
// when its last one is paid for, and the page shows that as it does any sale.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/design-system';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { WalletPaymentSheet } from './WalletPaymentSheet';
import { useCanTransact, useCurrencies, useDirectPaymentQuote } from '@/hooks/financial';
import { formatMoney, isZero, moneyFromMajor } from '@/lib/domain/money';
import { FinancialErrorCodes } from '@/lib/transport/financial-errors';
import { formatRelativeTime } from '@/utils/format';
import type { MonetizationSubjectType } from '@/types/financial';

export interface SubjectPaymentProps {
  /** The vertical's own type name, in B15's vocabulary. */
  subjectType: MonetizationSubjectType;
  subjectId: string;
  /** What is being paid for, in the member's words. */
  subjectTitle: string;
  /** What the page shows, in major units. Only until the server has said what it costs. */
  amount: number;
  currency: string;
  /** Who gets the money, by name. */
  payeeName: string;
  /** What is paid, where that is not the whole price: "deposit", "entry". */
  what?: string;
  /** Extra review rows: a date, a place, a deposit period. */
  details?: { label: string; value: string; icon?: string }[];
  /** What is left to agree on once it is paid. */
  nextStep?: string;
  /** Opens the chat with whoever gets the money. */
  onMessage?: () => void;
  /**
   * Whether the page still offers it. A sold item cannot be paid for, but whoever
   * paid for it still finds their payment here.
   */
  isOffered?: boolean;
  /** Called once the page of a made payment closes: the screen's own copy of the thing is out of date. */
  onPaid?: () => void;
  /** A sentence under the button explaining what paying does and does not do. */
  disclosure?: string;
  /**
   * Outline unless a screen's one action is paying. Every screen that sells
   * something already leads with talking: "Ask to view this property", "Message
   * seller", "Message organizer". The owner chose that over making paying the
   * primary (14 Dec 2026): Diaspora does not hold the money, so a member should
   * talk before they pay, and a second amber button breaks one primary per screen
   * (OD-2). Paying is never teal (VI-072).
   */
  variant?: 'primary' | 'secondary';
}

/** What the page says already, by itself: there is no price to pay, or it is sold. */
const SAID_BY_THE_PAGE: readonly string[] = [
  FinancialErrorCodes.DirectPaymentNoPrice,
  FinancialErrorCodes.DirectPaymentOwnSubject,
  FinancialErrorCodes.DirectPaymentSubjectOver,
  FinancialErrorCodes.DirectPaymentAlreadyPaid,
];

export function SubjectPaymentButton({
  subjectType,
  subjectId,
  subjectTitle,
  amount,
  currency,
  payeeName,
  what,
  details,
  nextStep,
  onMessage,
  isOffered = true,
  onPaid,
  disclosure,
  variant = 'secondary',
}: SubjectPaymentProps) {
  const { tokens } = useTheme();
  const { data: currencies } = useCurrencies();
  const { canTransact, blockedBy } = useCanTransact();
  const { data: quote } = useDirectPaymentQuote(subjectType, subjectId);

  const [sheetOpen, setSheetOpen] = useState(false);
  // What came of the last payment is never the first thing on a new one.
  const [openings, setOpenings] = useState(0);
  const openSheet = () => {
    setOpenings((count) => count + 1);
    setSheetOpen(true);
  };

  const shown = useMemo(() => moneyFromMajor(amount, currency, currencies), [amount, currency, currencies]);
  const price = quote?.price ?? shown;
  const payment = quote?.payment ?? null;

  const refusalCode = quote && !quote.canPay ? (quote.refusalCode ?? '') : null;
  const isForSale = isOffered && !isZero(price) && !(refusalCode !== null && SAID_BY_THE_PAGE.includes(refusalCode));

  const reason = blockedBy
    ? (blockedBy.hint ?? blockedBy.message)
    : !canTransact
      ? 'Diaspora verification is needed before you can pay.'
      : refusalCode !== null
        ? (quote?.refusalMessage ?? 'You cannot pay for this at the moment.')
        : null;

  const label = `Pay ${formatMoney(price)}${what ? ` ${what}` : ''} from your wallet`;

  return (
    <>
      {payment ? (
        <Notice
          tone="success"
          title={`You paid ${formatMoney(payment.amount)} for this`}
          className={isForSale ? 'mb-3' : undefined}
          actions={[
            { label: 'See the payment', onPress: () => router.push(`/wallet/payments/${payment.paymentIntentId}`) },
          ]}
        >
          {formatRelativeTime(payment.capturedAt ?? payment.createdAt)}, to {payeeName}.
        </Notice>
      ) : null}

      {isForSale ? (
        <>
          {/* The shared `Button`: outline beside the screen's own primary, or the
              ordinary amber primary, near-black words (OD-1), where paying is the one
              action. It was the app's one teal primary, white on teal (VI-072). */}
          <Button
            label={label}
            variant={variant === 'primary' ? 'primary' : 'outline'}
            icon="wallet-outline"
            onPress={openSheet}
            disabled={reason !== null}
            accessibilityLabel={reason !== null ? `${label}. Unavailable: ${reason}` : label}
          />

          {(reason ?? disclosure) ? (
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-medium text-center mt-2 leading-relaxed"
            >
              {reason ?? disclosure}
            </Text>
          ) : null}
        </>
      ) : null}

      {/* Mounted whether or not it is for sale: the last one is sold at the very moment it is paid
          for, and the page that says so must not go away with the button. */}
      <WalletPaymentSheet
        key={openings}
        visible={sheetOpen}
        onClose={(hasPaid) => {
          setSheetOpen(false);
          if (hasPaid) onPaid?.();
        }}
        subjectType={subjectType}
        subjectId={subjectId}
        title={subjectTitle}
        payeeName={payeeName}
        details={details}
        nextStep={nextStep}
        onMessage={onMessage}
      />
    </>
  );
}

/**
 * The sentence that must sit under any pay-a-stranger button on this platform.
 *
 * Diaspora holds nothing in escrow — see `/wallet/protection` and
 * `financial-gaps.ts` → `protection` — and a payment button without that
 * caveat implies a guarantee the platform has not built.
 */
export function NoEscrowDisclosure({ compact = false }: { compact?: boolean }) {
  const { tokens } = useTheme();

  return (
    <TouchableOpacity
      onPress={() => router.push('/safety/trading' as never)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel="Diaspora does not hold this money. Only pay someone you know or trust. Tap to read how to trade safely."
      className={compact ? 'mt-2' : 'mt-3'}
    >
      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-medium text-center leading-relaxed"
      >
        Diaspora does not hold this money — it goes straight to the other person. Only pay
        someone you know or trust, and check their trust level first.{' '}
        {/* Bold and neutral, as TradeSafetyNote writes these words: amber is for one action (OD-2, Wave 3i). */}
        <Text style={{ color: tokens.color.text.primary }} className="font-bold">
          How to trade safely
        </Text>
      </Text>
    </TouchableOpacity>
  );
}
