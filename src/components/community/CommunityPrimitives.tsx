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

import React, { useState } from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/design-system';
import { ListEmpty, type ListMessage } from '@/components/ListState';
import { useMediaAsset } from '@/hooks/media';
import { Button } from '@/components/Button';
import { AmountDisplay } from '@/components/financial';
import type { StateDescriptor, StateTone } from '@/lib/domain/community-state';
import type { Money } from '@/types/financial';
import type { Sourced } from '@/types/community-advanced';
import { SimulatedFigure, VerifiedFigure } from './CommunityGapNotice';
import { fixedColours } from '@/design-system/tokens';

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
 * `useMediaAsset` is the resolver, and it already existed — `GuideBody` uses it.
 *
 * **A campaign with no image gets a placeholder, not a void.** Absent and
 * loading read differently, because "this has no picture" and "the picture is
 * on its way" are different things to a member looking at a fundraiser.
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
  const { url, isLoading } = useMediaAsset(reference);
  const radius = rounded ? 12 : 0;

  if (url) {
    return (
      <Image
        source={{ uri: url }}
        // Blank, rather than the last row's cover, while a recycled row loads this one.
        recyclingKey={url}
        style={{ width: '100%', height, borderRadius: radius }}
        contentFit="cover"
        accessibilityIgnoresInvertColors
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
      <Ionicons
        name={isLoading ? 'ellipsis-horizontal' : 'image-outline'}
        size={22}
        color={tokens.color.text.placeholder}
      />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Status
// ─────────────────────────────────────────────────────────────────────────────

/** Maps a tone to a foreground and a surface. One place, so the two agree. */
export function useToneColours(tone: StateTone): { fg: string; bg: string } {
  const { tokens } = useTheme();

  switch (tone) {
    case 'positive':
      return { fg: tokens.color.success.default, bg: tokens.color.success.surface };
    case 'caution':
      return { fg: tokens.color.warning.default, bg: tokens.color.warning.surface };
    case 'negative':
      return { fg: tokens.color.error.default, bg: tokens.color.error.surface };
    case 'progress':
      return { fg: tokens.color.info.default, bg: tokens.color.info.surface };
    default:
      return { fg: tokens.color.text.secondary, bg: tokens.color.surface.elevated };
  }
}

/**
 * A lifecycle state, rendered.
 *
 * The icon is not decoration and is deliberately not `accessibilityElementsHidden`
 * as a group: the whole badge is one accessible element whose label is the
 * state's own words, so a screen reader says "Pending review" rather than
 * "image, Pending review".
 */
export function CommunityStatusBadge({
  state,
  size = 'medium',
}: {
  state: StateDescriptor;
  size?: 'small' | 'medium';
}) {
  const { fg, bg } = useToneColours(state.tone);
  const isSmall = size === 'small';

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={state.label}
      style={{ backgroundColor: bg }}
      className={`flex-row items-center self-start rounded-full ${isSmall ? 'px-2 py-0.5' : 'px-2.5 py-1'}`}
    >
      <Ionicons name={state.icon as never} size={isSmall ? 11 : 13} color={fg} />
      <Text
        style={{ color: fg }}
        className={`${isSmall ? 'text-[11px]' : 'text-[11px]'} font-bold uppercase tracking-widest ml-1`}
      >
        {state.label}
      </Text>
    </View>
  );
}

/** The badge plus its sentence, for a detail screen. */
export function CommunityStatusPanel({
  state,
  extra,
}: {
  state: StateDescriptor;
  extra?: string | null;
}) {
  const { tokens } = useTheme();
  const { fg, bg } = useToneColours(state.tone);

  return (
    <View
      style={{ backgroundColor: bg, borderColor: `${fg}33` }}
      className="rounded-2xl border p-4"
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${state.label}. ${state.detail}${extra ? ` ${extra}` : ''}`}
    >
      <View className="flex-row items-center mb-1.5">
        <Ionicons name={state.icon as never} size={16} color={fg} />
        <Text style={{ color: fg }} className="text-[11px] font-bold uppercase tracking-widest ml-1.5">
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
    </View>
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
  const { fg } = useToneColours(tone);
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
          backgroundColor: fg,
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
    <View
      style={{ backgroundColor: tokens.color.surface.card, borderColor: tokens.color.border.default }}
      className="flex-1 rounded-2xl border p-3.5"
    >
      {icon ? (
        <Ionicons
          name={icon as never}
          size={16}
          color={tokens.color.text.placeholder}
          style={{ marginBottom: 6 }}
        />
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
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Layout
// ─────────────────────────────────────────────────────────────────────────────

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
      <View className="flex-row items-end justify-between px-5 mb-3">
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
          >
            <Text
              style={{ color: tokens.color.primary[500] }}
              className="text-[11px] font-bold uppercase tracking-wider"
            >
              {action}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {children}
    </View>
  );
}

/**
 * Style properties that position the card *within its parent*, as opposed to
 * describing the card's own surface.
 *
 * The distinction matters because a pressable card is two elements: a
 * `Pressable` wrapper and the `View` that draws the surface. These belong on
 * the wrapper — it is the box the parent's layout actually sees. Everything
 * else belongs on the View.
 */
const LAYOUT_KEYS = new Set([
  'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight', 'aspectRatio',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight',
  'marginStart', 'marginEnd', 'marginHorizontal', 'marginVertical',
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf',
  'position', 'top', 'bottom', 'left', 'right', 'start', 'end', 'zIndex',
]);

/**
 * `CreatorPrimitives.CreatorCard` next door renders `onPress ? Pressable : View`
 * as a *single* element, so there is no inner box for a style to land on by
 * mistake. This card keeps its separate surface View, and since 8 Dec 2026 its
 * layout sits on a plain wrapping View rather than on the Pressable (see the
 * comment at the bottom of `Card`).
 */

export function Card({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: ViewStyle;
}) {
  const { tokens } = useTheme();
  const [pressed, setPressed] = useState(false);

  /**
   * `style` used to go entirely on the inner View, which put the card's width
   * on the wrong element whenever `onPress` was set: the `Pressable` around it
   * had no width of its own, so a parent laying out its children saw a box
   * sized to its *content*.
   *
   * On the community-life hub that produced a two-column grid of slivers —
   * `width: '48%'` resolved against a parent that was itself content-sized, so
   * every tile collapsed to the width of one character and each label wrapped
   * down the screen a letter at a time.
   *
   * Fixed widths appeared to work, but only by accident: a 240-wide inner View
   * makes the content-sized Pressable 240 wide, so the number arrived at the
   * parent by a route that happened to agree. Percentages have no such luck,
   * and margins were quietly wrong everywhere — applied inside the card's own
   * border rather than between cards.
   */
  const layout: Record<string, unknown> = {};
  const surface: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(style ?? {})) {
    (LAYOUT_KEYS.has(key) ? layout : surface)[key] = value;
  }

  const inner = (
    <View
      style={[
        {
          backgroundColor: tokens.color.surface.card,
          borderColor: tokens.color.border.default,
        },
        surface as ViewStyle,
        // Fill the wrapper, which is what now carries the width and height.
        // Without this a card given a fixed height would draw its surface only
        // as tall as its text.
        onPress ? { flexGrow: 1 } : (layout as ViewStyle),
      ]}
      className="rounded-2xl border p-4"
    >
      {children}
    </View>
  );

  if (!onPress) return inner;

  /*
   * The layout goes on a plain View around the Pressable, and the Pressable's
   * style is a plain object. Handing the layout to the Pressable through a style
   * *function* (`style={({ pressed }) => [layout, …]}`) did not survive on
   * device: the Community Life hub's tiles, meant to be a two-column grid with
   * 12 px between rows, rendered as wide as their labels with the rows touching
   * (visual audit VI-090, 8 Dec 2026) — the rendering of a layout that never
   * arrived, most likely dropped by NativeWind's wrapper around Pressable. A
   * static style on a View has no such path to fall through, and the pressed
   * feedback is the same 0.7 opacity, kept in state.
   */
  return (
    <View style={layout as ViewStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={{ flexGrow: 1, opacity: pressed ? 0.7 : 1 }}
      >
        {inner}
      </Pressable>
    </View>
  );
}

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
      emphasis="compact"
      fullWidth={false}
      icon={icon as React.ComponentProps<typeof Button>['icon']}
      accessibilityHint={accessibilityHint}
    />
  );
}

export function SecondaryButton({
  label,
  onPress,
  disabled = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: string;
}) {
  return (
    <Button
      label={label}
      onPress={onPress}
      disabled={disabled}
      variant="outline"
      emphasis="compact"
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
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={reason}
      style={{ backgroundColor: tokens.color.surface.elevated }}
      className="flex-row items-start rounded-xl p-3"
    >
      <Ionicons
        name={icon as never}
        size={15}
        color={tokens.color.text.placeholder}
        style={{ marginTop: 1 }}
      />
      <Text
        style={{ color: tokens.color.text.secondary }}
        className="text-xs font-semibold leading-relaxed ml-2 flex-1"
      >
        {reason}
      </Text>
    </View>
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
        <Ionicons
          name={icon as never}
          size={15}
          color={tokens.color.text.placeholder}
          style={{ marginTop: 2, marginRight: 10 }}
        />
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
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  const { tokens } = useTheme();

  return (
    <View
      className="flex-row flex-wrap"
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected, checked: isSelected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={{
              backgroundColor: isSelected ? tokens.color.primary[500] : tokens.color.surface.card,
              borderColor: isSelected ? tokens.color.primary[500] : tokens.color.border.default,
              minHeight: 36,
            }}
            className="rounded-full border px-3.5 py-2 mr-2 mb-2 justify-center"
          >
            <Text
              style={{ color: isSelected ? fixedColours.white : tokens.color.text.secondary }}
              className="text-[11px] font-bold"
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
