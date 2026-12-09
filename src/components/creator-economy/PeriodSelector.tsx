// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Analytics period selector (Frontend Phase 7)
//
// §15's six periods: today, 7 days, 30 days, 90 days, this year, custom.
//
// The custom range is the interesting one. It is a *sheet*, not an inline pair
// of fields, because a half-filled custom range must not fire a query — and the
// way to guarantee that is for the range to be committed as a unit rather than
// updated field by field. `isRangeQueryable` in `lib/creator-economy.ts` is the
// same check the hook makes, so the button and the query cannot disagree.
//
// The row scrolls horizontally rather than wrapping. Six chips do not fit on a
// small phone at the largest text size, and a wrapped row changes the height of
// everything below it when the text scales — which is worse than a scroll.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/design-system';
import { PERIOD_LABELS, isRangeQueryable } from '@/lib/domain/creator-economy';
import { ANALYTICS_PERIODS, type AnalyticsPeriod, type AnalyticsRange } from '@/types/creator-economy';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Sheet } from '@/components/overlays/AppModal';

export function PeriodSelector({
  range,
  onChange,
}: {
  range: AnalyticsRange;
  onChange: (next: AnalyticsRange) => void;
}) {
  const [isCustomOpen, setCustomOpen] = useState(false);

  const select = useCallback(
    (period: AnalyticsPeriod) => {
      if (period === 'custom') {
        setCustomOpen(true);
        return;
      }
      onChange({ period, from: null, to: null });
    },
    [onChange]
  );

  const customLabel = useMemo(() => {
    if (range.period !== 'custom' || !range.from || !range.to) return PERIOD_LABELS.custom;
    return `${range.from} → ${range.to}`;
  }, [range]);

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingRight: 16 }}
        accessibilityRole="tablist"
      >
        {ANALYTICS_PERIODS.map((period) => {
          const isActive = range.period === period;
          const label = period === 'custom' ? customLabel : PERIOD_LABELS[period];

          return (
            <Chip
              key={period}
              label={label}
              selected={isActive}
              accessibilityRole="tab"
              accessibilityLabel={
                period === 'custom' && isActive
                  ? `Custom period, ${customLabel}. Change it.`
                  : `Show ${PERIOD_LABELS[period].toLowerCase()}`
              }
              onPress={() => select(period)}
              size="sm"
              className="mr-2"
            />
          );
        })}
      </ScrollView>

      <CustomRangeSheet
        visible={isCustomOpen}
        initial={range}
        onClose={() => setCustomOpen(false)}
        onApply={(next) => {
          setCustomOpen(false);
          onChange(next);
        }}
      />
    </>
  );
}

/**
 * The custom range sheet.
 *
 * Dates are typed rather than picked from a calendar, deliberately: this app
 * has no date-picker dependency, and adding one for a development-adapter
 * analytics range would be a dependency added for a simulated feature. The
 * field validates the shape and the *server* validates the range — an inverted
 * range comes back as `creator.analytics.range_inverted`, which the screen
 * renders like any other refusal.
 */
function CustomRangeSheet({
  visible,
  initial,
  onClose,
  onApply,
}: {
  visible: boolean;
  initial: AnalyticsRange;
  onClose: () => void;
  onApply: (range: AnalyticsRange) => void;
}) {
  const [from, setFrom] = useState(initial.from ?? '');
  const [to, setTo] = useState(initial.to ?? '');

  const candidate: AnalyticsRange = { period: 'custom', from: from || null, to: to || null };
  const canApply = isRangeQueryable(candidate);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Custom period"
      subtitle="Enter dates as YYYY-MM-DD. Diaspora checks the range and tells you if it cannot report on it."
      footer={
        <Button
          label="Apply"
          accessibilityLabel={
            canApply ? `Show ${from} to ${to}` : 'Enter both dates to apply a custom period'
          }
          disabled={!canApply}
          onPress={() => onApply(candidate)}
          size="lg"
        />
      }
    >
      <DateField label="From" value={from} onChange={setFrom} />
      <View className="h-3" />
      <DateField label="To" value={to} onChange={setTo} />
    </Sheet>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const { tokens } = useTheme();

  return (
    <View>
      <Text
        style={{ color: tokens.color.text.secondary }}
        className="text-[11px] font-bold uppercase tracking-wider mb-1.5"
      >
        {label}
      </Text>
      <TextInput
        accessibilityLabel={`${label} date, year dash month dash day`}
        value={value}
        onChangeText={onChange}
        placeholder="2026-01-31"
        placeholderTextColor={tokens.color.text.disabled}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        style={{
          backgroundColor: tokens.color.surface.background,
          borderColor: tokens.color.border.default,
          color: tokens.color.text.primary,
        }}
        className="rounded-2xl border px-4 py-3.5 text-sm font-semibold"
      />
    </View>
  );
}
