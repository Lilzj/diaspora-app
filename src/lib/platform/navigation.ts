// Going back from a screen that may have been opened on its own.
//
// A screen opened from a link (App Link, `diaspora://`, a notification) is the
// only screen in its stack, so `router.back()` has nowhere to go: it does
// nothing, and in development throws "The action 'GO_BACK' was not handled".
// Seen on 5 Oct 2026 on the event page's "Back to Events", which left a member
// on an error screen with no way off it.

import { router, type Href } from 'expo-router';

/**
 * Goes back when there is somewhere to go back to, and to `fallback` otherwise.
 *
 * Home by default: every screen can be opened from a `diaspora://` link, and
 * home is the one place that always exists. A screen with a more useful parent
 * (the event page goes to the events list) passes it.
 */
export function backOr(fallback: Href = '/(tabs)'): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(fallback);
}

/**
 * The last button of a create flow: "Open it", to the new thing's own page, or
 * "Done", back where the member came from when the server sent no id.
 *
 * Its own page because a draft is published there, and a draft with nothing
 * pointing at it is lost: the first draft organisation on this platform became
 * unreachable that way. Never a success page: `/listing-success` is the provider
 * wizard's, and an event sent there read "we could not make it public just now"
 * and "Verify your business identity", with "Open my draft" going Home.
 */
export function openCreatedButton(
  route: Href | null,
  fallback: Href
): { text: string; onPress: () => void } {
  return route
    ? { text: 'Open it', onPress: () => router.replace(route) }
    : { text: 'Done', onPress: () => backOr(fallback) };
}
