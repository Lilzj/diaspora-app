// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Promotion cards (Frontend Phase 6)
//
// The management and history surfaces. One row component serves "My Promotions",
// the dashboard's active list and the per-entity history, because they are the
// same object in three places and three components would drift.
//
// Status is never carried by colour alone: every row has a `<StatusBadge>` whose
// icon and full-sentence description come from `presentPlacementStatus`, and the
// row's own accessibility label repeats the state in words. §32.
//
// The countdown is the piece most worth getting right. A notice says a few days
// ahead that a promotion ends (1 Jan 2027), and this row says it to somebody who
// looks by themselves — which is why an expiring promotion is visually distinct
// here rather than just sorted higher.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/design-system';
import { Card } from '@/components/Card';
import { Notice, NoticeText } from '@/components/Notice';
import { StatusBadge } from '@/components/financial';
import { usePricing } from '@/providers/pricing-provider';
import { presentPlacementStatus, describeSubjectType } from '@/lib/domain/financial-status';
import { describePlacementKind } from '@/lib/domain/monetization-catalog';
import type { Promotion } from '@/types/monetization';
import { dateWords, spokenDate } from '@/lib/domain/date-words';

export interface PromotionRowProps {
  promotion: Promotion;
  onPress: () => void;
  /** Hides the subject-type line where the surrounding list is already one type. */
  hideSubject?: boolean;
}

export function PromotionRow({ promotion, onPress, hideSubject = false }: PromotionRowProps) {
  const { tokens } = useTheme();
  const pricing = usePricing();

  const status = presentPlacementStatus(promotion.status);
  const kind = describePlacementKind(promotion.kind);
  const subjectLabel = promotion.target
    ? promotion.target.noun
    : describeSubjectType(promotion.subjectType);

  const timing = describeTiming(promotion);

  const spoken = [
    `${kind.label} promotion on your ${subjectLabel}`,
    status.description,
    timing.spoken,
    promotion.paid ? `Paid ${pricing.describe(promotion.paid)}` : null,
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <Card
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint="Opens the promotion so you can manage it."
    >
      <View className="flex-row items-start">
        <View
          style={{ backgroundColor: tokens.color.neutral[100] }}
          className="w-10 h-10 rounded-xl items-center justify-center mr-3"
        >
          <Icon name={(promotion.target?.icon ?? kind.icon) as never} size="sm" tone="secondary" />
        </View>

        <View className="flex-1 mr-2">
          <Text
            style={{ color: tokens.color.text.primary }}
            className="text-sm font-bold tracking-tight"
            numberOfLines={1}
          >
            {kind.label}
          </Text>

          {!hideSubject ? (
            <Text
              style={{ color: tokens.color.text.secondary }}
              className="text-xs font-semibold mt-0.5"
              numberOfLines={1}
            >
              on your {subjectLabel}
            </Text>
          ) : null}

          <View className="mt-2">
            <StatusBadge status={status} size="sm" />
          </View>
        </View>

        <View className="items-end">
          {promotion.paid ? (
            <Text style={{ color: tokens.color.text.primary }} className="text-sm font-bold tracking-tight">
              {pricing.format(promotion.paid)}
            </Text>
          ) : null}
          <Icon name="chevron-forward" size="xs" tone="muted" style={{ marginTop: 6 }} />
        </View>
      </View>

      <View
        style={{ borderTopColor: tokens.color.border.default }}
        className="flex-row items-center border-t mt-3 pt-2.5"
      >
        <Icon name={timing.icon as never} size="xs" tone={promotion.isExpiringSoon ? 'warning' : 'muted'} />
        <Text
          style={{
            color: promotion.isExpiringSoon ? tokens.color.warning.default : tokens.color.text.placeholder,
          }}
          className="text-[11px] font-bold ml-1.5 flex-1"
        >
          {timing.label}
        </Text>

        <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-bold">
          {promotion.priorityWeight}× visibility
        </Text>
      </View>
    </Card>
  );
}

/**
 * When a promotion runs, in one line.
 *
 * Each case says something different: waiting for its payment, waiting for its
 * day, paused, live with time left, live and about to lapse, and finished. "Ends
 * in 0 days" is deliberately rendered as "Ends today" — a countdown that says
 * zero reads as broken.
 *
 * One that waits for its payment has no day to name: it starts when the payment
 * comes in. Nor has one whose day has come: the platform starts it within minutes
 * if it is paid for, and does not always say whether it is.
 */
export function describeTiming(promotion: Promotion): {
  label: string;
  spoken: string;
  icon: string;
} {
  if (promotion.status === 'Scheduled') {
    if (promotion.isPaid === false) {
      return {
        label: 'Waiting for its payment',
        spoken: 'It has not started yet. It is waiting for its payment',
        icon: 'card-outline',
      };
    }

    if (Date.parse(promotion.startsAt) <= Date.now()) {
      return { label: 'Not started yet', spoken: 'It has not started yet', icon: 'calendar-outline' };
    }

    const date = dateWords(promotion.startsAt);
    return {
      label: `Starts ${date}`,
      spoken: `It has not started yet. It begins on ${spokenDate(promotion.startsAt)}`,
      icon: 'calendar-outline',
    };
  }

  if (promotion.status === 'Paused' || promotion.pausedAt) {
    return {
      label: 'Paused, and your days are kept',
      spoken: 'It is paused, and the days that are left are kept',
      icon: 'pause-circle-outline',
    };
  }

  if (!promotion.isActive) {
    const date = promotion.endsAt ? dateWords(promotion.endsAt) : null;
    return {
      label: date ? `Ended ${date}` : 'Finished',
      spoken: date ? `It finished on ${spokenDate(promotion.endsAt)}` : 'It has finished',
      icon: 'flag-outline',
    };
  }

  if (promotion.daysRemaining === null) {
    return {
      label: 'Running — no end date',
      spoken: 'It is running with no end date',
      icon: 'infinite-outline',
    };
  }

  if (promotion.daysRemaining === 0) {
    return { label: 'Ends today', spoken: 'It ends today', icon: 'alarm-outline' };
  }

  return {
    label: `${promotion.daysRemaining} ${promotion.daysRemaining === 1 ? 'day' : 'days'} left`,
    spoken: `${promotion.daysRemaining} ${promotion.daysRemaining === 1 ? 'day' : 'days'} left`,
    icon: promotion.isExpiringSoon ? 'alarm-outline' : 'time-outline',
  };
}

/**
 * The prominent card on the monetization dashboard, for a promotion about to
 * lapse.
 *
 * Separate from the row because it does a different job: the row lists, this one
 * interrupts. It carries the renewal action directly, because a warning whose
 * remedy is two taps away is a warning people scroll past.
 */
export function ExpiringPromotionCard({
  promotion,
  onRenew,
  onView,
}: {
  promotion: Promotion;
  onRenew: () => void;
  onView: () => void;
}) {
  const kind = describePlacementKind(promotion.kind);
  const timing = describeTiming(promotion);
  const subjectLabel = promotion.target?.noun ?? describeSubjectType(promotion.subjectType);
  const see = { label: 'See it', onPress: onView, accessibilityHint: 'See this promotion' };
  const extend = {
    label: 'Extend it',
    onPress: onRenew,
    accessibilityHint: `Extend the promotion on your ${subjectLabel}`,
  };

  // The alarm names what is running out. A notice with buttons is not one element,
  // so its sentence carries the alert the whole card used to.
  return (
    <Notice
      tone="warning"
      icon="alarm-outline"
      title={timing.label}
      accessibilityLabel={`Your ${kind.label.toLowerCase()} promotion on your ${subjectLabel} ${timing.spoken}.`}
      actions={promotion.isRenewable ? [extend, see] : [see]}
    >
      <NoticeText accessibilityRole="alert">
        Your {kind.label.toLowerCase()} on your {subjectLabel} is ending. When it ends, your {subjectLabel} goes
        back to its normal position.
      </NoticeText>
    </Notice>
  );
}
