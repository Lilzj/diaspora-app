// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Points, revenue, referral and discovery panels (Phase 7)
//
// The money-adjacent surfaces. Three rules run through all of them and each one
// is a rule the brief states:
//
//   §10  points are a count and never a `Money`. `PointsBalanceCard` renders a
//        number with a unit; `RevenueBreakdown` renders `Money` through
//        `AmountDisplay`. There is no component here that can render either.
//
//   §17  pending is not available. `RevenueHeadline` puts them in separate
//        cells with separate tones and separate labels, and there is no
//        addition anywhere — the totals are the server's.
//
//   §18  a signup is not a qualified referral. `ReferralStats` shows four
//        distinct figures rather than one, because collapsing them is exactly
//        how a dashboard comes to promise money the platform never owed.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/design-system';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { AmountDisplay, StatusBadge } from '@/components/financial';
import { StatusPill, STATUS_ICON_TONE, STATUS_TEXT } from '@/components/StatusPill';
import { Avatar } from '@/components/Avatar';
import { formatCount, formatPoints, presentEarningState } from '@/lib/domain/creator-economy';
import { presentWithdrawalStatus } from '@/lib/domain/financial-status';
import { servedIconName } from '@/lib/platform/served-icon';
import { formatRelativeTime } from '@/utils/format';
import { CreatorCard } from './CreatorPrimitives';
import { SimulatedFigure } from './CreatorGapNotice';
import type {
  CreatorEarning,
  CreatorLeaderboard,
  CreatorLeaderboardEntry,
  CreatorPoints,
  CreatorRecommendation,
  CreatorReferral,
  CreatorReferralProgramme,
  CreatorRevenueSummary,
  CreatorReward,
  PublicCreator,
} from '@/types/creator-economy';
import type { Money, Withdrawal } from '@/types/financial';
import { Card } from '@/components/Card';
import { describeMoney, formatMoney } from '@/lib/domain/money';
import { countNoun } from '@/lib/domain/value-words';

// ═════════════════════════════════════════════════════════════════════════════
// POINTS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * The points balance.
 *
 * Rendered on the secondary brand colour rather than the primary, deliberately:
 * the wallet balance card uses the same treatment, and having points look like
 * *a* balance while never looking like *the* balance is the visual half of the
 * points-are-not-money rule.
 */
export function PointsBalanceCard({
  points,
  onConvert,
  canConvert,
  convertBlockedReason,
  onViewHistory,
}: {
  points: CreatorPoints;
  onConvert?: () => void;
  canConvert?: boolean;
  convertBlockedReason?: string;
  onViewHistory?: () => void;
}) {
  const { tokens } = useTheme();

  return (
    <View
      accessible
      accessibilityLabel={[
        `${points.available.toLocaleString()} ${countNoun(points.available, 'point')} available.`,
        points.pending > 0 ? `${points.pending.toLocaleString()} still being confirmed.` : null,
        `${points.lifetimeEarned.toLocaleString()} earned in total.`,
        points.nextThreshold && points.nextThresholdLabel
          ? `${Math.max(0, points.nextThreshold - points.available).toLocaleString()} until ${points.nextThresholdLabel}.`
          : null,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ backgroundColor: tokens.color.secondary[500] }}
      className="rounded-2xl p-5"
    >
      <View className="flex-row items-center justify-between mb-2">
        {/* Reward points: granted by programmes, not by contributing, which earns XP. */}
        <Text className="text-white/75 text-[11px] font-bold uppercase tracking-widest">
          Reward points
        </Text>
        <SimulatedFigure />
      </View>

      <Text
        className="text-white text-5xl font-bold tracking-tight"
        style={{ fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {points.available.toLocaleString()}
      </Text>

      {points.pending > 0 ? (
        <Text className="text-white/70 text-[11px] font-bold mt-2">
          {points.pending.toLocaleString()} more still being confirmed
        </Text>
      ) : null}

      {points.nextThreshold && points.nextThresholdLabel ? (
        <View className="mt-4">
          <Text className="text-white/70 text-[11px] font-bold mb-1.5">
            {Math.max(0, points.nextThreshold - points.available).toLocaleString()} until{' '}
            {points.nextThresholdLabel}
          </Text>
          <View className="h-1.5 rounded-full overflow-hidden bg-surface-card/20">
            <View
              className="h-full rounded-full bg-surface-card"
              style={{
                width: `${Math.min(100, (points.available / points.nextThreshold) * 100)}%`,
              }}
            />
          </View>
        </View>
      ) : null}

      <View className="flex-row mt-5 pt-4 border-t border-white/20">
        <PointsFigure label="Earned in total" value={points.lifetimeEarned} />
        <PointsFigure label="Converted" value={points.lifetimeConverted} />
        {points.lifetimeSpent > 0 ? (
          <PointsFigure label="Spent" value={points.lifetimeSpent} />
        ) : null}
      </View>

      {points.nextExpiryAt && points.nextExpiryPoints ? (
        <Text className="text-white/70 text-[11px] font-bold mt-3">
          {points.nextExpiryPoints.toLocaleString()} expire {formatRelativeTime(points.nextExpiryAt)}
        </Text>
      ) : null}

      <View className="flex-row mt-5">
        {onConvert ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              canConvert
                ? 'Convert points into wallet credit'
                : (convertBlockedReason ?? 'Conversion is not available')
            }
            accessibilityState={{ disabled: !canConvert }}
            disabled={!canConvert}
            onPress={onConvert}
            className="flex-1 rounded-full py-3 items-center bg-surface-card mr-2"
            style={{ opacity: canConvert ? 1 : 0.5 }}
          >
            <Text
              style={{ color: tokens.color.secondary[500] }}
              className="text-[11px] font-bold"
            >
              Convert to credit
            </Text>
          </Pressable>
        ) : null}

        {onViewHistory ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="See how you earned your points"
            onPress={onViewHistory}
            className="flex-1 rounded-full py-3 items-center border border-white/40"
          >
            <Text className="text-white text-[11px] font-bold">
              History
            </Text>
          </Pressable>
        ) : null}
      </View>

      {!canConvert && convertBlockedReason ? (
        <Text className="text-white/70 text-[11px] font-semibold mt-3 leading-relaxed">
          {convertBlockedReason}
        </Text>
      ) : null}
    </View>
  );
}

function PointsFigure({ label, value }: { label: string; value: number }) {
  return (
    <View className="flex-1">
      <Text className="text-white/65 text-[11px] font-bold uppercase tracking-widest mb-1">
        {label}
      </Text>
      <Text className="text-white text-sm font-bold" style={{ fontVariant: ['tabular-nums'] }}>
        {value.toLocaleString()}
      </Text>
    </View>
  );
}

/** One redeemable reward. Points cost, state, and whether it can be redeemed. */
export function RewardCard({
  reward,
  availablePoints,
  onRedeem,
  isRedeeming,
  canRedeem = true,
  redeemBlockedReason,
}: {
  reward: CreatorReward;
  availablePoints: number;
  onRedeem?: (reward: CreatorReward) => void;
  isRedeeming?: boolean;
  canRedeem?: boolean;
  redeemBlockedReason?: string;
}) {
  const { tokens } = useTheme();

  const isAvailable = reward.state === 'Available';
  const affordable = availablePoints >= reward.pointsCost;
  // The button is enabled only when everything lines up — but the *decision* is
  // still the server's. An enabled button that gets refused renders the
  // server's reason; a disabled one explains itself before the tap.
  const enabled = isAvailable && affordable && canRedeem && !isRedeeming;

  const blockedReason = !isAvailable
    ? (reward.lockedReason ?? `This reward is ${String(reward.state).toLowerCase()}.`)
    : !affordable
      ? `You need ${(reward.pointsCost - availablePoints).toLocaleString()} more points.`
      : (redeemBlockedReason ?? null);

  return (
    <CreatorCard
      accessibilityLabel={[
        reward.title,
        reward.description,
        `Costs ${formatPoints(reward.pointsCost)}.`,
        blockedReason ?? 'You can redeem this.',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ marginBottom: 12, opacity: isAvailable ? 1 : 0.6 }}
    >
      <View className="flex-row items-start">
        <View
          style={{ backgroundColor: tokens.color.surface.elevated }}
          className="w-11 h-11 rounded-2xl items-center justify-center mr-3"
        >
          <Icon name={servedIconName(reward.icon, 'gift-outline')} size="sm" tone="primary" />
        </View>

        <View className="flex-1">
          <Text
            style={{ color: tokens.color.text.primary }}
            className="text-sm font-bold tracking-tight"
            numberOfLines={2}
          >
            {reward.title}
          </Text>
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-medium mt-1 leading-relaxed"
          >
            {reward.description}
          </Text>
        </View>
      </View>

      <View className="flex-row items-center justify-between mt-3.5">
        <Text
          style={{ color: tokens.color.text.primary, fontVariant: ['tabular-nums'] }}
          className="text-[13px] font-bold"
        >
          {formatPoints(reward.pointsCost)}
        </Text>

        {/* Outline: a card per reward, so a primary put an amber fill on every reward
            the points could buy, as milestones' Claim did (OD-2, VI-060). */}
        {onRedeem ? (
          <Button
            label={reward.state === 'Redeemed' ? 'Redeemed' : 'Redeem'}
            variant="outline"
            accessibilityLabel={
              enabled
                ? `Redeem ${reward.title}`
                : `Cannot redeem ${reward.title}. ${blockedReason ?? 'It is not available.'}`
            }
            disabled={!enabled}
            isLoading={isRedeeming}
            loadingLabel="Redeeming…"
            onPress={() => onRedeem(reward)}
            size="sm"
            fullWidth={false}
          />
        ) : null}
      </View>

      {blockedReason && isAvailable ? (
        <Text
          style={{ color: tokens.color.text.placeholder }}
          className="text-[11px] font-semibold mt-2 leading-relaxed"
        >
          {blockedReason}
        </Text>
      ) : null}
    </CreatorCard>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// REVENUE
// ═════════════════════════════════════════════════════════════════════════════

/**
 * The revenue headline.
 *
 * `available` comes from the **real** B15 wallet and `pending` from the
 * simulated attribution, which is why they carry separate marks. §17: the two
 * are never summed, never adjacent without labels, and never the same tone.
 */
export function RevenueHeadline({
  available,
  pending,
  isAvailableReal,
  onOpenWallet,
}: {
  available: Money;
  pending: Money | null;
  isAvailableReal: boolean;
  onOpenWallet?: () => void;
}) {
  // A neutral card with a teal figure (VI-048). It was a full-width amber panel,
  // 18.8 % of the screen and the largest amber area in the app, with white words
  // at 2.32:1 and a white pill on it. Teal is money's colour (OD-3), and the
  // simulated attribution below stays ink, so the two are never the same tone (§17).
  return (
    <Card
      padding="lg"
      accessible
      accessibilityLabel={[
        `Available to withdraw: ${describeMoney(available)}.`,
        pending ? `Pending, not yet available: ${describeMoney(pending)}.` : null,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <View className="flex-row items-center justify-between mb-2">
        <Text className="text-content-secondary text-[11px] font-bold uppercase tracking-widest">
          Available to withdraw
        </Text>
        {isAvailableReal ? <StatusPill tone="neutral" icon="shield-checkmark" label="Your wallet" size="sm" /> : null}
      </View>

      <Text
        className="text-money text-4xl font-bold tracking-tight"
        style={{ fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {formatMoney(available)}
      </Text>

      {pending ? (
        <Card variant="inset" padding="none" className="flex-row items-center mt-3 px-3 py-2.5">
          <Icon name="hourglass-outline" size="xs" tone="secondary" />
          <View className="ml-2 flex-1">
            <Text className="text-content-secondary text-[11px] font-bold uppercase tracking-widest">
              Pending — not yet yours to withdraw
            </Text>
            <Text
              className="text-content-primary text-sm font-bold mt-0.5"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {formatMoney(pending)}
            </Text>
          </View>
        </Card>
      ) : null}

      {onOpenWallet ? (
        <Button
          label="Open wallet"
          variant="outline"
          icon="wallet-outline"
          accessibilityLabel="Open your wallet"
          onPress={onOpenWallet}
          className="mt-4"
        />
      ) : null}
    </Card>
  );
}

/**
 * Where the money came from.
 *
 * `sharePercentage` is served rather than computed from the amounts, for the
 * same reason every other percentage in this phase is: the server may exclude
 * reversed and refunded earnings from the denominator, and a client that
 * divided would produce a set of bars that do not add to what the server says.
 */
export function RevenueBreakdown({
  summary,
  onSelectSource,
}: {
  summary: CreatorRevenueSummary;
  onSelectSource?: (source: string) => void;
}) {
  const { tokens } = useTheme();

  if (summary.breakdown.length === 0) {
    return (
      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-xs font-semibold py-4 text-center"
      >
        No revenue recorded in this period.
      </Text>
    );
  }

  return (
    <View>
      {summary.breakdown.map((row) => {
        const Container = onSelectSource ? Pressable : View;

        return (
          <Container
            key={String(row.source)}
            accessible
            accessibilityRole={onSelectSource ? 'button' : 'text'}
            accessibilityLabel={`${row.label}: ${row.amount.currency} ${row.amount.amount.toFixed(2)}, ${row.sharePercentage.toFixed(0)} percent of the total, across ${row.transactionCount} ${row.transactionCount === 1 ? 'payment' : 'payments'}.`}
            onPress={onSelectSource ? () => onSelectSource(String(row.source)) : undefined}
            style={{ borderBottomColor: tokens.color.border.default }}
            className="border-b py-3.5"
          >
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-1 mr-3">
                <Text
                  style={{ color: tokens.color.text.primary }}
                  className="text-[13px] font-bold"
                  numberOfLines={1}
                >
                  {row.label}
                </Text>
                <Text
                  style={{ color: tokens.color.text.placeholder }}
                  className="text-[11px] font-bold mt-0.5"
                >
                  {row.transactionCount} {row.transactionCount === 1 ? 'payment' : 'payments'} ·{' '}
                  {row.sharePercentage.toFixed(0)}%
                </Text>
              </View>
              <AmountDisplay value={row.amount} size="small" />
            </View>

            <View
              style={{ backgroundColor: tokens.color.neutral[200] }}
              className="h-1.5 rounded-full overflow-hidden"
            >
              <View
                style={{
                  // Data, not progress, and simulated: neutral, never the real figure's teal (§17).
                  backgroundColor: tokens.color.text.secondary,
                  width: `${Math.max(2, Math.min(100, row.sharePercentage))}%`,
                }}
                className="h-full rounded-full"
              />
            </View>
          </Container>
        );
      })}
    </View>
  );
}

export function EarningRow({
  earning,
  onPress,
}: {
  earning: CreatorEarning;
  onPress?: (earning: CreatorEarning) => void;
}) {
  const { tokens } = useTheme();
  const presentation = presentEarningState(earning.state);
  const Container = onPress ? Pressable : View;

  const isNegative = earning.state === 'Reversed' || earning.state === 'Refunded';

  return (
    <Container
      accessible
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={[
        earning.description,
        `${earning.netAmount.currency} ${earning.netAmount.amount.toFixed(2)}.`,
        presentation.description,
        earning.stateReason,
        earning.availableAt && earning.state === 'Pending'
          ? `Available ${formatRelativeTime(earning.availableAt)}.`
          : null,
        formatRelativeTime(earning.occurredAt),
      ]
        .filter(Boolean)
        .join(' ')}
      onPress={onPress ? () => onPress(earning) : undefined}
      style={{ borderBottomColor: tokens.color.border.default }}
      className="flex-row items-center border-b py-3.5"
    >
      {/* A neutral disc: the state's tone is in its icon and its word (Wave 2i). */}
      <View className="w-10 h-10 rounded-full items-center justify-center mr-3 bg-surface-muted">
        <Icon name={presentation.icon as IconName} size="xs" tone={STATUS_ICON_TONE[presentation.tone]} />
      </View>

      <View className="flex-1 mr-3">
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-[13px] font-bold leading-snug"
          numberOfLines={2}
        >
          {earning.description}
        </Text>
        <View className="flex-row items-center mt-1">
          <Text className={`text-[11px] font-bold uppercase tracking-wider ${STATUS_TEXT[presentation.tone]}`}>
            {presentation.label}
          </Text>
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold ml-2"
          >
            {formatRelativeTime(earning.occurredAt)}
          </Text>
        </View>

        {earning.state === 'Pending' && earning.availableAt ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-semibold mt-0.5"
          >
            Clears {formatRelativeTime(earning.availableAt)}
          </Text>
        ) : null}

        {/* A sum that is smaller than it was says why. */}
        {earning.stateReason ? (
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-[11px] font-semibold mt-0.5 leading-relaxed"
          >
            {earning.stateReason}
          </Text>
        ) : null}
      </View>

      <View className="items-end">
        <AmountDisplay
          value={earning.netAmount}
          size="small"
          tone={isNegative ? 'debit' : earning.state === 'Pending' ? 'muted' : 'credit'}
        />
        {earning.fee && earning.fee.minorUnits > 0 ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold mt-0.5"
          >
            after {formatMoney(earning.fee)} fee
          </Text>
        ) : null}
      </View>
    </Container>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// PAYOUTS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * One payout, which on this platform is a B15 `Withdrawal`.
 *
 * **Not a `CreatorPayout`.** The creator types declare one, invented for the
 * simulated arm, and nothing has ever rendered it. Mapping a real withdrawal
 * onto it would give one thing two vocabularies and two sets of states that
 * have to be kept in step — for no gain, since the withdrawal is already the
 * record of a creator being paid.
 *
 * **`net` is the figure, not `gross`.** `gross` is what leaves the balance and
 * `net` is what actually arrives; a payout history that showed the gross would
 * tell somebody they received more than their bank did. The fee is named
 * underneath rather than silently absorbed into either.
 *
 * **The badge comes from `financial-status`, not `presentEarningState`.** A
 * payout is a withdrawal, and its states are the withdrawal's. The two modules
 * used to speak different tone vocabularies, and the creator side's colour map
 * drew grey for every word it did not recognise, so a paid payout and a failed
 * one rendered identically. Both speak `StatusTone` since Wave 2i.
 */
export function PayoutRow({ payout }: { payout: Withdrawal }) {
  const { tokens } = useTheme();
  const presentation = presentWithdrawalStatus(payout.status);

  // The date that answers "when did this happen to me": when it landed, if it
  // landed; when it was asked for, if it has not.
  const at = payout.completedAt ?? payout.processingStartedAt ?? payout.requestedAt;

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={[
        `${payout.net.currency} ${payout.net.amount.toFixed(2)} to ${payout.destinationLabel}.`,
        presentation.description,
        formatRelativeTime(at),
      ].join(' ')}
      style={{ borderBottomColor: tokens.color.border.default }}
      className="flex-row items-center border-b py-3.5"
    >
      <View className="flex-1 mr-3">
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-[13px] font-bold leading-snug"
          numberOfLines={1}
        >
          {payout.destinationLabel}
        </Text>

        <View className="flex-row items-center mt-1.5">
          <StatusBadge status={presentation} size="sm" />
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold ml-2"
          >
            {formatRelativeTime(at)}
          </Text>
        </View>

        {payout.failureMessage ? (
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-[11px] font-semibold mt-1 leading-relaxed"
          >
            {payout.failureMessage}
          </Text>
        ) : null}
      </View>

      <View className="items-end">
        <AmountDisplay
          value={payout.net}
          size="small"
          tone={presentation.isSettled ? 'debit' : 'muted'}
        />
        {payout.fee.minorUnits > 0 ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold mt-0.5"
          >
            after {formatMoney(payout.fee)} fee
          </Text>
        ) : null}
      </View>
    </View>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// REFERRALS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * The four referral figures, kept apart.
 *
 * §18. Invited, signed up, qualified, rewarded — four numbers, because they are
 * four different things and a member who confuses them will believe they are
 * owed money they are not.
 */
export function ReferralStats({ programme }: { programme: CreatorReferralProgramme }) {
  const { tokens } = useTheme();

  const figures = [
    { key: 'invited', label: 'Invited', value: programme.invited, hint: 'People you sent a link to' },
    { key: 'signedUp', label: 'Joined', value: programme.signedUp, hint: 'Of those, who signed up' },
    { key: 'qualified', label: 'Qualified', value: programme.qualified, hint: 'Who met the terms' },
    { key: 'rewarded', label: 'Rewarded', value: programme.confirmedRewards, hint: 'Rewards confirmed' },
  ];

  return (
    <View className="flex-row flex-wrap -mx-1">
      {figures.map((figure) => (
        <View key={figure.key} className="w-1/2 px-1 mb-2">
          <Card
            padding="sm"
            accessible
            accessibilityLabel={`${figure.label}: ${figure.value}. ${figure.hint}.`}
          >
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-bold uppercase tracking-widest"
            >
              {figure.label}
            </Text>
            <Text
              style={{ color: tokens.color.text.primary, fontVariant: ['tabular-nums'] }}
              className="text-2xl font-bold tracking-tight mt-1"
            >
              {figure.value.toLocaleString()}
            </Text>
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-semibold mt-0.5 leading-tight"
            >
              {figure.hint}
            </Text>
          </Card>
        </View>
      ))}
    </View>
  );
}

export function ReferralRow({ referral }: { referral: CreatorReferral }) {
  const { tokens } = useTheme();

  const tone =
    referral.state === 'Rewarded' || referral.state === 'Qualified'
      ? 'positive'
      : referral.state === 'Rejected' || referral.state === 'Expired'
        ? 'neutral'
        : 'pending';

  return (
    <View
      accessible
      accessibilityLabel={[
        referral.inviteeLabel,
        String(referral.state),
        referral.stateReason,
        referral.rewardPoints ? `${formatPoints(referral.rewardPoints)} earned.` : null,
        `Invited ${formatRelativeTime(referral.invitedAt)}.`,
      ]
        .filter(Boolean)
        .join('. ')}
      style={{ borderBottomColor: tokens.color.border.default }}
      className="flex-row items-start border-b py-3.5"
    >
      {/* A neutral disc: the state's tone is in its initial and its word (Wave 2i). */}
      <View className="w-9 h-9 rounded-full items-center justify-center mr-3 bg-surface-muted">
        <Text className={`text-[12px] font-bold ${STATUS_TEXT[tone]}`}>
          {referral.inviteeLabel.charAt(0).toUpperCase()}
        </Text>
      </View>

      <View className="flex-1 mr-3">
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-[13px] font-bold"
          numberOfLines={1}
        >
          {referral.inviteeLabel}
        </Text>
        <Text className={`text-[11px] font-bold uppercase tracking-wider mt-0.5 ${STATUS_TEXT[tone]}`}>
          {String(referral.state)}
        </Text>
        {referral.stateReason ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-semibold mt-0.5 leading-relaxed"
          >
            {referral.stateReason}
          </Text>
        ) : null}
      </View>

      <View className="items-end">
        {referral.rewardPoints ? (
          <Text
            // Points earned, with their sign: green, as a signed change is (VI-076). Totals are teal.
            style={{ color: tokens.color.success.default, fontVariant: ['tabular-nums'] }}
            className="text-[13px] font-bold"
          >
            +{referral.rewardPoints.toLocaleString()}
          </Text>
        ) : null}
        <Text
          style={{ color: tokens.color.text.placeholder }}
          className="text-[11px] font-bold mt-0.5"
        >
          {formatRelativeTime(referral.invitedAt)}
        </Text>
      </View>
    </View>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// RECOMMENDATIONS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * The "what to do next" rail.
 *
 * Renders the list in the order it arrived — §28 forbids reordering on the
 * device, and `confidence` decides emphasis only. `reason` is always shown:
 * a suggestion that cannot say why it is being made is a suggestion nobody
 * should act on.
 */
export function RecommendationCard({
  recommendation,
  onPress,
  onDismiss,
  layout = 'rail',
}: {
  recommendation: CreatorRecommendation;
  onPress: (recommendation: CreatorRecommendation) => void;
  onDismiss?: (recommendation: CreatorRecommendation) => void;
  layout?: 'rail' | 'list';
}) {
  const { tokens } = useTheme();

  return (
    <Card className={layout === 'rail' ? 'mr-3' : 'mb-2.5'} style={layout === 'rail' ? { width: 260 } : undefined}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${recommendation.title}. ${recommendation.body} Why: ${recommendation.reason}. ${recommendation.actionLabel}.`}
        onPress={() => onPress(recommendation)}
      >
        <View className="flex-row items-start">
          <Icon
            name={servedIconName(recommendation.icon, 'bulb-outline')}
            size="sm"
            tone="primary"
            style={{ marginRight: 10 }}
          />
          <View className="flex-1">
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-[13px] font-bold tracking-tight leading-snug"
              numberOfLines={2}
            >
              {recommendation.title}
            </Text>
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-medium mt-1 leading-relaxed"
              numberOfLines={layout === 'rail' ? 3 : undefined}
            >
              {recommendation.body}
            </Text>
          </View>
        </View>

        <Card variant="inset" padding="none" className="px-2.5 py-1.5 mt-3">
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-[11px] font-semibold leading-relaxed"
            numberOfLines={2}
          >
            {recommendation.reason}
          </Text>
        </Card>

        {/* What the card opens, neutral with ListRow's chevron: amber on every card in a
            rail repeated one action (VI-060). */}
        <View className="flex-row items-center mt-3">
          <Text className="text-[11px] font-bold uppercase tracking-wider text-content-secondary">
            {recommendation.actionLabel}
          </Text>
          <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
        </View>
      </Pressable>

      {onDismiss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Dismiss: ${recommendation.title}`}
          onPress={() => onDismiss(recommendation)}
          hitSlop={10}
          className="absolute top-3 right-3"
        >
          <Icon name="close" size="xs" tone="muted" />
        </Pressable>
      ) : null}
    </Card>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// DISCOVERY
// ═════════════════════════════════════════════════════════════════════════════

export function CreatorDirectoryCard({
  creator,
  onPress,
}: {
  creator: PublicCreator;
  onPress: (creator: PublicCreator) => void;
}) {
  const { tokens } = useTheme();

  return (
    <CreatorCard
      onPress={() => onPress(creator)}
      accessibilityLabel={[
        creator.displayName,
        creator.isVerifiedCreator ? 'Verified creator.' : null,
        creator.bio,
        `${formatCount(creator.followers)} ${countNoun(creator.followers, 'follower')}, ${creator.contentPublished} published.`,
        creator.expertise.length > 0 ? `Writes about ${creator.expertise.join(', ')}.` : null,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ marginBottom: 12 }}
    >
      <View className="flex-row items-start">
        {/* The shared Avatar: their photo, or neutral initials. Every creator was a
            solid amber disc (VI-059). */}
        <View className="mr-3">
          <Avatar uri={creator.avatarUrl} name={creator.displayName} size={44} />
        </View>

        <View className="flex-1">
          <View className="flex-row items-center">
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-sm font-bold tracking-tight mr-1.5"
              numberOfLines={1}
            >
              {creator.displayName}
            </Text>
            {creator.isVerifiedCreator ? (
              <Icon name="checkmark-circle" size="xs" tone="success" />
            ) : null}
          </View>

          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold mt-0.5"
          >
            {formatCount(creator.followers)} {countNoun(creator.followers, 'follower')} · {creator.contentPublished} published
            {creator.countryCode ? ` · ${creator.countryCode}` : ''}
          </Text>
        </View>
      </View>

      {creator.bio ? (
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-[11px] font-medium mt-2.5 leading-relaxed"
          numberOfLines={2}
        >
          {creator.bio}
        </Text>
      ) : null}

      {creator.expertise.length > 0 ? (
        <View className="flex-row flex-wrap mt-2.5">
          {creator.expertise.slice(0, 3).map((item) => (
            <View
              key={item}
              style={{ backgroundColor: tokens.color.surface.elevated }}
              className="rounded-full px-2.5 py-1 mr-1.5 mb-1.5"
            >
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-[11px] font-bold"
              >
                {item}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </CreatorCard>
  );
}

export function LeaderboardRow({
  entry,
  scoreLabel,
  isViewer,
}: {
  entry: CreatorLeaderboardEntry;
  scoreLabel: string;
  isViewer: boolean;
}) {
  const { tokens } = useTheme();

  const onPodium = entry.rank >= 1 && entry.rank <= 3;

  return (
    <View
      accessible
      accessibilityLabel={[
        `Rank ${entry.rank}.`,
        entry.displayName,
        isViewer ? 'This is you.' : null,
        entry.isVerifiedCreator ? 'Verified creator.' : null,
        `${scoreLabel}: ${entry.score.toLocaleString()}.`,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        borderBottomColor: tokens.color.border.default,
        backgroundColor: isViewer ? tokens.color.neutral[100] : 'transparent',
      }}
      className="flex-row items-center border-b py-3 px-3 rounded-xl"
    >
      {/* A medal for the top three, and the rank for everyone: one colour of
          medal cannot say which of the three it is. */}
      <View className="w-8 flex-row items-center justify-center mr-2">
        {onPodium ? <Icon name="medal" size="xs" tone="secondary" /> : null}
        <Text
          style={{ color: tokens.color.text.secondary, fontVariant: ['tabular-nums'] }}
          className="text-[13px] font-bold"
        >
          {entry.rank}
        </Text>
      </View>

      <View
        style={{ backgroundColor: tokens.color.surface.elevated }}
        className="w-8 h-8 rounded-full items-center justify-center mr-3"
      >
        <Text style={{ color: tokens.color.text.secondary }} className="text-[12px] font-bold">
          {entry.displayName.charAt(0).toUpperCase()}
        </Text>
      </View>

      <View className="flex-1 mr-2">
        <View className="flex-row items-center">
          <Text
            style={{ color: tokens.color.text.primary }}
            className="text-[13px] font-bold mr-1.5"
            numberOfLines={1}
          >
            {entry.displayName}
          </Text>
          {entry.isVerifiedCreator ? (
            <Icon name="checkmark-circle" size="xs" tone="success" />
          ) : null}
          {/* Who you are on the board, not an action: a neutral pill (OD-2). */}
          {isViewer ? <StatusPill tone="neutral" label="You" size="sm" className="ml-1.5" /> : null}
        </View>
      </View>

      <Text
        style={{ color: tokens.color.text.primary, fontVariant: ['tabular-nums'] }}
        className="text-[13px] font-bold"
      >
        {formatCount(entry.score)}
      </Text>
    </View>
  );
}

/** The header above a leaderboard: what the score means and when it was made. */
export function LeaderboardHeader({ leaderboard }: { leaderboard: CreatorLeaderboard }) {
  const { tokens } = useTheme();

  return (
    <View className="mb-3">
      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-base font-bold tracking-tight"
        accessibilityRole="header"
      >
        {leaderboard.title}
      </Text>
      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-semibold mt-0.5"
      >
        {leaderboard.periodLabel} · ranked by {leaderboard.scoreLabel.toLowerCase()} · updated{' '}
        {formatRelativeTime(leaderboard.updatedAt)}
      </Text>
    </View>
  );
}
