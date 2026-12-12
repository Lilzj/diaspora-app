// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — the modal primitives
//
// The application had 48 hand-rolled `<Modal>` instances across 41 files. An
// audit of them found:
//
//   * eight different backdrop values — `bg-black/30`, `/40`, `/45`, `/50`,
//     `/60`, and `rgba(0,0,0,·)` at 0.1, 0.35 and 0.4;
//   * two dismissal behaviours, three modals with no Android back handling at
//     all, which trapped anyone navigating with the back gesture;
//   * no `statusBarTranslucent` anywhere, so on Android a full-height sheet
//     left a pale strip under the status bar;
//   * 17 of 41 respected the bottom safe area, so a sheet's last control could
//     sit under the home indicator;
//   * 6 of 41 handled the keyboard, though many contain a text field;
//   * none marked itself as a modal to assistive technology, so a screen
//     reader could wander into the screen behind the sheet.
//
// These components decide all of that once. `Sheet` is the bottom-anchored
// form (35 of the 48 were this); `Dialog` is the centred confirmation (13 were).
// `ModalScreen` is the full-screen page a few flows need. Those had been raw
// `Modal`s with `presentationStyle="pageSheet"`, which is iOS-only, so on
// Android each was a full-screen modal with a header of its own.
//
// Visual audit, Wave 2 (VI-023): 31 raw `Modal`s were still left, with ten scrim
// values between them. Every overlay now comes through here: one scrim (the
// `scrim` token), one grab handle, one header with one close button.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StatusBarStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/design-system';
import { IconButton } from '@/components/IconButton';
import { useScreenGutter } from '@/components/layout/gutter';

interface OverlayBaseProps {
  visible: boolean;
  /**
   * Required, not optional. This is what the Android hardware back button
   * calls; the modals that omitted it could not be dismissed with a back
   * gesture at all.
   */
  onClose: () => void;
  title?: string;
  /** Shown under the title. */
  subtitle?: string;
  children: React.ReactNode;
  /** Pinned below the scrolling body — the place for the confirm/cancel row. */
  footer?: React.ReactNode;
  /** Set false for a destructive confirmation that must be answered. */
  dismissOnBackdropPress?: boolean;
  /**
   * Set false when the body brings its own scrolling container — a `FlatList`
   * inside the sheet's `ScrollView` is a nested-scroll conflict, and the inner
   * list stops receiving the gesture.
   */
  scrollable?: boolean;
  testID?: string;
}

/**
 * The status bar of the window a modal opens, on Android.
 *
 * Every `Modal` opens a window of its own, and React Native copies the
 * activity's status-bar style onto it as it opens. On Android 12 to 14 that
 * copy reads the wrong flag. React Native sets the style through
 * `WindowInsetsController.setSystemBarsAppearance`, but reads it back through
 * androidx.core, whose `isAppearanceLightStatusBars` on API 30–34 returns the
 * legacy `SYSTEM_UI_FLAG_LIGHT_STATUS_BAR`, a flag React Native never sets. The
 * read was always false, so every modal window got white icons, invisible on
 * the light full-screen pages (Raise a cause, the payment page). Measured on
 * API 34, 9 Dec 2026: the activity window at `apr=LIGHT_STATUS_BARS`, every
 * modal window at `apr=LIGHT_NAVIGATION_BARS` alone.
 *
 * The copy runs before the window first draws, so nothing set in advance
 * survives it; a theme default was tried and was overwritten. A style sent
 * after the window is shown does reach it, because React Native applies each
 * style it is sent to the activity and to every open modal window. So on
 * `onShow` this pushes an entry onto React Native's status-bar stack, and pops
 * it when the modal closes or goes away with its screen.
 *
 * The style is for what lies under the icons. A sheet or dialog is seen
 * through its scrim, which is dark in both schemes, so its icons are light:
 * over the light scheme's scrim, dark icons measured 2.4:1 against it and
 * white ones about 5.7:1. A full-screen page covers the screen with its own
 * background, so its icons follow the scheme.
 */
function useModalStatusBar(visible: boolean, barStyle: StatusBarStyle): () => void {
  const entry = useRef<ReturnType<typeof StatusBar.pushStackEntry> | null>(null);
  const isVisible = useRef(visible);

  const release = useCallback(() => {
    if (!entry.current) return;
    StatusBar.popStackEntry(entry.current);
    entry.current = null;
  }, []);

  useEffect(() => {
    isVisible.current = visible;
    if (!visible) release();
  }, [visible, release]);

  useEffect(() => release, [release]);

  // The scheme changed while the page was open.
  useEffect(() => {
    if (entry.current) entry.current = StatusBar.replaceStackEntry(entry.current, { barStyle });
  }, [barStyle]);

  return useCallback(() => {
    // A show that arrives after the modal was closed must not leave an entry behind.
    if (Platform.OS !== 'android' || !isVisible.current) return;
    release();
    entry.current = StatusBar.pushStackEntry({ barStyle });
  }, [barStyle, release]);
}

/** Shared backdrop. One value, from the token set, for every overlay. */
function Backdrop({
  onPress,
  dismissable,
}: {
  onPress: () => void;
  dismissable: boolean;
}) {
  const { tokens } = useTheme();
  const style = [StyleSheet.absoluteFill, { backgroundColor: tokens.color.scrim }];

  // A non-dismissable scrim is a plain View, not a Pressable with no handler:
  // an inert Pressable still swallows the touch and still reads as an
  // interactive element to assistive technology.
  if (!dismissable) {
    return <View testID="overlay-backdrop" style={style} importantForAccessibility="no" />;
  }

  return (
    <Pressable
      testID="overlay-backdrop"
      style={style}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Close"
    />
  );
}

function OverlayHeader({
  title,
  subtitle,
  onClose,
}: {
  title?: string;
  subtitle?: string;
  onClose: () => void;
}) {
  const { tokens } = useTheme();
  if (!title && !subtitle) return null;

  return (
    <View className="flex-row items-start justify-between mb-4">
      <View className="flex-1 pr-3">
        {!!title && (
          <Text
            accessibilityRole="header"
            style={{ color: tokens.color.text.primary }}
            className="text-xl font-bold tracking-tight"
          >
            {title}
          </Text>
        )}
        {!!subtitle && (
          <Text
            style={{ color: tokens.color.text.secondary }}
            className="text-xs font-semibold leading-relaxed mt-1"
          >
            {subtitle}
          </Text>
        )}
      </View>
      {/* 44pt to touch: the close control was often a bare glyph smaller than a fingertip. */}
      <IconButton testID="overlay-close" icon="close" label="Close" onPress={onClose} className="-mr-2" />
    </View>
  );
}

/**
 * A bottom-anchored sheet.
 *
 * Reserves the bottom safe area, lifts above the keyboard, and caps its height
 * so a long body scrolls inside the sheet rather than pushing its footer off
 * the screen.
 */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  dismissOnBackdropPress = true,
  scrollable = true,
  height,
  testID,
}: OverlayBaseProps & {
  /** Fixed height, e.g. `'80%'`, for a sheet whose body is a list. */
  height?: number | `${number}%`;
}) {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const onShow = useModalStatusBar(visible, 'light-content');

  // Pixels, not percentages (13 Oct 2026). The sheet's parent is a
  // KeyboardAvoidingView that only wraps its content, so "85%" had no height
  // to be a percentage of; on Android it resolved against the wrong box and the
  // sheet stopped about 300 px short of the bottom, leaving the dimmed tab bar
  // showing beneath it. Measured on an emulator: window 2400, sheet bottom 2094.
  const toPixels = (value: number | `${number}%` | undefined) =>
    typeof value === 'string' ? (windowHeight * parseFloat(value)) / 100 : value;

  // While the keyboard is up, the sheet is lifted by its height, so a sheet
  // still 85% of the window ran off the top: its own controls slid under the
  // status bar. It may only be as tall as the room left above the keyboard.
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (event) =>
      setKeyboardHeight(event.endCoordinates.height),
    );
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  const maxSheetHeight = Math.min(
    windowHeight * 0.85,
    windowHeight - keyboardHeight - insets.top - tokens.spacing[4],
  );
  const sheetHeight = (() => {
    const wanted = toPixels(height);
    return wanted === undefined ? undefined : Math.min(wanted, maxSheetHeight);
  })();

  const body = (
    <>
      <OverlayHeader title={title} subtitle={subtitle} onClose={onClose} />
      {children}
    </>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={onShow}
      // Both edges, and the second was missing.
      //
      // `statusBarTranslucent` extends the backdrop under the status bar;
      // without it the scrim stops short and leaves a pale band above the
      // dimmed screen. That was fixed. `navigationBarTranslucent` is the same
      // fault at the other end and was not: the modal window stopped above the
      // Android navigation bar, so every sheet floated with a strip of dimmed
      // app between it and the bottom of the screen. Reported on the location
      // picker, the language picker and the badge sheet — which is to say, on
      // every sheet in the app, because they all come through here.
      //
      // `SHEET_MODAL_PROPS` in `layout/bottom-inset` has carried both flags as
      // the canonical set the whole time. This is the primitive that should
      // have been using it.
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View className="flex-1 justify-end">
        <Backdrop onPress={onClose} dismissable={dismissOnBackdropPress} />

        <KeyboardAvoidingView
          // `padding` on both platforms. The usual advice — leave this unset on
          // Android and let the window resize — is wrong for this app: it
          // targets SDK 36, and Android 15+ stops honouring `adjustResize`
          // under enforced edge-to-edge, so the window never resizes and the
          // sheet's own fields end up behind the keyboard. Measured on device
          // (F-033).
          behavior="padding"
          className="w-full"
        >
          <View
            testID={testID}
            // Holds a screen reader inside the sheet. Without it the reader
            // walks straight through onto the screen behind the scrim.
            accessibilityViewIsModal
            style={{
              backgroundColor: tokens.color.surface.elevated,
              maxHeight: maxSheetHeight,
              height: sheetHeight,
              // The home indicator sits over the sheet's last control unless
              // the sheet reserves its own bottom inset.
              paddingBottom: insets.bottom,
            }}
            className="rounded-t-3xl w-full"
          >
            {/* One grab handle on every sheet. Decorative: a sheet closes from its
                header, its scrim or Back, so a screen reader is not sent to it. */}
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="self-center w-9 h-1 rounded-full bg-line mt-3"
            />
            {scrollable ? (
              <ScrollView
                contentContainerStyle={{ padding: tokens.spacing[6] }}
                keyboardShouldPersistTaps="handled"
              >
                {body}
              </ScrollView>
            ) : (
              <View style={{ flex: 1, padding: tokens.spacing[6] }}>{body}</View>
            )}

            {footer ? (
              <View
                style={{
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: tokens.color.border.default,
                  paddingHorizontal: tokens.spacing[6],
                  paddingTop: tokens.spacing[4],
                  paddingBottom: tokens.spacing[4],
                }}
              >
                {footer}
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

/**
 * A centred dialog, for a confirmation or a short message.
 *
 * Use `Sheet` for anything with more than a couple of controls — a dialog that
 * grows tall enough to scroll should have been a sheet.
 */
export function Dialog({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  dismissOnBackdropPress = true,
  scrollable = true,
  testID,
}: OverlayBaseProps) {
  const { tokens } = useTheme();
  const onShow = useModalStatusBar(visible, 'light-content');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={onShow}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View className="flex-1 items-center justify-center px-6">
        <Backdrop onPress={onClose} dismissable={dismissOnBackdropPress} />

        <View
          testID={testID}
          accessibilityViewIsModal
          style={{
            backgroundColor: tokens.color.surface.elevated,
            borderRadius: tokens.radius['2xl'],
            padding: tokens.spacing[6],
            maxHeight: '80%',
            ...tokens.shadow.floating,
          }}
          // A dialog does not stretch across a tablet.
          className="w-full max-w-[420px]"
        >
          <OverlayHeader title={title} subtitle={subtitle} onClose={onClose} />
          {/* A body with its own list (a year picker) must not sit inside a ScrollView:
              nested virtualised lists fight over the gesture. It may shrink instead, so
              the list scrolls within the dialog's height cap. */}
          {scrollable ? (
            <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
          ) : (
            <View style={{ flexShrink: 1 }}>{children}</View>
          )}
          {footer ? <View style={{ marginTop: tokens.spacing[4] }}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

/**
 * A full-screen page that slides up over the screen: a form or a detail that
 * needs the whole height, such as raising a cause or paying.
 *
 * It reserves both safe areas, draws one header with one close button, and lifts
 * its body above the keyboard. `closeDisabled` refuses Back and disables the
 * close button while something is in flight; the payment flow needs that,
 * because a member who closed the page mid-payment had no way back to the
 * outcome.
 */
export function ModalScreen({
  visible,
  onClose,
  title,
  children,
  footer,
  closeDisabled = false,
  scrollable = true,
  testID,
}: Omit<OverlayBaseProps, 'title' | 'subtitle' | 'dismissOnBackdropPress'> & {
  /** Required: a full-screen page always says what it is. */
  title: string;
  /** Refuse Back and disable the close button, e.g. while a payment is sent. */
  closeDisabled?: boolean;
}) {
  const { tokens, colorScheme } = useTheme();
  const insets = useSafeAreaInsets();
  const close = closeDisabled ? () => undefined : onClose;
  // The screen gutter, as every screen has it, so a full-screen page lines up with the one under it.
  const gutter = useScreenGutter();
  const onShow = useModalStatusBar(visible, colorScheme === 'dark' ? 'light-content' : 'dark-content');

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={close}
      onShow={onShow}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View
        testID={testID}
        accessibilityViewIsModal
        style={{ flex: 1, backgroundColor: tokens.color.surface.background, paddingTop: insets.top }}
      >
        <View
          style={{ borderBottomColor: tokens.color.border.default, paddingLeft: gutter, paddingRight: gutter - 8 }}
          className="flex-row items-center justify-between py-2 border-b"
        >
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={{ color: tokens.color.text.primary }}
            className="flex-1 text-lg font-bold pr-3"
          >
            {title}
          </Text>
          <IconButton testID="overlay-close" icon="close" label="Close" onPress={close} disabled={closeDisabled} />
        </View>

        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {scrollable ? (
            <ScrollView
              contentContainerStyle={{ padding: gutter, paddingBottom: footer ? gutter : insets.bottom + gutter }}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View style={{ flex: 1 }}>{children}</View>
          )}

          {footer ? (
            <View
              style={{
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: tokens.color.border.default,
                paddingHorizontal: gutter,
                paddingTop: tokens.spacing[4],
                paddingBottom: insets.bottom + tokens.spacing[4],
              }}
            >
              {footer}
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
