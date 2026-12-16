/**
 * A screen's pinned footer, or nothing when it would be empty (16 Dec 2026).
 *
 * `CommunityScreen` takes any `footer` it is given as a reason to pin one: it
 * draws the footer's bar and turns the bottom navigation off, because a submit
 * button and the tab bar would sit on top of each other. A footer written as a
 * `View` whose every child is conditional is still a footer when every
 * condition is false, and the member gets an empty bar where the tab bar was.
 * "Your membership" did that for every active free membership (Wave 5 finding
 * 45). A date with nothing to register for, and a volunteer opportunity with
 * nothing to do, could do the same.
 *
 * Give it the parts in the order they stack. It drops the absent ones and
 * returns null when none is left, so the screen keeps its tab bar.
 * `community-footer-guard.test.tsx` keeps footers from going back to the
 * all-conditional `View`.
 */

import React from 'react';
import { View } from 'react-native';

export function pinnedFooter(...parts: React.ReactNode[]): React.ReactElement | null {
  const present = parts.filter(
    (part) => part !== null && part !== undefined && typeof part !== 'boolean' && part !== ''
  );

  return present.length > 0 ? React.createElement(View, null, ...present) : null;
}
