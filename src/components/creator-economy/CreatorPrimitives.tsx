// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Creator economy primitives (Frontend Phase 7)
//
// The small pieces every creator surface is built from: a status chip, a stat
// tile, a progress bar, a requirement list, a section frame, a quick action.
//
// Two rules run through all of them, and both come from §38:
//
//   **Nothing is communicated by colour alone.** Every status chip carries an
//   icon and a word as well as a tone. Every progress bar has a text figure
//   beside it. A creator using a monochrome display, or one of the ~8% of men
//   with a colour vision deficiency, loses nothing.
//
//   **The accessible label is a sentence, not a fragment.** A screen reader
//   landing on a stat tile hears "Views: 3,180, up 12 percent on the previous
//   30 days", not "3180". That means the wrapper owns `accessible` and the
//   children are hidden from the reader — which is why icons here never carry
//   their own labels.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { Icon, iconToneColour, type IconName } from '@/components/Icon';
import { useSchemeColours, useTheme } from '@/design-system';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ListEmpty, type ListMessage } from '@/components/ListState';
import { StatusPill, STATUS_ICON_TONE, STATUS_TEXT } from '@/components/StatusPill';
import {
  clampPercentage,
  describeMetricChange,
  describeProgress,
  formatCount,
  type StatusPresentation,
  type StatusTone,
} from '@/lib/domain/creator-economy';
import type { CreatorMetric, CreatorProgress, CreatorRequirement } from '@/types/creator-economy';

// ─────────────────────────────────────────────────────────────────────────────
// Status chip
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A status chip, drawn by the shared `StatusPill` since Wave 2i (VI-064). Its
 * own tone map went with it: a tone's colour is `StatusPill`'s, everywhere.
 *
 * Takes a `StatusPresentation` rather than a raw status string, so the mapping
 * from state to words lives in `lib/creator-economy.ts` where it is testable,
 * and this component never grows a switch statement of its own.
 */
export function CreatorStatusChip({
  presentation,
  size = 'medium',
}: {
  presentation: StatusPresentation;
  size?: 'small' | 'medium';
}) {
  return (
    <StatusPill
      tone={presentation.tone}
      label={presentation.label}
      icon={presentation.icon as IconName}
      size={size === 'small' ? 'sm' : 'md'}
      accessibilityLabel={presentation.description}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Stat tile
// ─────────────────────────────────────────────────────────────────────────────

/**
 * One headline metric.
 *
 * `metric.format` decides the rendering: a percentage to one decimal place, a
 * duration in minutes, and anything else through `formatCount`. The change
 * carries its sign so 6.8% and −6.8% are distinguishable without the colour.
 *
 * A currency metric is never drawn as money here. It read an `amount` no route
 * sends; the route sends no currency at all, and the one currency metric the
 * platform defines, revenue, is not measured, so the screens leave it out.
 */
export function StatTile({
  metric,
  onPress,
  width,
}: {
  metric: CreatorMetric;
  onPress?: () => void;
  width?: ViewStyle['width'];
}) {
  const { tokens } = useTheme();
  const change = describeMetricChange(metric);

  const valueText =
    metric.format === 'percentage'
      ? `${metric.value.toFixed(1)}%`
      : metric.format === 'duration'
        ? `${Math.round(metric.value)}m`
        : formatCount(metric.value);

  const accessibilityLabel = [
    `${metric.label}:`,
    valueText,
    change ? `${change.text === 'No change' ? 'no change' : change.text} against the previous period` : null,
    metric.definition,
  ]
    .filter(Boolean)
    .join(' ');

  const Container = onPress ? Pressable : View;

  return (
    <Container
      accessible
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={{
        backgroundColor: tokens.color.surface.card,
        borderColor: tokens.color.border.default,
        width,
      }}
      className="rounded-2xl border p-3.5"
    >
      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-bold uppercase tracking-widest"
        numberOfLines={1}
      >
        {metric.label}
      </Text>

      <View className="mt-1.5">
        <Text
          style={{ color: tokens.color.text.primary, fontVariant: ['tabular-nums'] }}
          className="text-xl font-bold tracking-tight"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {valueText}
        </Text>
      </View>

      {change ? (
        <View className="flex-row items-center mt-1">
          {change.text !== 'No change' ? (
            <Icon
              name={change.text.startsWith('+') ? 'arrow-up' : 'arrow-down'}
              size="xs"
              tone={STATUS_ICON_TONE[change.tone]}
            />
          ) : null}
          <Text className={`text-[11px] font-bold ml-0.5 ${STATUS_TEXT[change.tone]}`}>
            {change.text}
          </Text>
        </View>
      ) : null}
    </Container>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Progress
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A progress bar.
 *
 * `percentage` is the served figure, clamped for layout only. The text beside
 * the bar is the same information in words, so the bar is decoration and the
 * meaning survives without it. `accessibilityValue` gives a screen reader the
 * number as well as the sentence, which is what a `progressbar` role expects.
 *
 * The bar and its figure take the tone's colour from `StatusPill`'s one map.
 */
export function CreatorProgressBar({
  progress,
  subject,
  tone = 'brand',
  showFigures = true,
  height = 6,
}: {
  progress: CreatorProgress;
  subject: string;
  tone?: StatusTone;
  showFigures?: boolean;
  height?: number;
}) {
  const { tokens } = useTheme();
  const fill = iconToneColour(useSchemeColours(), STATUS_ICON_TONE[tone]);
  const percentage = clampPercentage(progress.percentage);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={describeProgress(progress, subject)}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(percentage) }}
    >
      {showFigures ? (
        <View className="flex-row justify-between items-baseline mb-1.5">
          <Text
            style={{ color: tokens.color.text.secondary, fontVariant: ['tabular-nums'] }}
            className="text-[11px] font-bold"
          >
            {progress.current.toLocaleString()} of {progress.target.toLocaleString()}
            {progress.unit ? ` ${progress.unit}` : ''}
          </Text>
          {/* The bar carries the colour; the figure is words, as "N of M" is. A card
              showed amber three ways, bar, figure and reward (VI-060). */}
          <Text
            style={{ color: tokens.color.text.secondary, fontVariant: ['tabular-nums'] }}
            className="text-[11px] font-bold"
          >
            {Math.round(percentage)}%
          </Text>
        </View>
      ) : null}

      <View
        style={{ backgroundColor: tokens.color.neutral[200], height }}
        className="rounded-full overflow-hidden"
      >
        <View
          style={{ backgroundColor: fill, width: `${percentage}%`, height }}
          className="rounded-full"
        />
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Requirements
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A list of requirements, with the server's `isMet` and nothing derived.
 *
 * Note what this component does *not* do: it does not compare `current` to
 * `target` to decide whether a requirement is met. One of the fixtures is
 * deliberately met at 5 of 6, because a real eligibility rule has exceptions —
 * and a component that decided for itself would show that requirement as unmet
 * while the server let the member through.
 */
export function RequirementList({
  requirements,
  onAction,
}: {
  requirements: CreatorRequirement[];
  onAction?: (requirement: CreatorRequirement) => void;
}) {
  const { tokens } = useTheme();

  if (requirements.length === 0) return null;

  return (
    <View>
      {requirements.map((requirement) => {
        const tone: StatusTone = requirement.isMet ? 'positive' : 'neutral';
        return (
          <RequirementRow
            key={requirement.key}
            requirement={requirement}
            tone={tone}
            onAction={onAction}
            borderColor={tokens.color.border.default}
          />
        );
      })}
    </View>
  );
}

function RequirementRow({
  requirement,
  tone,
  onAction,
  borderColor,
}: {
  requirement: CreatorRequirement;
  tone: StatusTone;
  onAction?: (requirement: CreatorRequirement) => void;
  borderColor: string;
}) {
  const { tokens } = useTheme();
  const hasAction = Boolean(!requirement.isMet && requirement.actionRoute && onAction);

  const countable =
    typeof requirement.current === 'number' && typeof requirement.target === 'number'
      ? ` ${requirement.current} of ${requirement.target}.`
      : '';

  return (
    <View
      accessible
      accessibilityLabel={`${requirement.label}. ${requirement.isMet ? 'Done.' : 'Still to do.'}${countable}${
        requirement.description ? ` ${requirement.description}` : ''
      }`}
      style={{ borderBottomColor: borderColor }}
      className="flex-row items-start border-b py-3"
    >
      {/* A neutral disc: the tone is the icon's (Wave 2i). */}
      <View className="w-6 h-6 rounded-full items-center justify-center mr-3 mt-0.5 bg-surface-muted">
        <Icon
          name={requirement.isMet ? 'checkmark' : 'ellipse-outline'}
          size="xs"
          tone={STATUS_ICON_TONE[tone]}
        />
      </View>

      <View className="flex-1">
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-[13px] font-bold leading-snug"
        >
          {requirement.label}
        </Text>

        {requirement.description ? (
          <Text
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-medium mt-0.5 leading-relaxed"
          >
            {requirement.description}
          </Text>
        ) : null}

        {typeof requirement.current === 'number' && typeof requirement.target === 'number' ? (
          <Text
            style={{ color: tokens.color.text.secondary, fontVariant: ['tabular-nums'] }}
            className="text-[11px] font-bold mt-1"
          >
            {requirement.current.toLocaleString()} of {requirement.target.toLocaleString()}
          </Text>
        ) : null}

        {/* Outlined: a row's step, never the screen's one primary action. Four rows
            each drew a solid amber pill for the same action (VI-060). */}
        {hasAction ? (
          <Button
            label={requirement.actionLabel ?? 'Open'}
            accessibilityLabel={`${requirement.actionLabel ?? 'Open'}: ${requirement.label}`}
            onPress={() => onAction?.(requirement)}
            variant="outline"
            size="sm"
            fullWidth={false}
            className="self-start mt-2"
          />
        ) : null}
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Layout
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A dashboard section.
 *
 * The `count` is what lets the dashboard collapse a section it has nothing to
 * put in — §39's "do not load every creator dataset on initial render" is only
 * achievable if the summary can say "no open grants" without the grants having
 * been fetched.
 */
export function CreatorSection({
  title,
  subtitle,
  count,
  actionLabel,
  onAction,
  children,
}: {
  title: string;
  subtitle?: string;
  count?: number;
  actionLabel?: string;
  onAction?: () => void;
  children?: React.ReactNode;
}) {
  const { tokens } = useTheme();

  return (
    <View className="mb-6">
      <View className="flex-row items-center justify-between mb-3">
        <View className="flex-1 mr-3">
          <View className="flex-row items-center">
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-base font-bold tracking-tight"
              accessibilityRole="header"
            >
              {title}
            </Text>
            {typeof count === 'number' && count > 0 ? (
              /* A count is inverse, as QuickAction's is: amber is for actions (OD-2). */
              <View
                className="ml-2 min-w-5 h-5 rounded-full items-center justify-center px-1.5 bg-surface-inverse"
                accessible
                accessibilityLabel={`${count} ${count === 1 ? 'item' : 'items'}`}
              >
                <Text className="text-content-inverse text-[11px] font-bold">{count}</Text>
              </View>
            ) : null}
          </View>

          {subtitle ? (
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-semibold mt-0.5 leading-relaxed"
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {actionLabel && onAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${actionLabel}: ${title}`}
            onPress={onAction}
            hitSlop={8}
          >
            {/* A section's action in place is neutral; amber is the one primary action's (OD-2, Wave 3).
                Sentence case, as every open link (VI-035). No chevron: it is also a challenge's
                Show/Hide toggle, which opens nothing. */}
            <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] font-bold">
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {children}
    </View>
  );
}

/**
 * A creator card is the shared `Card` since Wave 2g (VI-016, VI-028): 16 px
 * corners and the `line` edge, like every card in the app. Until then it drew
 * its own at 24 px. `padded` stays for its callers: off for a card whose content
 * runs edge to edge.
 */
export function CreatorCard({
  children,
  onPress,
  accessibilityLabel,
  padded = true,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  padded?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Card
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      padding={padded ? 'md' : 'none'}
      style={style}
    >
      {children}
    </Card>
  );
}

/** A quick action on the dashboard. Icon, label, tap. */
export function QuickAction({
  icon,
  label,
  onPress,
  badge,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  badge?: number;
}) {
  const { tokens } = useTheme();

  return (
    <Card
      padding="sm"
      className="items-center flex-1 min-w-[88px]"
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}. ${badge} waiting.` : label}
      onPress={onPress}
    >
      {/* A shortcut, not a status: a neutral disc and a neutral icon. Each tile took a
          status tone, green for Revenue and blue for Invite, which told a creator
          nothing (Wave 3b). */}
      <View className="w-10 h-10 rounded-full items-center justify-center mb-2 bg-surface-muted">
        <Icon name={icon as IconName} size="xs" tone="secondary" />
      </View>

      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-[11px] font-bold text-center leading-tight"
        numberOfLines={2}
      >
        {label}
      </Text>

      {/* A count is inverse, as a selected chip is (OD-7): amber is for actions. */}
      {badge && badge > 0 ? (
        <View className="absolute top-2 right-2 min-w-4 h-4 rounded-full items-center justify-center px-1 bg-surface-inverse">
          <Text className="text-content-inverse text-[11px] font-bold">{badge}</Text>
        </View>
      ) : null}
    </Card>
  );
}

/** The empty state. Never a blank screen and never a bare "no results". */
export function CreatorEmptyState({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: string;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  // Drawn by the shared list state since 27 Nov 2026 (FARCH-007).
  return (
    <ListEmpty
      icon={icon as ListMessage['icon']}
      title={title}
      message={body}
      action={actionLabel && onAction ? { label: actionLabel, onPress: onAction } : undefined}
    />
  );
}

/** A loading placeholder that matches the card it stands in for. */
export function CreatorCardSkeleton({ rows = 3 }: { rows?: number }) {
  const { tokens } = useTheme();

  return (
    <View accessible accessibilityLabel="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <Card className="mb-3" key={index}>
          <View
            style={{ backgroundColor: tokens.color.neutral[200] }}
            className="h-3 rounded-full w-1/3 mb-2.5"
          />
          <View
            style={{ backgroundColor: tokens.color.neutral[200] }}
            className="h-2.5 rounded-full w-4/5 mb-2"
          />
          <View
            style={{ backgroundColor: tokens.color.neutral[200] }}
            className="h-2.5 rounded-full w-2/3"
          />
        </Card>
      ))}
    </View>
  );
}
