// ─────────────────────────────────────────────────────────────────────────────
// A hidden tab is a route nobody can open (VI-080, fixed 17 Dec 2026)
//
// The search screen and the provider listing wizard were tabs declared with
// `href: null`, to keep them out of the tab bar. On expo-router 59 that option
// becomes `hidden: true`, and `useVisibleTabsWithRedirect` replaces a focused
// hidden tab with the first visible one. So `/search`, `/post` and Create →
// Provider Listing all opened Home: providers could not be listed from the
// Create menu, and the search screen could not be reached. Both are screens of
// their own now, on the stack.
// ─────────────────────────────────────────────────────────────────────────────

import { APP_ROOT, filesUnder, sourceOf } from './support/screen-files';
import { blankComments } from './support/source-text';

const SRC_ROOT = APP_ROOT.replace(/[\\/]app$/, '');
const relativeTo = (root: string, file: string) => file.slice(root.length + 1).replace(/\\/g, '/');

const layouts = filesUnder(APP_ROOT).filter((file) => /_layout\.tsx$/.test(file));
const appFiles = filesUnder(APP_ROOT).map((file) => relativeTo(APP_ROOT, file));
const sources = filesUnder(SRC_ROOT);

describe('no tab is hidden with href: null', () => {
  it('finds the tab layout it guards', () => {
    expect(layouts.some((file) => /<Tabs[\s>]/.test(sourceOf(file)))).toBe(true);
  });

  it('declares no hidden tab anywhere', () => {
    const offenders = layouts
      .filter((file) => /href:\s*null/.test(blankComments(sourceOf(file))))
      .map((file) => relativeTo(APP_ROOT, file));

    expect(offenders).toEqual([]);
  });
});

describe('search and the provider listing wizard are screens members can open', () => {
  it('lives outside the tab group', () => {
    expect(appFiles).toEqual(expect.arrayContaining(['post.tsx', 'search.tsx']));
    expect(appFiles).not.toEqual(expect.arrayContaining(['(tabs)/post.tsx']));
    expect(appFiles).not.toEqual(expect.arrayContaining(['(tabs)/search.tsx']));
  });

  it('is never reached by its old tab path', () => {
    const stale = sources
      .filter((file) => /['"`]\/\(tabs\)\/(post|search)\b/.test(blankComments(sourceOf(file))))
      .map((file) => relativeTo(SRC_ROOT, file));

    expect(stale).toEqual([]);
  });
});
