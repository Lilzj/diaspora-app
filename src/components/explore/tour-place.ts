// ─────────────────────────────────────────────────────────────────────────────
// Where a guided tour's step is drawn (VI-083).
//
// A step belongs to a place: the route the tour sent the member to for it, or
// for the nearest step before it, or else the tour's entry route. Discover's
// three tours (Marketplace, Jobs and Housing) point at the same three targets,
// the search box, the filters and the results, and tell themselves apart only by
// the tab their entry route names. So a place is a path and, there, a tab.
//
// Only a step with a `route` of its own was checked before, and none of
// Discover's has one. A Discover tour was therefore drawn over whichever tab was
// showing: the Housing tour's "Accommodation Listings" sat over Marketplace and
// over Guides, spotlighting where the housing results had been.
// ─────────────────────────────────────────────────────────────────────────────

import type { Tour } from '@/types/explore';

export interface StepPlace {
  /** The route's path without its groups: `/(tabs)/discover` is `/discover`. */
  path: string;
  /** The tab the route names (`?tab=Housing`), on a screen with tabs. */
  tab: string | null;
}

/** The tab a screen with tabs is showing, published by that screen. */
export interface ScreenTab {
  path: string;
  tab: string;
}

/** A route as a place. The query is not part of the path: `?tab=directory` made one step unmatchable. */
export function placeOf(route: string): StepPlace {
  const [rawPath, query = ''] = route.split('?');
  const path = rawPath.replace(/\/\([^/)]*\)/g, '') || '/';
  const tab = /(?:^|&)tab=([^&]*)/.exec(query);
  return { path, tab: tab ? decodeURIComponent(tab[1]) : null };
}

/** Where step `index` of `tour` is drawn. */
export function stepPlace(tour: Tour, index: number): StepPlace {
  for (let at = Math.min(index, tour.steps.length - 1); at >= 0; at -= 1) {
    const route = tour.steps[at]?.route;
    if (route) return placeOf(route);
  }
  return placeOf(tour.entryRoute);
}

/**
 * Whether a member on `pathname`, with `screenTab` showing, is where `place` is.
 *
 * `/` is every screen: the app tour points at the tab bar, which is on all of
 * them. A tab is compared only where its screen says which one is showing.
 */
export function isAtPlace(
  place: StepPlace,
  pathname: string | null | undefined,
  screenTab: ScreenTab | null
): boolean {
  if (pathname && place.path !== '/' && pathname !== place.path && !pathname.startsWith(`${place.path}/`)) {
    return false;
  }
  return !(place.tab && screenTab && screenTab.path === place.path && screenTab.tab !== place.tab);
}
