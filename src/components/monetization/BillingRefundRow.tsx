// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Billing's refund, as a row of its card
//
// A refund is on record from the moment the provider is asked for it, so one can
// be waiting or can have been refused. Every row used to say "Refunded" with a
// green "+": now the platform's own state says what happened, and the "+" and its
// green are for money that has come back. Payment Result says the same words.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { useTheme } from '@/design-system';
import { dateWords, spokenDate } from '@/lib/domain/date-words';
import { presentRefundStatus } from '@/lib/domain/financial-status';
import { usePricing } from '@/providers/pricing-provider';
import type { Refund } from '@/types/financial';

export function BillingRefundRow({
  refund,
  first,
  onPress,
}: {
  refund: Refund;
  /** The card's first row has no line above it. */
  first: boolean;
  onPress: () => void;
}) {
  const { tokens } = useTheme();
  const pricing = usePricing();
  const status = presentRefundStatus(refund.status);
  const spoken = `Refund of ${pricing.describe(refund.amount)} on ${spokenDate(refund.issuedAt)}.`;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={status.isSettled ? spoken : `${spoken} ${status.description}`}
      style={{ borderTopColor: tokens.color.border.default, borderTopWidth: first ? 0 : 1 }}
      className="flex-row items-center px-4 py-3.5"
    >
      <Icon
        name={status.isSettled ? 'return-down-back-outline' : (status.icon as IconName)}
        size="xs"
        tone={status.isSettled ? 'success' : 'secondary'}
        style={{ marginRight: 12 }}
      />
      <View className="flex-1">
        <Text style={{ color: tokens.color.text.primary }} className="text-sm font-semibold">
          {status.label}
        </Text>
        <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-medium mt-0.5">
          {dateWords(refund.issuedAt)}
        </Text>
      </View>
      {status.isSettled ? (
        <Text style={{ color: tokens.color.success.default }} className="text-sm font-bold">
          +{pricing.format(refund.amount)}
        </Text>
      ) : (
        <Text style={{ color: tokens.color.text.primary }} className="text-sm font-bold">
          {pricing.format(refund.amount)}
        </Text>
      )}
    </TouchableOpacity>
  );
}
