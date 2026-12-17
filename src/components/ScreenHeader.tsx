import React from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';
import { backOr } from '@/lib/platform/navigation';
import { Button } from './Button';
import { IconButton } from './IconButton';
import type { IconName } from './Icon';

/**
 * The one screen header (VI-009, VI-041, VI-055, VI-062).
 *
 * Six header patterns used to share the app: a centred nav-bar title, a large
 * title in the content, three module headers with a subtitle, a left title
 * beside a back chevron, an uppercase title between outlined circles, and a
 * back button floating over a photo. They are now three variants of this one:
 *
 * - `default`: a 56 dp bar on the card surface with a hairline under it. The
 *   back button, the title in the centre (with an optional `subtitle` under
 *   it) and up to two `actions` on the right. A title too long to centre takes
 *   the room between the buttons, and a second line if it needs one, rather
 *   than an ellipsis.
 * - `large`: for a top-level screen, such as a tab or a step of sign-in. The
 *   title is large and left-aligned on the page's own background, and there is
 *   one title per screen (VI-041).
 * - `subtitle`, on either: the module or the item's kind, under the title.
 *
 * `transparent` lays the header over a photo, a map or a viewer: it floats over
 * the content, carries only its buttons, and draws them on a card-coloured
 * disc so they read on any image.
 *
 * **The header owns the top inset.** It pads the status bar itself, from the
 * safe-area provider's insets, so a screen that forgets its `SafeAreaView` can
 * no longer draw its header under the clock (VI-055), and the inset is right on
 * the first frame (VI-062). The status bar takes the header's colour rather
 * than the page's. A `SafeAreaView` that holds a header therefore leaves `top`
 * out of its `edges` (`headers.test.ts`).
 *
 * Actions are icons, drawn by `IconButton` at 48 dp with a 24 px icon. One word
 * action (`textAction`, such as "Save draft" or "Skip") is a `neutral` `Button`:
 * a muted pill with an ink label. Neither is ever amber: amber is the screen's
 * one primary action (OD-2).
 */

/** An icon action on the right of a header. */
export interface HeaderAction {
  icon: IconName;
  /** What it does, for a screen reader. Required: the icon is all there is on screen. */
  label: string;
  onPress: () => void;
  /** A toggle that is on, such as a saved course: the selected-chip treatment (OD-7). */
  selected?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

/** A one-word action on the right of a header: "Save draft", "Skip", "Cancel". */
export interface HeaderTextAction {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  isLoading?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

export type ScreenHeaderVariant = 'default' | 'large';

export interface ScreenHeaderProps {
  title?: string;
  /** A second line: the module, or the kind of thing the screen shows. */
  subtitle?: string;
  variant?: ScreenHeaderVariant;
  showBack?: boolean;
  onBack?: () => void;
  /** `close` for a screen that is dismissed rather than left: an ✕, said as "Close". */
  backIcon?: 'back' | 'close';
  /** Up to two icon actions. */
  actions?: HeaderAction[];
  textAction?: HeaderTextAction;
  /** Over a photo, a map or a viewer: no fill, no title, buttons on a disc. */
  transparent?: boolean;
  testID?: string;
}

/** `IconButton` at `lg`: the 48 dp touch target, with a 24 px icon. */
const BUTTON = 48;
const MAX_ACTIONS = 2;
/** The title slot's own padding on each side (`px-2`). */
const TITLE_PAD = 8;
const NO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

export function ScreenHeader({
  title,
  subtitle,
  variant = 'default',
  showBack = true,
  onBack,
  backIcon = 'back',
  actions,
  textAction,
  transparent = false,
  testID,
}: ScreenHeaderProps) {
  // The context rather than `useSafeAreaInsets()`, which throws without a
  // provider: a screen rendered on its own, as many tests do, gets no inset
  // instead of an error. The app always has the provider.
  const insets = React.useContext(SafeAreaInsetsContext) ?? NO_INSETS;
  const [textWidth, setTextWidth] = React.useState(0);

  // The title's room, measured on the device. A title is centred on the screen
  // while it fits between two equal sides. One that does not, such as "What are
  // you listing?" beside "Save & exit" at 360 dp, or "Charitable Causes" beside
  // "Raise a cause" at 411 dp, was cut to an ellipsis (Wave 5 finding 62). It now
  // takes the room between the buttons instead, and a second line if it needs
  // one. A title that fills its centred slot is one that was cut there; the
  // choice is kept for that title, so a wizard's next step starts centred again.
  const slotWidth = React.useRef(0);
  const titleLaidOut = React.useRef<{ title: string; width: number } | null>(null);
  const [uncentredTitle, setUncentredTitle] = React.useState<string | null>(null);
  const between = Boolean(title) && uncentredTitle === title;

  // Called from the two layout callbacks, whichever comes last. A measurement of
  // an earlier title never decides for this one.
  const checkTitleRoom = (heading: string) => {
    const laidOut = titleLaidOut.current;
    if (slotWidth.current <= 0 || laidOut?.title !== heading) return;
    if (laidOut.width >= slotWidth.current - TITLE_PAD * 2 - 0.5) setUncentredTitle(heading);
  };

  if (__DEV__ && actions && actions.length > MAX_ACTIONS) {
    console.warn(`ScreenHeader: ${actions.length} actions given, ${MAX_ACTIONS} drawn. Move the rest into the screen.`);
  }
  const shown = (actions ?? []).slice(0, MAX_ACTIONS);
  const buttonVariant = transparent ? 'outline' : 'ghost';
  const isLarge = variant === 'large' && !transparent;

  const back = showBack ? (
    <IconButton
      icon={backIcon === 'close' ? 'close' : 'arrow-back'}
      label={backIcon === 'close' ? 'Close' : 'Go back'}
      size="lg"
      variant={buttonVariant}
      onPress={onBack ?? (() => backOr())}
    />
  ) : null;

  const hasRight = shown.length > 0 || Boolean(textAction);
  const right = hasRight ? (
    <View
      className="flex-row items-center"
      onLayout={textAction ? (e: LayoutChangeEvent) => setTextWidth(e.nativeEvent.layout.width) : undefined}
    >
      {shown.map((action) => (
        <IconButton
          key={action.label}
          icon={action.icon}
          label={action.label}
          size="lg"
          variant={buttonVariant}
          selected={action.selected}
          disabled={action.disabled}
          accessibilityHint={action.accessibilityHint}
          testID={action.testID}
          onPress={action.onPress}
        />
      ))}
      {textAction ? (
        // Neutral, not ghost: a ghost button's label is the link colour, which is
        // amber. And never full width, which is Button's default: in a header it
        // took the whole row and squeezed the title out (seen on the device).
        <Button
          label={textAction.label}
          variant="neutral"
          size="sm"
          fullWidth={false}
          disabled={textAction.disabled}
          isLoading={textAction.isLoading}
          accessibilityLabel={textAction.accessibilityLabel}
          accessibilityHint={textAction.accessibilityHint}
          testID={textAction.testID}
          onPress={textAction.onPress}
        />
      ) : null}
    </View>
  ) : null;

  if (isLarge) {
    return (
      <View testID={testID} style={{ paddingTop: insets.top }}>
        {/* With a back button, the buttons get the bar and the title sits under
            it. Without one, the actions sit beside the title. */}
        {showBack ? (
          <View className="min-h-14 flex-row items-center justify-between px-2">
            {back}
            {right}
          </View>
        ) : null}
        <View className={`flex-row items-center pl-5 ${showBack ? 'pb-3' : 'pt-3 pb-3'} ${hasRight && !showBack ? 'pr-2' : 'pr-5'}`}>
          <View className="flex-1">
            {title ? (
              <Text accessibilityRole="header" className="text-display-lg font-bold text-content-primary">
                {title}
              </Text>
            ) : null}
            {subtitle ? <Text className="text-body-md text-content-secondary mt-1">{subtitle}</Text> : null}
          </View>
          {showBack ? null : right}
        </View>
      </View>
    );
  }

  // Both sides take the wider one's width, so the title is centred on the
  // screen rather than between two buttons of different widths: unless that
  // cuts the title, when each side keeps only its own (`between`, above).
  const leftWidth = back ? BUTTON : 0;
  // The measured row holds any icons as well, so it stands in for their count
  // rather than adding to it. Until it is measured, the icons alone.
  const rightWidth = Math.max(shown.length * BUTTON, textAction ? textWidth : 0);
  const side = Math.max(leftWidth, rightWidth);
  const heading = !transparent && title ? title : null;
  const measuring = heading !== null && !between;

  return (
    <View
      testID={testID}
      style={[
        { paddingTop: insets.top },
        transparent ? styles.floating : styles.bar,
      ]}
      className={transparent ? undefined : 'bg-surface-card border-subtle'}
      pointerEvents={transparent ? 'box-none' : 'auto'}
    >
      <View className="min-h-14 flex-row items-center px-2" pointerEvents="box-none">
        <View style={{ minWidth: between ? leftWidth : side }} className="flex-row items-center justify-start">
          {back}
        </View>
        <View
          className="flex-1 items-center px-2"
          pointerEvents="none"
          onLayout={
            measuring && heading
              ? (e: LayoutChangeEvent) => {
                  slotWidth.current = e.nativeEvent.layout.width;
                  checkTitleRoom(heading);
                }
              : undefined
          }
        >
          {heading ? (
            <Text
              accessibilityRole="header"
              numberOfLines={between ? 2 : 1}
              onLayout={
                measuring
                  ? (e: LayoutChangeEvent) => {
                      titleLaidOut.current = { title: heading, width: e.nativeEvent.layout.width };
                      checkTitleRoom(heading);
                    }
                  : undefined
              }
              className="text-heading-md font-semibold text-content-primary text-center"
            >
              {heading}
            </Text>
          ) : null}
          {/* Two lines: centred between the buttons, a module's sentence did not
              fit one on a phone, and the bar grows rather than cut it. */}
          {!transparent && subtitle ? (
            <Text numberOfLines={2} className="text-body-sm text-content-secondary text-center">
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View style={{ minWidth: between ? rightWidth : side }} className="flex-row items-center justify-end">
          {right}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
  floating: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 },
});
