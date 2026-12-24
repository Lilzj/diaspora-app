// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Community Life primitives (Frontend Phase 12)
//
// The small pieces every Phase 12 screen is built from. Three of them carry
// most of the brief's accessibility weight:
//
//   `<CommunityStatusBadge>` renders a `StateDescriptor` from
//   `community-state.ts`. It always draws an **icon and a word**, never a
//   coloured dot — §46 forbids communicating state through colour alone, and a
//   member with a colour-vision difference reads the icon and the label.
//
//   `<ProgressBar>` exposes `accessibilityRole="progressbar"` with
//   `accessibilityValue`, so a screen reader announces "72 per cent of £4,000"
//   rather than reading a decorative view. The bar itself is
//   `accessibilityElementsHidden` because the number is the information.
//
//   `<Stat>` takes a `Sourced` value and cannot render one without its
//   provenance, which is how a real B15 total and a simulated trend stay
//   distinguishable on the same row.
//
// Everything here is token-driven, so light and dark both work without a second
// stylesheet, and nothing caps text scaling.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { useSchemeColours, useTheme } from '@/design-system';
import { ListEmpty, type ListMessage } from '@/components/ListState';
import { ReaderPhoto } from '@/components/ReaderPhoto';
import { useMediaAsset } from '@/hooks/media';
import { Button } from '@/components/Button';
import { FilterChips } from '@/components/Chip';
import { AmountDisplay } from '@/components/financial';
import type { StateDescriptor, StateTone } from '@/lib/domain/community-state';
import type { Money } from '@/types/financial';
import type { Sourced } from '@/types/community-advanced';
import { SimulatedFigure, VerifiedFigure } from './CommunityGapNotice';
import { Icon, iconToneColour, type IconName } from '@/components/Icon';
import { Card } from '@/components/Card';
import { STATUS_ICON_TONE, STATUS_TEXT, StatusPill } from '@/components/StatusPill';
import { Gutter } from '@/components/layout/gutter';

// ─────────────────────────────────────────────────────────────────────────────
// Media
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A cover image held as a B5 media reference.
 *
 * **The card and the detail page were rendering an empty string.** The api
 * mapper sets `coverImage: ''` on purpose — a media reference is an identifier
 * and this client has no synchronous resolver — and carries the identifier in
 * `coverImageReference` beside it. Both surfaces read the empty one, so every
 * campaign on the platform showed a blank rectangle where its picture belongs,
 * whatever had been uploaded. Nothing failed; the URI was simply always "".
 *
 * **A campaign with no image gets a placeholder, not a void.** Absent and
 * loading read differently, because "this has no picture" and "the picture is
 * on its way" are different things to a member looking at a fundraiser. So does
 * a picture that did not load, or could not be asked for: that was "This
 * campaign has no image" too, about campaigns that had one (24 Dec 2026).
 *
 * **It is found through its record, not at its open address.** Reading a
 * campaign needs an account, so that address refuses everybody. A link signed at
 * every draw would open it, but it is a new address each time, and a list would
 * fetch its pictures again whenever a row came back. The record is asked for
 * once and brings a link with it (`useMediaAsset`).
 */
export function CommunityCover({
  reference,
  height,
  rounded = false,
  label = 'campaign',
}: {
  reference: string | null | undefined;
  height: number;
  rounded?: boolean;
  label?: string;
}) {
  const { tokens } = useTheme();
  const { url, isLoading, isGone } = useMediaAsset(reference);
  const radius = rounded ? 12 : 0;

  if (reference && !isLoading) {
    return (
      <ReaderPhoto
        uri={url}
        // There is no link to ask for either, once the server has no such picture.
        mediaId={isGone ? null : reference}
        style={{ width: '100%', height, borderRadius: radius }}
      />
    );
  }

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        isLoading ? `Loading the ${label} image` : `This ${label} has no image`
      }
      style={{ height, borderRadius: radius, backgroundColor: tokens.color.surface.elevated }}
      className="w-full items-center justify-center"
    >
      <Icon name={isLoading ? 'ellipsis-horizontal' : 'image-outline'} size="sm" tone="muted" />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Status
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A lifecycle state, rendered.
 *
 * Drawn by `StatusPill` since Wave 2i (VI-064), in the state's own tone, icon
 * and words. The icon is not decoration: the whole badge is one accessible
 * element whose label is the state's own words, so a screen reader says
 * "Pending review" rather than "image, Pending review".
 */
export function CommunityStatusBadge({
  state,
  size = 'medium',
}: {
  state: StateDescriptor;
  size?: 'small' | 'medium';
}) {
  return (
    <StatusPill
      tone={state.tone}
      icon={state.icon as IconName}
      label={state.label}
      size={size === 'small' ? 'sm' : 'md'}
    />
  );
}

/**
 * The badge plus its sentence, for a detail screen.
 *
 * A neutral panel since Wave 2i: the state's colour is in its icon and its
 * words, never the fill, which stayed pale in dark mode (November UAT).
 */
export function CommunityStatusPanel({
  state,
  extra,
}: {
  state: StateDescriptor;
  extra?: string | null;
}) {
  const { tokens } = useTheme();

  return (
    <Card
      variant="inset"
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${state.label}. ${state.detail}${extra ? ` ${extra}` : ''}`}
    >
      <View className="flex-row items-center mb-1.5">
        <Icon name={state.icon as IconName} size="xs" tone={STATUS_ICON_TONE[state.tone]} />
        <Text className={`text-[11px] font-bold uppercase tracking-widest ml-1.5 ${STATUS_TEXT[state.tone]}`}>
          {state.label}
        </Text>
      </View>

      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-xs font-semibold leading-relaxed"
      >
        {state.detail}
      </Text>

      {extra ? (
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-xs font-semibold leading-relaxed mt-2"
        >
          {extra}
        </Text>
      ) : null}
    </Card>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Progress
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A progress bar that a screen reader can read.
 *
 * `accessibilityRole="progressbar"` with an `accessibilityValue` carrying
 * `min`, `max`, `now` and a spoken `text`. §46 asks for accessible progress, and
 * a bare `<View>` with a width percentage is invisible to VoiceOver and
 * TalkBack no matter how it looks.
 *
 * The percentage is **passed in**, never computed here from a raised and a
 * target. §24 and §17: the server does the arithmetic, and a component that
 * divided two `Money` values would be the client inventing a financial figure.
 *
 * The bar is drawn in its tone's colour from `StatusPill`'s one tone map.
 */
export function ProgressBar({
  percentage,
  label,
  tone = 'positive',
  height = 8,
}: {
  percentage: number;
  /** What a screen reader says. Include the units — "£2,150 of £4,000 raised". */
  label: string;
  tone?: StateTone;
  height?: number;
}) {
  const { tokens } = useTheme();
  const fill = iconToneColour(useSchemeColours(), STATUS_ICON_TONE[tone]);
  const clamped = Math.max(0, Math.min(100, percentage));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped), text: `${Math.round(clamped)}%` }}
      style={{
        backgroundColor: tokens.color.surface.elevated,
        height,
        borderRadius: height / 2,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          backgroundColor: fill,
          width: `${clamped}%`,
          height: '100%',
          borderRadius: height / 2,
        }}
      />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Figures
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A labelled statistic with its provenance attached.
 *
 * The `Sourced` parameter is not optional, which is the point: a screen cannot
 * print a community figure through this component without saying where it came
 * from. §17 and §34.
 */
export function Stat({
  label,
  value,
  money,
  icon,
  showVerified = false,
}: {
  label: string;
  value: Sourced<number>;
  /** Where the statistic is monetary, this renders instead of the count. */
  money?: Sourced<Money> | null;
  icon?: string | null;
  showVerified?: boolean;
}) {
  const { tokens } = useTheme();
  const source = money?.source ?? value.source;

  return (
    <Card padding="sm" className="flex-1">
      {icon ? (
        <Icon name={icon as never} size="xs" tone="muted" style={{ marginBottom: 6 }} />
      ) : null}

      {money ? (
        <AmountDisplay value={money.value} size="small" accessibilityPrefix={label} />
      ) : (
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-lg font-bold tracking-tight"
          accessibilityLabel={`${label}: ${value.value}`}
        >
          {value.value.toLocaleString()}
        </Text>
      )}

      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-bold mt-0.5"
      >
        {label}
      </Text>

      {source === 'simulated' ? (
        <View className="mt-1.5">
          <SimulatedFigure />
        </View>
      ) : showVerified ? (
        <View className="mt-1.5">
          <VerifiedFigure />
        </View>
      ) : null}
    </Card>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Layout
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A section of a screen, as wide as the screen. Its heading sits on the screen
 * gutter (Wave 2l); its children set their own edge, so a carousel inside can
 * still scroll to the screen's edges while a list sits in a `Gutter`.
 */
export function Section({
  title,
  subtitle,
  action,
  onAction,
  children,
  style,
}: {
  title: string;
  subtitle?: string | null;
  action?: string;
  onAction?: () => void;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const { tokens } = useTheme();

  return (
    <View className="mt-6" style={style}>
      <Gutter className="flex-row items-end justify-between mb-3">
        <View className="flex-1 pr-3">
          <Text
            accessibilityRole="header"
            style={{ color: tokens.color.text.primary }}
            className="text-base font-bold tracking-tight"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-semibold mt-0.5"
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {action && onAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${action}, ${title}`}
            onPress={onAction}
            hitSlop={8}
            className="flex-row items-center"
          >
            {/* An "open" link is neutral with ListRow's faint chevron (VI-005, Wave 3g). It
                was amber on every section of the Community Life hub, then in capitals
                until VI-035: "See all", as every other open link reads. */}
            <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] font-bold">
              {action}
            </Text>
            <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
          </Pressable>
        ) : null}
      </Gutter>

      {children}
    </View>
  );
}

/**
 * The card is the shared `Card` since Wave 2g (VI-016, VI-028): 16 px corners and
 * the `line` edge, like every card in the app. Until then this module drew its
 * own, at 24 px. The layout fix for VI-090 went with it: a pressable card is one
 * `Pressable` with a plain style, so its width and margins reach the screen.
 */
export { Card } from '@/components/Card';

/**
 * The primary action button.
 *
 * `accessibilityState.disabled` and `.busy` are set rather than only greying
 * the button, so a screen reader says "dimmed" or "busy" instead of announcing
 * a button that does nothing when tapped. The 48-point minimum height is the
 * touch-target floor.
 */
export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  busy = false,
  tone = 'primary',
  icon,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  tone?: 'primary' | 'danger' | 'neutral';
  icon?: string;
  accessibilityHint?: string;
}) {
  return (
    <Button
      label={label}
      loadingLabel="Working…"
      onPress={onPress}
      disabled={disabled}
      isLoading={busy}
      variant={tone}
      fullWidth={false}
      icon={icon as React.ComponentProps<typeof Button>['icon']}
      accessibilityHint={accessibilityHint}
    />
  );
}

/**
 * An outline action: the second choice beside a primary, and the action a list
 * draws on each of its rows (VI-060), so `busy` says "Working…" as the primary does.
 */
export function SecondaryButton({
  label,
  onPress,
  disabled = false,
  busy = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  icon?: string;
}) {
  return (
    <Button
      label={label}
      loadingLabel="Working…"
      onPress={onPress}
      disabled={disabled}
      isLoading={busy}
      variant="outline"
      fullWidth={false}
      icon={icon as React.ComponentProps<typeof Button>['icon']}
    />
  );
}

/**
 * A refusal a member can read.
 *
 * Used wherever the server said no in a way that is not an error — an
 * opportunity that is full, a poll already voted in, a campaign that is closed.
 * §51 requires all of those to be rendered, and none of them is a failure.
 */
export function InlineRefusal({ reason, icon = 'information-circle-outline' }: { reason: string; icon?: string }) {
  const { tokens } = useTheme();

  return (
    <Card
      variant="elevated"
      padding="sm"
      className="flex-row items-start"
      accessible
      accessibilityRole="text"
      accessibilityLabel={reason}
    >
      <Icon name={icon as never} size="xs" tone="muted" style={{ marginTop: 1 }} />
      <Text
        style={{ color: tokens.color.text.secondary }}
        className="text-xs font-semibold leading-relaxed ml-2 flex-1"
      >
        {reason}
      </Text>
    </Card>
  );
}

export function EmptyState({
  icon = 'people-outline',
  title,
  body,
  action,
  onAction,
}: {
  icon?: string;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  // Drawn by the shared list state since 27 Nov 2026 (FARCH-007).
  return (
    <ListEmpty
      icon={icon as ListMessage['icon']}
      title={title}
      message={body}
      action={action && onAction ? { label: action, onPress: onAction } : undefined}
    />
  );
}

/** A labelled row for a detail list. */
export function DetailRow({
  label,
  value,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: string;
}) {
  const { tokens } = useTheme();

  return (
    <View
      className="flex-row items-start py-2.5"
      accessible
      accessibilityLabel={typeof value === 'string' ? `${label}: ${value}` : label}
    >
      {icon ? (
        <Icon name={icon as never} size="xs" tone="muted" style={{ marginTop: 2, marginRight: 10 }} />
      ) : null}

      <Text style={{ color: tokens.color.text.placeholder }} className="text-xs font-bold w-28">
        {label}
      </Text>

      <View className="flex-1">
        {typeof value === 'string' ? (
          <Text
            style={{ color: tokens.color.text.primary }}
            className="text-xs font-semibold leading-relaxed"
          >
            {value}
          </Text>
        ) : (
          value
        )}
      </View>
    </View>
  );
}

/** A horizontal filter chip row. Each chip is a button with a selected state. */
export function ChipRow<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: { value: T; label: string }[];
  /** The selected value. `null` when nothing is chosen. */
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  return (
    <FilterChips
      options={options}
      value={value}
      onChange={onChange}
      size="sm"
      scroll={false}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
