import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from 'expo-router';

/**
 * A screen's own status-bar style, applied only while that screen is in front.
 *
 * React Native keeps every mounted `StatusBar` in a stack, and the one mounted
 * last wins. A stack navigator keeps the screen underneath mounted, so a plain
 * `<StatusBar style="light" />` on Welcome stayed in force on Register and
 * Forgot password: white icons on a white page (visual audit, 8 Dec 2026). The
 * guide reader's sepia style likewise stayed on whatever was opened from it.
 *
 * Rendered only while its screen is focused, the bar goes back to the root
 * layout's `auto` the moment another screen is in front, and the screen takes
 * it again on Back. The root layout's bar is the only plain one;
 * `focused-status-bar.test.tsx` holds every other screen to this component.
 */
export function FocusedStatusBar({ style }: { style: 'light' | 'dark' | 'auto' }) {
  return useIsFocused() ? <StatusBar style={style} /> : null;
}
