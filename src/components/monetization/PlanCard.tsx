// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Subscription plan surfaces (Frontend Phase 6)
//
// §10: one subscription architecture serving business, organisation, creator,
// recruiter, landlord and seller. The audience is a parameter; there is no
// per-audience plan card.
//
// Two rules carried from Phase 5 and worth restating:
//
//   **Entitlements are rendered, never plan names.** B15 designed
//   `entitlements[]` so an operator can add a plan without a client release, and
//   a card that hard-coded "Plus gets you analytics" would throw that away.
//
//   **A trial is offered only where it will be honoured.** `trialDays > 0` is
//   not enough — the backend refuses `financial.subscription.trial_used` to
//   somebody who has held the plan before — so `PlanView.canStartTrial` decides,
//   and it accounts for both.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '@/design-system';
import { Chip } from '@/components/Chip';
import { ChoiceCard } from '@/components/ChoiceCard';
import { Icon, type IconName } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { StatusPill } from '@/components/StatusPill';
import { usePricing } from '@/providers/pricing-provider';
import { describeEntitlement, describeEntitlementValue } from '@/lib/domain/entitlements';
import { pricePerMonth } from '@/lib/domain/pricing';
import { PriceTag } from './PriceTag';
import type { SubscriptionPlan } from '@/types/financial';
import type { PlanView } from '@/types/monetization';

export interface PlanCardProps {
  view: PlanView;
  isSelected: boolean;
  onSelect: () => void;
  /** Collapses the entitlement list to the first few. Used in a horizontal rail. */
  compact?: boolean;
}

export function PlanCard({ view, isSelected, onSelect, compact = false }: PlanCardProps) {
  const { tokens } = useTheme();
  const pricing = usePricing();

  const { plan, isCurrent, canStartTrial, relativeToCurrent } = view;
  const cycle = pricing.cycle(plan.interval);
  const trial = canStartTrial ? pricing.trial(plan) : null;

  // The currency a plan is charged in is said once, above the plans
  // (`PlansCurrencyNote`), rather than under every price on the screen (VI-053).
  const price = pricing.resolve({
    price: plan.price,
    isFree: plan.isFree,
    suffix: plan.isFree ? null : `/ ${cycle.unit}`,
  });
  const gains = isCurrent || relativeToCurrent === 'downgrade' ? [] : view.gainedEntitlements;

  // Shown only where it says something the headline price does not: a yearly
  // plan's monthly equivalent. On a monthly plan the two are the same number.
  const monthly = plan.interval === 'Yearly' ? pricePerMonth(plan) : null;

  const entitlements = compact ? plan.entitlements.slice(0, 4) : plan.entitlements;

  /**
   * What a screen reader says for the whole card.
   *
   * The entitlement list below is hidden from the accessibility tree — read as
   * separate nodes it arrives as a stream of unattached fragments after the
   * price — so the card carries one label instead. That label has to *name* the
   * entitlements rather than count them: "includes 2 features" tells somebody
   * choosing between plans nothing at all, and choosing a plan is exactly what
   * this component is for.
   */
  const spoken = [
    plan.name,
    isCurrent ? 'your current plan' : null,
    plan.description,
    price.spoken,
    trial ? `${trial.headline}. ${trial.afterwards}` : null,
    relativeToCurrent === 'downgrade' && view.lostEntitlements.length > 0
      ? `Moving to this would lose ${view.lostEntitlements.length} features you have now`
      : null,
    gains.length > 0
      ? `Adds ${gains.map((entry) => describeEntitlement(entry.key).label).join(', ')} to your plan`
      : null,
    plan.entitlements.length > 0
      ? `Includes ${plan.entitlements
          .map((entitlement) => {
            const described = describeEntitlement(entitlement.key).label;
            return entitlement.value
              ? `${described} · ${describeEntitlementValue(entitlement.value)}`
              : described;
          })
          .join(', ')}`
      : null,
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <ChoiceCard
      title={plan.name}
      description={plan.description}
      selected={isSelected}
      onPress={onSelect}
      accessibilityLabel={spoken}
    >
      {/* Where this plan stands against the member's own: a fact, not a verdict, so
          neutral. One pill at most: what a plan adds is counted here, where every
          line it adds was tagged "New" in amber (VI-053). */}
      {isCurrent || relativeToCurrent === 'downgrade' ? (
        <StatusPill label={isCurrent ? 'Current' : 'Lower tier'} className="mt-2" />
      ) : gains.length > 0 ? (
        <StatusPill label={`Adds ${gains.length} ${gains.length === 1 ? 'feature' : 'features'}`} className="mt-2" />
      ) : null}

      <View className="mt-3">
        <PriceTag price={price} size="large" hideNote />

        {monthly ? (
          <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-bold mt-1">
            about {pricing.format(monthly)} a month, billed {cycle.phrase}
          </Text>
        ) : null}

        {trial ? (
          <Notice tone="info" title={trial.headline} compact className="mt-2.5">
            {trial.afterwards}
          </Notice>
        ) : null}

        {/* What is left is the price's own caveat: why it cannot be bought, or that
            checkout settles it. A fact about the price, so not in warning amber. */}
        {price.note ? (
          <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] font-semibold mt-2 leading-relaxed">
            {price.note}
          </Text>
        ) : null}
      </View>

      <View
        style={{ borderTopColor: tokens.color.border.default }}
        className="border-t mt-4 pt-3"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* A neutral list: what a plan includes is a fact, not an outcome (VI-053). */}
        {entitlements.map((entitlement) => (
          <View key={entitlement.key} className="flex-row items-center py-1">
            <Icon name="checkmark" size="xs" tone="secondary" style={{ marginRight: 8 }} />
            <Text
              style={{ color: tokens.color.text.secondary }}
              className="flex-1 text-xs font-semibold"
              numberOfLines={2}
            >
              {describeEntitlement(entitlement.key).label}
              {entitlement.value ? ` · ${describeEntitlementValue(entitlement.value)}` : ''}
            </Text>
          </View>
        ))}

        {compact && plan.entitlements.length > entitlements.length ? (
          <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-bold mt-1.5">
            and {plan.entitlements.length - entitlements.length} more
          </Text>
        ) : null}
      </View>

      {/* A downgrade's cost is what it takes away, and it is said before the
          member commits rather than in a confirmation dialog afterwards. */}
      {relativeToCurrent === 'downgrade' && view.lostEntitlements.length > 0 ? (
        <Notice tone="warning" title="You would lose" compact className="mt-3">
          {view.lostEntitlements.map((entry) => describeEntitlement(entry.key).label).join(', ')}
        </Notice>
      ) : null}
    </ChoiceCard>
  );
}

/**
 * Which currency the plans are charged in, said once above them rather than
 * under every price (VI-053). A neutral line: it is a fact about the prices, not
 * a warning about the member. Nothing when every plan is in the member's own.
 */
export function PlansCurrencyNote({ plans }: { plans: readonly SubscriptionPlan[] }) {
  const { tokens } = useTheme();
  const pricing = usePricing();
  const note = pricing.foreignListNote(plans.map((plan) => plan.price), 'Plans');
  if (!note) return null;

  return (
    <View accessible accessibilityRole="text" accessibilityLabel={note} className="flex-row items-start mb-3">
      <Icon name="information-circle-outline" size="xs" tone="secondary" style={{ marginTop: 1 }} />
      <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-medium ml-1.5 flex-1 leading-relaxed">
        {note}
      </Text>
    </View>
  );
}

/**
 * The audience picker.
 *
 * Only shows audiences that actually have plans — an operator who has not
 * configured a landlord plan should not have a landlord tab that opens onto an
 * empty screen.
 */
export function AudiencePicker({
  audiences,
  selected,
  onSelect,
}: {
  audiences: { key: string; title: string; icon: string; subtitle: string }[];
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" className="flex-row flex-wrap" style={{ gap: 8 }}>
      {audiences.map((audience) => (
        <Chip
          key={audience.key}
          label={audience.title}
          icon={audience.icon as IconName}
          selected={selected === audience.key}
          onPress={() => onSelect(audience.key)}
          size="sm"
          accessibilityRole="radio"
          accessibilityLabel={`${audience.title}. ${audience.subtitle}`}
        />
      ))}
    </View>
  );
}
