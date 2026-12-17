/**
 * The app-wide offline notice (VI-086; owner's decision 17 Dec 2026).
 *
 * Wallet and Messages each said when they could not reach Diaspora, but Home
 * showed the feed it had cached and said nothing, so a member could read an old
 * feed as today's. While the connection store (`lib/platform/connectivity.ts`)
 * says the app is offline, a bar at the foot of every screen says so. The
 * screens keep their own messages; this one is for the screens that have none.
 *
 * It sits at the bottom, in the layout rather than over it, so it covers no
 * header, tab bar or pinned button. It takes the bottom safe-area inset itself
 * and gives the screens above it a bottom inset of 0, so nothing pads twice.
 * Native `SafeAreaView`s measure from their own position, and the screen ends
 * at the bar, so they agree. The top was ruled out: a bar there sits under the
 * status bar, whose icon colour each screen sets for itself (Welcome asks for
 * light icons), so some screen would draw its icons on the bar unreadably.
 *
 * Going offline and back never remounts the screens: the content keeps its
 * place in the tree and only the bar comes and goes after it.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/design-system';
import { Icon } from '@/components/Icon';
import { useConnectivityStore } from '@/lib/platform/connectivity';

export const OFFLINE_MESSAGE = 'You’re offline. What you see may be out of date.';

/** The bar. `bottomInset` is the window's, which it pads by in place of the screens above. */
export function OfflineBanner({ bottomInset }: { bottomInset: number }) {
  const { tokens } = useTheme();

  return (
    <View
      testID="offline-banner"
      accessible
      accessibilityRole="alert"
      accessibilityLabel={OFFLINE_MESSAGE}
      // TalkBack reads it out when it appears, wherever focus is.
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: tokens.color.warning.surface,
        borderTopWidth: 1,
        borderTopColor: tokens.color.warning.default,
        paddingTop: 8,
        paddingBottom: 8 + bottomInset,
        paddingHorizontal: 20,
      }}
    >
      <View className="flex-row items-center justify-center">
        <Icon name="cloud-offline-outline" size="xs" tone="warning" />
        <Text
          style={{ color: tokens.color.text.primary }}
          className="text-[13px] font-semibold ml-2 flex-shrink"
          numberOfLines={2}
        >
          {OFFLINE_MESSAGE}
        </Text>
      </View>
    </View>
  );
}

/** Wraps the app: its screens, and below them the bar while offline. */
export function OfflineFrame({ children }: { children: React.ReactNode }) {
  const offline = useConnectivityStore((state) => !state.isOnline);
  const insets = React.useContext(SafeAreaInsetsContext);

  const above = React.useMemo<EdgeInsets | null>(
    () => (insets && offline ? { ...insets, bottom: 0 } : insets),
    [insets, offline]
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <SafeAreaInsetsContext.Provider value={above}>{children}</SafeAreaInsetsContext.Provider>
      </View>
      {offline ? <OfflineBanner bottomInset={insets?.bottom ?? 0} /> : null}
    </View>
  );
}
