// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — what a member sees when something fails to draw
//
// ── The defect ───────────────────────────────────────────────────────────────
//
// The app had no error boundary. When a render throws and nothing catches it,
// React unmounts the whole tree, so one screen's bad value blanked the app: no
// header, no tab bar, no way back but closing it. The Android UAT navigation
// audit (27 Aug 2026) called a boundary its highest-value fix, and the held-reads
// audit (7 Dec) met the blank app for real when the payment detail screen threw.
//
// ── The fix: two boundaries, both Expo Router's own ─────────────────────────
//
// - **Every screen fails alone.** The root layout sets
//   `unstable_settings.screenErrorBoundary`. Expo Router then wraps each route
//   beneath it (routes only, not layouts) in its own boundary, inside the
//   navigator and the providers. The tab bar, the offline bar and the theme stay,
//   and the member can go back. `ScreenErrorFallback`.
// - **Anything else fails as one.** The root layout also exports
//   `ErrorBoundary`, which wraps the root layout itself: its providers, the
//   startup prompts, and every nested layout. That fallback draws outside every
//   provider, so it uses nothing that needs one. `EmptyState`, `Button` and
//   `Icon` read colours through `useSchemeColours`, which falls back to the
//   system scheme when there is no theme provider. `AppErrorFallback`.
//
// A boundary sees render errors only. A throw in a press handler, or after an
// await, is still that handler's to catch.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect } from 'react';
import { View } from 'react-native';
import { router, useCanGoBack, type ErrorBoundaryProps } from 'expo-router';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/EmptyState';

/**
 * One line in the log per failure. A release build sends `console.error` to
 * logcat, so the device's log names what failed even though the member sees only
 * the fallback.
 */
function useLogFailure(what: 'A screen' | 'The app', error: Error) {
  useEffect(() => {
    console.error(`[ErrorBoundary] ${what} failed to draw:`, error);
  }, [what, error]);
}

/** A screen that failed to draw, drawn in its place. Everything around it stays. */
export function ScreenErrorFallback({ error, retry }: ErrorBoundaryProps) {
  useLogFailure('A screen', error);
  // A screen opened straight from a link has nothing behind it. Asked of the
  // hook, not of `router.canGoBack()`: the imperative router throws until the
  // app's first render has finished, and a screen that fails at launch fails
  // during exactly that render. The presses below come later, so `router` is
  // safe there.
  const canGoBack = useCanGoBack();

  return (
    <View className="flex-1 bg-surface-background">
      <EmptyState
        layout="screen"
        alert
        icon="warning-outline"
        title="This screen stopped working"
        message={
          canGoBack
            ? 'Something went wrong while showing it. Try again, or go back.'
            : 'Something went wrong while showing it. Try again, or go to the home screen.'
        }
        actions={[
          { label: 'Try again', primary: true, onPress: () => void retry(), testID: 'screen-error-retry' },
          canGoBack
            ? { label: 'Go back', onPress: () => router.back(), testID: 'screen-error-back' }
            : { label: 'Go to the home screen', onPress: () => router.replace('/(tabs)'), testID: 'screen-error-home' },
        ]}
        testID="screen-error-fallback"
      />
    </View>
  );
}

/**
 * The whole app, when something outside any one screen failed to draw. Drawn
 * with no provider above it, so the safe area comes from the window's metrics at
 * launch rather than from `SafeAreaProvider`.
 */
export function AppErrorFallback({ error, retry }: ErrorBoundaryProps) {
  useLogFailure('The app', error);
  const insets = initialWindowMetrics?.insets;

  return (
    <View
      className="flex-1 bg-surface-background"
      style={{ paddingTop: insets?.top ?? 0, paddingBottom: insets?.bottom ?? 0 }}
    >
      <EmptyState
        layout="screen"
        alert
        icon="warning-outline"
        title="Diaspora stopped working"
        message="Something went wrong that the app could not recover from on its own. Try again. If it keeps happening, close Diaspora and open it again."
        actions={[{ label: 'Try again', primary: true, onPress: () => void retry(), testID: 'app-error-retry' }]}
        testID="app-error-fallback"
      />
    </View>
  );
}
