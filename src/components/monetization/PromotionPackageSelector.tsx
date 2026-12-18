// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Promotion package selection (Frontend Phase 6)
//
// §8: one promotion architecture, not eight. This component is the "select
// package" and "select duration" steps for every promotable entity — provider,
// job, housing, marketplace, guide, update, event and organisation — with the
// entity injected as a `PromotionTarget` rather than baked in.
//
// The two-step shape comes from what somebody is actually deciding: first what
// kind of visibility, then for how long. B15 serves a flat product list, so the
// grouping happens in `lib/monetization-catalog.ts` and a package with one
// option renders as a single card with no duration step at all — which is the
// common case for guides and events today.
//
// An unavailable option keeps its explanation rather than disappearing. B15
// sends `unavailableReason` precisely so a member sees a greyed-out option with
// a reason, and hiding it would leave somebody wondering why the thing a friend
// bought is not on their screen.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '@/design-system';
import { ChoiceCard } from '@/components/ChoiceCard';
import { Icon, type IconName } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { usePricing } from '@/providers/pricing-provider';
import { describePlacementKind } from '@/lib/domain/monetization-catalog';
import { PriceTag } from './PriceTag';
import type { PromotionOption, PromotionPackage } from '@/types/monetization';
import { countNoun } from '@/lib/domain/value-words';

// ─────────────────────────────────────────────────────────────────────────────
// Packages
// ─────────────────────────────────────────────────────────────────────────────

export interface PackageSelectorProps {
  packages: PromotionPackage[];
  selectedId: string | null;
  onSelect: (pkg: PromotionPackage) => void;
  isLoading?: boolean;
}

export function PromotionPackageSelector({
  packages,
  selectedId,
  onSelect,
  isLoading = false,
}: PackageSelectorProps) {
  const { tokens } = useTheme();

  if (isLoading) {
    return (
      <View accessible accessibilityLabel="Loading the promotion options." style={{ gap: 10 }}>
        {[0, 1, 2].map((index) => (
          <View
            key={index}
            style={{ backgroundColor: tokens.color.neutral[100], opacity: 1 - index * 0.25 }}
            className="rounded-2xl h-24"
          />
        ))}
      </View>
    );
  }

  return (
    <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
      {packages.map((pkg) => (
        <PackageCard
          key={pkg.id}
          pkg={pkg}
          isSelected={selectedId === pkg.id}
          onSelect={() => onSelect(pkg)}
        />
      ))}
    </View>
  );
}

function PackageCard({
  pkg,
  isSelected,
  onSelect,
}: {
  pkg: PromotionPackage;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { tokens } = useTheme();
  const pricing = usePricing();
  const kind = describePlacementKind(pkg.placementKind);

  const price = pricing.resolve({
    price: pkg.cheapest?.price,
    isAvailable: pkg.hasAvailableOption,
    unavailableReason: pkg.options.find((option) => !option.isAvailable)?.unavailableReason,
    // Only "from" when there is genuinely more than one price to choose between.
    suffix: pkg.options.length > 1 ? null : pkg.cheapest?.durationDays ? `for ${pkg.cheapest.durationDays} ${countNoun(pkg.cheapest.durationDays, 'day')}` : null,
  });

  const spoken = [
    pkg.name,
    pkg.placementDescription,
    pkg.options.length > 1 ? `${pkg.options.length} ${countNoun(pkg.options.length, 'duration')} available, from ${price.spoken}` : price.spoken,
    `Up to ${pkg.bestPriorityWeight} times normal visibility`,
    pkg.hasAvailableOption ? null : 'Not available to you at the moment',
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <ChoiceCard
      title={pkg.name}
      description={pkg.placementDescription}
      icon={kind.icon as IconName}
      selected={isSelected}
      onPress={() => pkg.hasAvailableOption && onSelect()}
      disabled={!pkg.hasAvailableOption}
      accessibilityLabel={spoken}
    >
      <View className="mt-2">
        {pkg.options.length > 1 ? (
          <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-bold uppercase tracking-wider mb-0.5">
            From
          </Text>
        ) : null}
        <PriceTag price={price} size="small" hideNote />
      </View>

      <View className="flex-row items-center mt-3 flex-wrap" style={{ gap: 12 }}>
        <Metric icon="trending-up-outline" label={`${pkg.bestPriorityWeight}× visibility`} />
        {pkg.options.length > 1 ? (
          <Metric icon="calendar-outline" label={`${pkg.options.length} ${countNoun(pkg.options.length, 'duration')}`} />
        ) : pkg.cheapest?.durationDays ? (
          <Metric icon="calendar-outline" label={`${pkg.cheapest.durationDays} ${countNoun(pkg.cheapest.durationDays, 'day')}`} />
        ) : null}
        {pkg.options.some((option) => option.isRenewable) ? (
          <Metric icon="refresh-outline" label="Renewable" />
        ) : null}
      </View>

      {!pkg.hasAvailableOption ? (
        <UnavailableNote
          reason={
            pkg.options.find((option) => option.unavailableReason)?.unavailableReason ??
            'This is not available to you at the moment.'
          }
        />
      ) : null}
    </ChoiceCard>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Durations
// ─────────────────────────────────────────────────────────────────────────────

export interface DurationSelectorProps {
  options: PromotionOption[];
  selectedCode: string | null;
  onSelect: (option: PromotionOption) => void;
}

/**
 * The duration step.
 *
 * Each row shows the total and, where both are known, the per-day figure — the
 * comparison somebody is actually making between a 7-day and a 30-day option.
 * That figure is truncated integer division on minor units and is labelled
 * "about", because it is a comparison aid and nobody is ever charged it.
 */
export function PromotionDurationSelector({
  options,
  selectedCode,
  onSelect,
}: DurationSelectorProps) {
  const pricing = usePricing();

  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {options.map((option) => {
        const price = pricing.resolve({
          price: option.price,
          isAvailable: option.isAvailable,
          unavailableReason: option.unavailableReason,
        });

        const isSelected = selectedCode === option.code;
        const perDay = option.pricePerDay ? pricing.format(option.pricePerDay) : null;

        const spoken = [
          option.durationDays ? `${option.durationDays} ${countNoun(option.durationDays, 'day')}` : option.name,
          price.spoken,
          perDay ? `about ${perDay} a day` : null,
          option.isAvailable ? null : option.unavailableReason,
        ]
          .filter(Boolean)
          .join('. ');

        return (
          <ChoiceCard
            key={option.code}
            title={option.durationDays ? `${option.durationDays} ${countNoun(option.durationDays, 'day')}` : option.name}
            description={perDay ? `about ${perDay} a day` : undefined}
            selected={isSelected}
            onPress={() => option.isAvailable && onSelect(option)}
            disabled={!option.isAvailable}
            accessibilityLabel={spoken}
          >
            <View className="mt-2">
              <PriceTag price={price} size="small" hideNote />
            </View>

            {!option.isAvailable && option.unavailableReason ? (
              <UnavailableNote reason={option.unavailableReason} />
            ) : null}
          </ChoiceCard>
        );
      })}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared pieces
// ─────────────────────────────────────────────────────────────────────────────

function Metric({ icon, label }: { icon: string; label: string }) {
  const { tokens } = useTheme();
  return (
    <View className="flex-row items-center" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Icon name={icon as never} size="xs" tone="muted" />
      <Text style={{ color: tokens.color.text.placeholder }} className="text-[11px] font-bold ml-1">
        {label}
      </Text>
    </View>
  );
}

/**
 * The backend's own sentence about why something cannot be bought.
 *
 * Rendered verbatim. B15 writes these to be actionable — "available to sellers
 * with at least three completed sales" — and paraphrasing would lose the
 * threshold that tells somebody what to do next.
 */
function UnavailableNote({ reason }: { reason: string }) {
  return (
    <Notice tone="error" compact className="mt-3">
      {reason}
    </Notice>
  );
}
