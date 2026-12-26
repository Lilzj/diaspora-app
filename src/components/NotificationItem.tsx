import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated, useWindowDimensions } from 'react-native';
import { useRecyclingState } from '@shopify/flash-list';
/**
 * `ReanimatedSwipeable`, not `Swipeable`.
 *
 * Until 16 Nov 2026 this imported `react-native-gesture-handler/Swipeable` —
 * the class component built on React Native's `Animated`. **Version 3 removed
 * it.** 3.5.0 publishes no `Swipeable` entry point and its root `index.d.ts`
 * exports nothing of that name, so the old import becomes
 * `TS2307: Cannot find module` the moment the major lands, and there is no
 * equivalent to rename it to.
 *
 * `ReanimatedSwipeable` is published by **both** 2.32.0 and 3.5.0 at this same
 * subpath, which is the only reason this change can sit on `master` ahead of
 * the bump instead of riding on the Dependabot branch. The props used below —
 * `ref`, `renderRightActions`, `friction`, `rightThreshold`, `children` — are
 * declared identically in both. The ones 3.x renamed
 * (`dragOffsetFromLeftEdge` → `dragOffsetFromLeft`,
 * `simultaneousWithExternalGesture` → `simultaneousWith`) are not used here.
 *
 * What does differ from the removed component is the callback contract:
 * `renderRightActions` is handed Reanimated `SharedValue`s rather than
 * `Animated.AnimatedInterpolation`s, and the ref is a `SwipeableMethods`
 * object rather than a class instance. React Native's `Animated` is still
 * imported above, because the unrelated "peek" animation below uses it.
 */
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { relativeTime } from '@/components/community-social';
import { useTheme } from '@/design-system';
import { fixedColours } from '@/design-system/tokens';
import { useScreenGutter } from '@/components/layout/gutter';
import { Icon, type IconName } from './Icon';

interface NotificationItemProps {
  /** The notification drawn, so a recycled row knows it has been handed another. */
  id: string;
  title: string;
  body: string;
  category: string;
  isRead: boolean;
  /**
   * When it arrived, as an ISO timestamp.
   *
   * **Formatted here, not by the caller.** Until 12 Sep 2026 this was printed
   * raw, so every row of the inbox read
   * `2026-09-12T11:17:39.610416+00:00`. It went unnoticed because the screen
   * used to read a fixture store that handed it a pre-formatted "2h ago"; the
   * day the inbox was wired to the real route, the shape changed underneath and
   * nothing typechecked differently, because both are strings.
   */
  createdAt: string;
  onPress?: () => void;
  onDelete?: () => void;
  shouldPeek?: boolean;
  /**
   * Whether this row says it can be swiped. The inbox teaches the gesture once, on its
   * first row: "⇠ Swipe" on every row repeated itself down the list (visual audit VI-067).
   */
  showSwipeHint?: boolean;
}

const categoryIcons: Record<string, IconName> = {
  Review: 'star',
  Verification: 'checkmark-circle',
  Listing: 'clipboard-outline',
  Announcement: 'megaphone-outline',
  AccountAlert: 'lock-closed-outline',
  Promotion: 'gift-outline',
};

/**
 * The lines of a message a row shows. The owner chose two (26 Dec 2026) over showing nearly every
 * message whole: the list stays short, and "Show more" opens the rest. Until then nothing did.
 */
const LINES = 2;

/** What stands beside the words in a row: the icon's disc, the unread dot and the gaps between them. */
const BESIDE_THE_WORDS = 80;

/** How wide a character of a message is on average, at the ordinary text size. */
const CHARACTER_WIDTH = 6.3;

/**
 * Whether a row cuts this message, and so has a "Show more".
 *
 * Counted, because a phone does not say: of a text it has cut, it reports only the lines it shows.
 * A message one line longer than the cut is shown whole, since the button is taller than that line.
 * That spare line also covers a count that is a little off: measured in Android's font over every
 * message the platform sends, 320 to 720 dp wide and with text up to 3 times, each button had more
 * to show.
 */
function isLong(body: string, lineLength: number): boolean {
  const lines = body
    .split('\n')
    .reduce((sum, paragraph) => sum + Math.max(1, Math.ceil(paragraph.length / lineLength)), 0);
  return lines > LINES + 1;
}

/**
 * The right-hand action, as a component rather than inline JSX.
 *
 * `renderRightActions` is a render *callback*, run by the swipeable only when
 * there is something to reveal, so a hook called inside it would be a
 * conditional hook. `useAnimatedStyle` has to sit at the top of a component of
 * its own, and that is the only reason this is split out.
 *
 * The curve is the one it replaces — scale 0 at rest, 1 by 80px of drag,
 * clamped — but it is computed on the UI thread, because `translation` is a
 * `SharedValue` and a `SharedValue` has no `.interpolate`.
 */
function DeleteAction({
  translation,
  onPress,
}: {
  translation: SharedValue<number>;
  onPress: () => void;
}) {
  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(translation.value, [-80, 0], [1, 0], Extrapolation.CLAMP) },
    ],
  }));

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      className="bg-red-500 justify-center items-center w-20 h-full flex-row"
    >
      <Reanimated.View style={[{ alignItems: 'center' }, iconStyle]}>
        <Icon name="trash-outline" size="xs" color={fixedColours.white} />
        <Text className="text-[11px] font-bold text-white mt-1">
          Delete
        </Text>
      </Reanimated.View>
    </TouchableOpacity>
  );
}

export function NotificationItem({
  id,
  title,
  body,
  category,
  isRead,
  createdAt,
  onPress,
  onDelete,
  shouldPeek = false,
  showSwipeHint = false,
}: NotificationItemProps) {
  const { tokens } = useTheme();
  const peekAnim = useRef(new Animated.Value(0)).current;
  const swipeableRef = useRef<SwipeableMethods>(null);
  // The row spans the inbox; its content sits on the screen gutter.
  const gutter = useScreenGutter();
  const { width, fontScale } = useWindowDimensions();
  const lineLength = Math.floor((width - 2 * gutter - BESIDE_THE_WORDS) / (CHARACTER_WIDTH * fontScale));
  const hasMore = isLong(body, lineLength);
  // The message's, not the row's: the next notification the row is handed starts closed.
  const [isOpen, setOpen] = useRecyclingState(false, [id]);
  const when = relativeTime(createdAt);

  // ── A recycled row arrives closed ───────────────────────────────────────
  //
  // The inbox is a FlashList (FARCH-004, 27 Nov 2026), which hands this
  // component the next notification as one scrolls out of view instead of
  // mounting a fresh row. A row swiped open, or caught mid-peek, would carry
  // that into the notification it is handed, with Delete showing on a
  // notification nobody swiped. Before paint, so it is never drawn open.
  useLayoutEffect(() => {
    swipeableRef.current?.reset();
    peekAnim.stopAnimation();
    peekAnim.setValue(0);
    // A ref-held Animated.Value, left out for the reason given on the peek below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (shouldPeek) {
      // Perform a small sequence to draw attention: slide left slightly, hold, slide back
      Animated.sequence([
        Animated.delay(600),
        Animated.timing(peekAnim, {
          toValue: -40,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.delay(500),
        Animated.timing(peekAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
    // A ref-held Animated.Value. It cannot be named here: a dependency array is
    // evaluated during render and `react-hooks/refs` forbids reading a ref during
    // render, so naming it trades this rule for that one. It never changes
    // identity, so nothing is lost by leaving it out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldPeek, id]);

  const renderRightActions = (
    _progress: SharedValue<number>,
    translation: SharedValue<number>
  ) => (
    <DeleteAction
      translation={translation}
      onPress={() => {
        swipeableRef.current?.close();
        if (onDelete) onDelete();
      }}
    />
  );

  const itemContent = (
    <Animated.View style={{ transform: [{ translateX: peekAnim }] }}>
      {/* The line under each row is `subtle`, as ListRow's are. It was `faint`, which is
          `surface-muted`'s own value in both schemes, so unread rows had no line between
          them (12 Dec 2026). */}
      <View className={`border-b border-subtle ${!isRead ? 'bg-surface-muted' : 'bg-surface-card'}`}>
        {/* The label is the whole message, open or not, so a screen reader reads it all, and once. */}
        <TouchableOpacity
          onPress={onPress}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${isRead ? '' : 'Unread. '}${title}. ${body} ${when}`}
          className={`flex-row items-start pt-4 ${hasMore ? '' : 'pb-4'}`}
          style={{ paddingHorizontal: gutter }}
        >
          {/* `subtle`, not `surface-muted`: an unread row is filled muted, so a muted
              disc vanished on it and left a bare glyph (12 Dec 2026). `subtle` stands
              off both row fills in both schemes, as EmptyState's disc does. */}
          <View className="w-10 h-10 rounded-full bg-subtle items-center justify-center mr-3 mt-0.5">
            {/* A toned icon follows the scheme; the check-mark glyph it replaces took
                the default black and vanished on the dark disc (visual audit VI-092). */}
            <Icon name={categoryIcons[category] ?? 'notifications-outline'} size="sm" tone="primary" />
          </View>

          <View className="flex-1 mr-1">
            <Text className={`text-sm ${!isRead ? 'font-bold text-content-primary' : 'font-semibold text-content-secondary'}`}>
              {title}
            </Text>
            <Text
              className="text-xs text-content-muted mt-1 leading-relaxed"
              numberOfLines={hasMore && !isOpen ? LINES : undefined}
            >
              {body}
            </Text>
            <Text className="text-[11px] text-content-muted mt-1.5 font-bold uppercase tracking-wider">
              {when}
            </Text>
          </View>

          <View className="flex-row items-center ml-2 self-center h-full">
            {/* Unread is the app's badge colour, as on the bell and the Messages tab. The dot
                was amber, a warm mark on every unread row with the bell beside it (VI-067). */}
            {!isRead && (
              <View style={{ backgroundColor: tokens.color.navigation.badge }} className="w-2 h-2 rounded-full mr-2" />
            )}
            {onDelete && showSwipeHint && (
              <Text className="text-content-muted text-xs font-bold mr-1" style={{ fontSize: 11 }}>
                ⇠ Swipe
              </Text>
            )}
          </View>
        </TouchableOpacity>

        {/* Beside the row's own press and not inside it, because VoiceOver takes a pressable for one
            thing and never reaches a button in it. The whole strip answers, as high as a finger: a
            press that just missed would open the notification's page. */}
        {hasMore && (
          <TouchableOpacity
            onPress={() => setOpen((open) => !open)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={{ expanded: isOpen }}
            className="min-h-11 justify-center pb-1"
            style={{ paddingHorizontal: gutter }}
          >
            {/* Under the words: past the disc and its margin. */}
            <Text className="ml-[52px] text-xs font-bold text-content-secondary">
              {isOpen ? 'Show less' : 'Show more'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );

  if (onDelete) {
    return (
      <ReanimatedSwipeable
        ref={swipeableRef}
        renderRightActions={renderRightActions}
        friction={2}
        rightThreshold={30}
      >
        {itemContent}
      </ReanimatedSwipeable>
    );
  }

  return itemContent;
}
