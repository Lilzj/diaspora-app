import React from 'react';
import { Text, View, type StyleProp, type TextProps, type ViewProps, type ViewStyle } from 'react-native';
import { tv } from 'tailwind-variants';
import { Button } from '@/components/Button';
import { Icon, type IconName, type IconTone } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';

/**
 * The one notice: a message about the screen it sits on, not content of its own.
 *
 * The audit found 13 "not available yet" components, each module's copy of the
 * last, plus some 80 warning, error and information panels drawn by hand. They
 * were pale amber whatever they meant, with 11 px uppercase labels, corners of
 * 12 to 24 px, and in preview builds an internal code such as
 * `FRONTEND-PHASE16-GAP-008` on the member's screen (VI-069). Every notice now
 * draws through this one.
 *
 * Tones:
 * - `info`, `warning`, `error`, `success`: the status colour at a tenth for the
 *   fill and three tenths for the edge. Both read the scheme's colour variable,
 *   so a notice follows dark mode without a theme hook. The `bg-*-surface`
 *   classes are fixed light colours, and nothing fills with them.
 * - `unavailable`: a feature Diaspora does not have yet. Neutral, with a clock,
 *   because a missing feature is not a warning: amber told members to be
 *   careful of something that was simply not built.
 *
 * The icon carries the tone, so the words stay in the content colours and read
 * on every fill. `title` is one short line; `children` is the message. Text
 * children are set as body text; anything else is drawn as given, with
 * `NoticeText` for its paragraphs.
 *
 * `actions` are small outline buttons, never the screen's primary action
 * (OD-2). `onDismiss` adds a close button.
 *
 * A notice with nothing to press is one accessible element, read as its title
 * and message. One with buttons is not, or a screen reader could not reach them.
 * Inside something that is already one element, such as a link that is the
 * whole notice, pass `accessible={false}` so it is not a second stop.
 *
 * `className` places the notice: margins, width, flex. It never draws a fill,
 * an edge, corners or padding (`notices.test.ts`).
 */

export type NoticeTone = 'info' | 'warning' | 'error' | 'success' | 'unavailable';

const notice = tv({
  base: 'flex-row items-start border',
  variants: {
    tone: {
      info: 'bg-info-default/10 border-info-default/30',
      warning: 'bg-warning-default/10 border-warning-default/30',
      error: 'bg-error-default/10 border-error-default/30',
      success: 'bg-success-default/10 border-success-default/30',
      unavailable: 'bg-surface-muted border-line',
    },
    compact: {
      true: 'rounded-md p-3',
      false: 'rounded-lg p-4',
    },
  },
  defaultVariants: { tone: 'info', compact: false },
});

const TONES: Record<NoticeTone, { icon: IconName; tone: IconTone }> = {
  info: { icon: 'information-circle-outline', tone: 'info' },
  warning: { icon: 'warning-outline', tone: 'warning' },
  error: { icon: 'alert-circle-outline', tone: 'error' },
  success: { icon: 'checkmark-circle-outline', tone: 'success' },
  unavailable: { icon: 'time-outline', tone: 'secondary' },
};

export interface NoticeAction {
  label: string;
  onPress: () => void;
  accessibilityHint?: string;
  disabled?: boolean;
  isLoading?: boolean;
  testID?: string;
}

export interface NoticeProps extends Omit<ViewProps, 'style' | 'children'> {
  tone?: NoticeTone;
  /** One short line, in sentence case. */
  title?: string;
  /** The message. Text is set as body text; anything else is drawn as given. */
  children?: React.ReactNode;
  /** Replaces the tone's icon; `null` draws none. */
  icon?: IconName | null;
  /** At most two, drawn as small outline buttons under the message. */
  actions?: NoticeAction[];
  /** Adds a close button. */
  onDismiss?: () => void;
  /** The close button's label. */
  dismissLabel?: string;
  /** 12 px padding and corners, for a notice inside a card or a row. */
  compact?: boolean;
  /** Where the notice sits. Never its fill, edge, corners or padding. */
  className?: string;
  /** Computed sizes only. */
  style?: StyleProp<ViewStyle>;
}

/** A paragraph of a notice's message, for a notice whose message is more than text. */
export function NoticeText({ className, ...rest }: TextProps & { className?: string }) {
  return <Text {...rest} className={`text-sm text-content-secondary${className ? ` ${className}` : ''}`} />;
}

/** The children as one string, if they are only text. */
function plainText(children: React.ReactNode): string | null {
  const parts = React.Children.toArray(children);
  if (parts.length === 0) return null;
  return parts.every((part) => typeof part === 'string' || typeof part === 'number') ? parts.join('') : null;
}

export function Notice({
  tone = 'info',
  title,
  children,
  icon,
  actions,
  onDismiss,
  dismissLabel = 'Dismiss',
  compact = false,
  className,
  style,
  accessibilityLabel,
  accessibilityRole,
  accessible,
  ...rest
}: NoticeProps) {
  const text = plainText(children);
  const hasChildren = React.Children.count(children) > 0;
  const iconName = icon === null ? null : (icon ?? TONES[tone].icon);
  const interactive = Boolean(actions?.length || onDismiss);
  // One element only when its label can say everything the notice says.
  const label = accessibilityLabel ?? (hasChildren && text === null ? undefined : [title, text].filter(Boolean).join('. '));
  const single = !interactive && Boolean(label);

  return (
    <View
      {...rest}
      // `accessible={false}` for a notice inside something that is itself one element, such as a link.
      accessible={accessible ?? (single || undefined)}
      // A screen may make a notice an `alert`, so it is announced when it appears.
      accessibilityRole={accessibilityRole ?? (single ? 'text' : undefined)}
      accessibilityLabel={single ? label : accessibilityLabel}
      className={notice({ tone, compact, className })}
      style={style}
    >
      {iconName ? <Icon name={iconName} size="sm" tone={TONES[tone].tone} /> : null}

      <View className={`flex-1${iconName ? ' ml-3' : ''}`}>
        {title ? <Text className="text-sm font-semibold text-content-primary">{title}</Text> : null}
        {text !== null ? (
          <NoticeText className={title ? 'mt-1' : undefined}>{text}</NoticeText>
        ) : hasChildren ? (
          <View className={title ? 'mt-1' : undefined}>{children}</View>
        ) : null}
        {actions?.length ? (
          <View className="flex-row flex-wrap gap-2 mt-3">
            {actions.slice(0, 2).map((action) => (
              <Button
                key={action.label}
                label={action.label}
                onPress={action.onPress}
                accessibilityHint={action.accessibilityHint}
                disabled={action.disabled}
                isLoading={action.isLoading}
                testID={action.testID}
                variant="outline"
                size="sm"
                fullWidth={false}
              />
            ))}
          </View>
        ) : null}
      </View>

      {onDismiss ? (
        <IconButton icon="close" label={dismissLabel} onPress={onDismiss} size="sm" className="-mt-1.5 -mr-1.5 ml-2" />
      ) : null}
    </View>
  );
}
