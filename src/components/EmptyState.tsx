import React from 'react';
import { Text, View } from 'react-native';
import { tv } from 'tailwind-variants';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';

/**
 * Nothing to show, and why: an empty list or screen, a feature that is not open
 * yet, something not there or not yours to see, a read that failed. One drawing
 * for all of them (Wave 2k).
 *
 * Nine components drew this one idea, a glyph in a disc over a title, a
 * sentence and a next step, and they differed where it mattered. The disc was
 * white on a white card in light mode; the sentence was 12 px placeholder grey;
 * the next step was an amber pill, an outline or a full-width bar, depending on
 * who drew it.
 *
 * What is decided here, once:
 * - **The disc is neutral and shows in both schemes.** `bg-subtle` stands off
 *   the page and off a card alike; the glyph in it is muted.
 * - **The words are the type scale's.** A 16 px semibold title and a 14 px muted
 *   sentence (4.7:1 on the page), read out as one.
 * - **Next steps are `Button`s, at most two, outlined.** Amber is the screen's
 *   one primary action (OD-2), so a step is `primary` only when it is that.
 * - **A failed read is an alert.** Anything else is a heading a screen reader
 *   can jump to.
 *
 * `ListEmpty` and `ListError` (`ListState.tsx`) draw through this, and so do the
 * area wrappers that keep their own words (`AnalyticsEmptyState`, …).
 * `empty-states.test.ts` holds the tree to it.
 */

/**
 * Title and sentence read out as one. A title that already ends a sentence is
 * not given a second full stop: "Your invoices could not be loaded.. Check your
 * connection" is what a screen reader said until it was.
 */
export function spoken(title: string, message?: string | null): string {
  if (!message) return title;
  return /[.!?…]$/.test(title) ? `${title} ${message}` : `${title}. ${message}`;
}

/** A next step. Drawn by `Button`, outlined unless it is the screen's one primary action. */
export interface EmptyStateAction {
  label: string;
  onPress: () => void;
  /** Amber, for the screen's one primary action (OD-2). Every other step is outlined. */
  primary?: boolean;
  /** What a screen reader says, where the label alone would not do. */
  accessibilityLabel?: string;
  testID?: string;
}

export interface EmptyStateProps {
  /** An Ionicons glyph, drawn muted in the disc. It restates the title, so it is not read out. */
  icon?: IconName;
  title: string;
  /** The sentence under the title, in the screen's own words. */
  message?: string | null;
  /** Up to two next steps. Falsy entries are skipped, for steps a screen offers only sometimes. */
  actions?: readonly (EmptyStateAction | null | false | undefined)[];
  /**
   * `section` (default) stands in for a list's rows or a card's content.
   * `screen` is all a screen has to show: it fills the space and centres.
   */
  layout?: 'section' | 'screen';
  /** A read that failed: announced at once, as an alert. */
  alert?: boolean;
  /** Placement only, such as a margin. It never draws (`empty-states.test.ts`). */
  className?: string;
  testID?: string;
}

const frame = tv({
  base: 'items-center px-8',
  variants: {
    layout: {
      section: 'py-12',
      screen: 'flex-1 justify-center py-16',
    },
  },
  defaultVariants: { layout: 'section' },
});

export function EmptyState({
  icon = 'file-tray-outline',
  title,
  message,
  actions,
  layout = 'section',
  alert = false,
  className,
  testID,
}: EmptyStateProps) {
  const steps = (actions ?? []).filter((step): step is EmptyStateAction => Boolean(step)).slice(0, 2);

  return (
    <View className={frame({ layout, className })}>
      {/* Title and sentence are one announcement; the buttons stay reachable on their own. */}
      <View
        accessible
        accessibilityRole={alert ? 'alert' : 'header'}
        accessibilityLabel={spoken(title, message)}
        className="items-center"
        testID={testID}
      >
        <View className="w-14 h-14 rounded-full bg-subtle items-center justify-center mb-4">
          <Icon name={icon} size="md" tone="muted" />
        </View>
        <Text className="text-base font-semibold text-content-primary text-center">{title}</Text>
        {message ? <Text className="text-sm text-content-muted text-center mt-1">{message}</Text> : null}
      </View>
      {steps.length > 0 ? (
        <View className="flex-row flex-wrap justify-center gap-3 mt-5">
          {steps.map((step) => (
            <Button
              key={step.label}
              label={step.label}
              variant={step.primary ? 'primary' : 'outline'}
              fullWidth={false}
              onPress={step.onPress}
              accessibilityLabel={step.accessibilityLabel}
              testID={step.testID}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
