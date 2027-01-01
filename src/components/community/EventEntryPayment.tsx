import React from 'react';
import { Text, View } from 'react-native';
import { SubjectPaymentButton } from '@/components/financial';
import { useDirectPaymentQuote } from '@/hooks/financial';
import { formatPrice } from '@/lib/domain/money';
import { FinancialErrorCodes } from '@/lib/transport/financial-errors';

export interface EventEntryPaymentProps {
  /** Of the event, or of one date of a series: the server knows both by the same id. */
  eventId: string;
  title: string;
  /** For one person. Nothing is shown without it. */
  price: number | null | undefined;
  currency: string | null | undefined;
  payeeName: string;
  details?: { label: string; value: string }[];
  /** An organisation has no wallet, so its price is paid at the door. */
  isForOrganisation: boolean;
  /** Whoever waits for a place has answered already, and is not told to. */
  isWaiting?: boolean;
  onMessage?: () => void;
}

const SEPARATE = 'mt-5 pt-5 border-t border-faint';
const NOTE = 'text-[11px] font-semibold text-content-muted text-center leading-relaxed';

/**
 * Paying to come to an event, never offered to whoever organises it (1 Jan 2027).
 *
 * **Who may pay is the server's answer.** Somebody needs a place first, and an event that takes no
 * answers gives out none. Whoever paid and then gave up their place still finds their payment here.
 */
export function EventEntryPayment({
  eventId,
  title,
  price,
  currency,
  payeeName,
  details,
  isForOrganisation,
  isWaiting = false,
  onMessage,
}: EventEntryPaymentProps) {
  const isPaidHere = Boolean(price) && !isForOrganisation;
  const { data: quote, isLoading } = useDirectPaymentQuote('Event', isPaidHere ? eventId : undefined);

  if (!price) return null;
  const words = formatPrice(price, currency);

  if (isForOrganisation) {
    return (
      <View className={SEPARATE}>
        <Text className={NOTE}>{words} per person, paid at the door.</Text>
      </View>
    );
  }

  const needsPlace = quote?.refusalCode === FinancialErrorCodes.DirectPaymentPlaceFirst;

  return (
    <View className={SEPARATE}>
      <SubjectPaymentButton
        subjectType="Event"
        subjectId={eventId}
        subjectTitle={title}
        amount={price}
        currency={currency ?? ''}
        payeeName={payeeName}
        what="entry"
        details={details}
        onMessage={onMessage}
        // Until the server has answered, a button could be one that somebody without a place cannot use.
        isOffered={!isLoading && !needsPlace}
      />
      {needsPlace && !quote?.payment ? (
        <Text className={NOTE}>
          {isWaiting
            ? `You can pay the ${words} entry from your wallet once you have a place.`
            : `Say that you are going first. Then you can pay the ${words} entry from your wallet.`}
        </Text>
      ) : null}
    </View>
  );
}
