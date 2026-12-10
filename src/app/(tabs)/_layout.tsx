import React from 'react';
import { View, Text } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TourSpotlight } from '@/components/explore/TourProvider';
import { useConversationStore, selectTotalUnread } from '@/store/conversation';
import { fixedColours, useTheme } from '@/design-system';
import { CountBadge } from '@/components/CountBadge';
import { Icon } from '@/components/Icon';
import {
  NAV_DESTINATIONS,
  NAV_BAR_HEIGHT,
} from '@/components/navigation/destinations';

/** Destinations that own a tab. `create` opens a screen, the rest are roots. */
const TAB_ORDER = ['index', 'discover', 'create', 'messages', 'knowledge', 'profile'] as const;

/** Maps an expo-router screen name to its entry in the shared destination list. */
const destinationFor = (screen: string) =>
  NAV_DESTINATIONS[TAB_ORDER.indexOf(screen as (typeof TAB_ORDER)[number])];

/**
 * Six tabs share the width: 68.5 dp each on a 411 dp phone, 60 dp at 360 dp.
 * "Knowledge" in 12 px bold needs about 63 dp, so with the navigator's own label
 * and item padding it read "Knowled…" even on the reference phone, and
 * "Messages" went too at 360 dp (visual audit VI-089). The label is drawn here
 * instead: one line, the full item width, shrinking to fit only where 12 px
 * does not — so it is 12 px wherever it fits, as before.
 */
const LABEL_STYLE = { fontSize: 12, fontWeight: '700', marginTop: -4, marginBottom: 4 } as const;

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { tokens } = useTheme();
  const nav = tokens.color.navigation;

  const conversations = useConversationStore((s) => s.conversations);
  // The server's count first: it knows about conversations not loaded yet.
  const serverUnread = useConversationStore((s) => s.unreadTotal);
  const totalUnread = serverUnread ?? selectTotalUnread(conversations);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: nav.activeLabel,
        tabBarInactiveTintColor: nav.inactive,
        headerShown: false,
        tabBarLabelStyle: LABEL_STYLE,
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarStyle: {
          borderTopWidth: 1,
          borderTopColor: nav.border,
          height: NAV_BAR_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom || tokens.spacing[2],
          paddingTop: tokens.spacing[2],
          backgroundColor: nav.background,
          shadowColor: fixedColours.black,
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.02,
          shadowRadius: 8,
          elevation: 2,
        },
      }}
    >
      {TAB_ORDER.map((screen) => {
        const dest = destinationFor(screen);
        const isMessages = dest.key === 'messages';

        return (
          <Tabs.Screen
            key={screen}
            name={screen}
            options={{
              title: dest.label,
              tabBarLabel: ({ color }) => (
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[LABEL_STYLE, { color: color as string, textAlign: 'center', alignSelf: 'stretch' }]}
                >
                  {dest.label}
                </Text>
              ),
              tabBarAccessibilityLabel:
                isMessages && totalUnread > 0
                  ? `${dest.label}, ${totalUnread} unread`
                  : dest.label,
              tabBarIcon: ({ color, focused }) => {
                const icon = (
                  <Icon
                    name={focused ? dest.icon : dest.iconOutline}
                    size={dest.iconSize}
                    // `color` is the active/inactive tint resolved by the
                    // navigator, so the icon follows the same tokens. The active
                    // item is one of amber's reserved uses (OD-2).
                    // React Native 0.88 types this `color` as its own internal
                    // ColorValue, which Icon does not accept. The navigator
                    // resolves it from the theme and passes a string.
                    color={focused ? nav.activeIcon : (color as string)}
                  />
                );

                if (isMessages) {
                  return (
                    <View style={{ position: 'relative' }}>
                      {icon}
                      <CountBadge
                        count={totalUnread}
                        size={16}
                        backgroundColor={nav.badge}
                        borderColor={nav.background}
                        textColor={nav.onBadge}
                        style={{ position: 'absolute', top: -4, right: -8 }}
                      />
                    </View>
                  );
                }

                return <TourSpotlight spotlightKey={`${dest.key}_tab`}>{icon}</TourSpotlight>;
              },
            }}
          />
        );
      })}

      {/* Reachable by route but not represented in the tab bar. */}
      <Tabs.Screen name="search" options={{ href: null }} />
      <Tabs.Screen name="post" options={{ href: null }} />
    </Tabs>
  );
}
