import { View } from 'react-native';
import { router, useCanGoBack, type Href } from 'expo-router';
import { EmptyState } from '@/components/EmptyState';
import { FocusedStatusBar } from '@/components/layout/FocusedStatusBar';
import { memberRouteDecision, type MemberRouteDecision } from '@/lib/platform/member-route';
import { useAuthStore } from '@/store/auth';

const HOME = 'Go to the home screen';

/** The way off this page that is always there, for whoever is reading it. */
const WAY_OUT: Record<MemberRouteDecision, { label: string; href: Href }> = {
  enter: { label: HOME, href: '/(tabs)' },
  // A held member's home is the gateway. The tabs open to them only once they choose to explore.
  gateway: { label: HOME, href: '/access-gateway' },
  // Home is not open without a session: the root layout would send them on to this screen.
  'sign-in': { label: 'Sign in', href: '/(auth)/login' },
  // The session is still being read. If there turns out to be none, the root layout moves them on.
  wait: { label: HOME, href: '/(tabs)' },
};

/**
 * An address the app has no screen for (22 Dec 2026).
 *
 * Without this file Expo Router draws its own page: "Unmatched Route", the raw address, and a link
 * to a list of every screen in the app. A member got there from an older notice in their inbox,
 * from a link outside the app, or with an app older than the server.
 *
 * It says the same to anyone. The root layout leaves a signed-out person here rather than sending
 * them to sign in, because signing in would not make the address open.
 */
export default function NotFoundScreen() {
  // The hook, not `router.canGoBack()`: opened from a link, this page is part of the app's first
  // render, and the imperative router throws until that has finished.
  const canGoBack = useCanGoBack();
  const wayOut = useAuthStore(
    (state) =>
      WAY_OUT[
        memberRouteDecision({
          status: state.status,
          isAuthenticated: state.isAuthenticated,
          isExploringLimited: state.isExploringLimited,
          accountState: state.user?.accountState,
        })
      ]
  );

  return (
    <View className="flex-1 bg-surface-background">
      <FocusedStatusBar style="auto" />
      <EmptyState
        layout="screen"
        icon="search"
        title="This page is not available"
        message="The link may be out of date, or it may need a newer version of the app."
        actions={[
          canGoBack && { label: 'Go back', onPress: () => router.back(), testID: 'not-found-back' },
          { label: wayOut.label, onPress: () => router.dismissTo(wayOut.href), testID: 'not-found-way-out' },
        ]}
        testID="not-found-page"
      />
    </View>
  );
}
