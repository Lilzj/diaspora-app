// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Deep-link route contract (Remediation Wave G)
//
// This test and `DeepLinkRouteTableTests` in the backend repository assert the
// same literal set of prefixes. Neither can see the other repository, and that
// is deliberate: a shared fixture would have to live somewhere, and wherever it
// lived one side would own it. Two independent copies of the same list mean a
// one-sided edit turns red on the side that made it.
//
// ── What this catches, and why nothing caught it before ──────────────────────
//
// The backend's table said `/jobs`, `/guides`, `/providers`, `/events`,
// `/organizations` and `/trust`. The client's router serves `/job/[id]`,
// `/guide/[id]`, `/provider/[id]`, `/community-life/event/[id]`,
// `/community-life/org/[id]` and `/profile/trust-center`. The client also had
// screens for `/messages`, `/knowledge` and `/search` that its own allowlist did
// not mention.
//
// Ten of twenty-one backend prefixes could not be opened. The failure was
// silent on both sides: the backend's resolver accepted the routes because they
// passed its own table, and the client refused them on arrival and fell back to
// the inbox — which is correct degradation and therefore looks exactly like
// nothing being wrong. Roughly half of the platform's notification templates
// deep-linked into that hole, including `jobs.application.new`,
// `jobs.interview.scheduled`, `events.reminder` and `provider.review.received`.
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'fs';
import path from 'path';

import { KNOWN_PREFIXES, isResolvableRoute, openRouteTarget } from '../platform/notification-routes';

/**
 * The agreed contract, as a literal.
 *
 * Written out rather than derived from `KNOWN_PREFIXES` — deriving it would
 * make the test pass for any edit, which is the one thing it must not do.
 */
const AGREED_PREFIXES = [
  '/notifications',
  '/settings',
  '/profile',
  '/verification',
  '/saved',
  '/search',
  '/explore',
  '/job',
  '/employer',
  '/marketplace',
  '/housing',
  '/provider',
  '/guide',
  '/knowledge',
  '/neighborhood',
  '/country',
  '/intelligence',
  '/update',
  '/contributor',
  '/community',
  '/community-life',
  '/messages',
  '/conversation',
  '/wallet',
  '/monetization',
  '/creator',
  '/automation',
  '/moderation',
] as const;

describe('the deep-link prefix contract', () => {
  it('matches the set the backend will emit, exactly', () => {
    expect([...KNOWN_PREFIXES].sort()).toEqual([...AGREED_PREFIXES].sort());
  });

  it('has no duplicates', () => {
    expect(new Set(KNOWN_PREFIXES).size).toBe(KNOWN_PREFIXES.length);
  });
});

/**
 * Every screen a notice may open (22 Dec 2026), as `NotificationLinkTests` in the backend lists them.
 *
 * The prefixes above are not enough: an address can begin with a known one and have no screen of its
 * own, and a tap on it is let through. `/community-life/volunteer/applications/a1` then opens the
 * app's page for an address with no screen. `/community-life/volunteer/hours` is worse. It fills an
 * `[id]`, so it opens the volunteer screen for an opportunity called "hours".
 *
 * The backend checks its templates against this list and cannot see this repository, so whether each
 * screen exists is checked here. Moving one of these files breaks a notice: change the template first.
 */
const NOTICE_SCREENS = [
  '/automation/[id]',
  '/automation/searches',
  '/community/[slug]',
  '/community/[slug]/ownership',
  '/community-life/event/[id]',
  '/community-life/membership/[id]',
  '/community-life/org/[id]',
  '/community-life/org/members/[id]',
  '/community-life/org/ownership/[id]',
  '/community-life/org/wallet/[id]',
  '/community-life/poll/[id]',
  '/community-life/volunteer/[id]',
  '/community-life/volunteer/dashboard',
  '/conversation/[id]',
  '/creator/verification',
  '/guide/[id]',
  '/housing/[id]',
  '/intelligence/notice/[id]',
  '/job/[id]',
  '/job/applications',
  '/job/hiring',
  '/marketplace/[id]',
  '/notifications',
  '/profile',
  '/profile/account-security',
  '/profile/appeals',
  '/profile/community-guidelines',
  '/profile/moderation/[caseId]',
  '/profile/trust-center',
  '/provider/[id]',
  '/settings/integrations',
  '/settings/integrations/calendar',
  '/update/[id]',
  '/verification/country',
  '/wallet',
  '/wallet/payments/[id]',
  '/wallet/payout-accounts',
  '/wallet/placements/[id]',
  '/wallet/receipts/[reference]',
  '/wallet/subscription',
] as const;

/** The address of every screen under `src/app`. A `(group)` and an `index` add nothing to one. */
function screensInTheApp(): Set<string> {
  const root = path.resolve(__dirname, '../../app');

  return new Set(
    fs
      .readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__') && !file.endsWith('_layout.tsx'))
      .map((file) =>
        file
          .replace(/\.tsx$/, '')
          .split(path.sep)
          .filter((segment) => segment !== 'index' && !/^\(.+\)$/.test(segment))
          .join('/')
      )
      .map((address) => `/${address}`)
  );
}

describe('the screens a notice may open', () => {
  const screens = screensInTheApp();

  it.each(NOTICE_SCREENS)('%s is in the app, and a tap is let through to it', (screen) => {
    expect(screens.has(screen)).toBe(true);
    expect(isResolvableRoute(screen)).toBe(true);
  });

  it('tells a screen from an address that only begins like one', () => {
    expect(screens.has('/community-life/volunteer/hours')).toBe(false);
    expect(screens.has('/knowledge/[countrycode]')).toBe(false);
  });
});

describe('the prefixes that used to be unopenable', () => {
  // Each of these is a route the backend emitted and this client refused. The
  // singular forms are the ones backed by real screens.
  it.each([
    ['/job/hiring', 'jobs.application.new'],
    ['/job/applications', 'jobs.application.received · jobs.interview.scheduled'],
    ['/guide/abc', 'guides.featured · learning.guide.featured'],
    ['/provider/xyz', 'provider.review.received · provider.recommendation.received'],
    ['/community-life/event/1', 'events.reminder · events.rsvp.received'],
    ['/community-life/org/1', 'organizations.membership.approved'],
    ['/messages', 'conversation attention'],
    ['/knowledge', 'country knowledge surfaces'],
    ['/search', 'saved-search results'],
  ])('resolves %s (%s)', (route) => {
    expect(isResolvableRoute(route)).toBe(true);
  });
});

describe('what the allowlist still refuses', () => {
  it('refuses a plural form, so a regression on the backend is visible here', () => {
    // If the backend ever reverts to `/jobs`, the link stops resolving and this
    // is the test that says why.
    expect(isResolvableRoute('/jobs/8f2c')).toBe(false);
    expect(isResolvableRoute('/guides/abc')).toBe(false);
    expect(isResolvableRoute('/providers/xyz')).toBe(false);
  });

  it('refuses a prefix this build has no screen for', () => {
    expect(isResolvableRoute('/learning/paths')).toBe(false);
    expect(isResolvableRoute('/organizations/1')).toBe(false);
    expect(isResolvableRoute('/trust/profile')).toBe(false);
  });

  it('refuses a partial-segment match', () => {
    // `/jobsearch` starts with `/job` as a string but is not under it as a route.
    expect(isResolvableRoute('/jobsearch')).toBe(false);
    expect(isResolvableRoute('/settings-export')).toBe(false);
  });

  it('refuses anything that is not an in-app path', () => {
    expect(isResolvableRoute('https://example.com/job/1')).toBe(false);
    expect(isResolvableRoute('job/1')).toBe(false);
    expect(isResolvableRoute('')).toBe(false);
    expect(isResolvableRoute(null)).toBe(false);
    expect(isResolvableRoute(undefined)).toBe(false);
  });
});

// FBL-005. On Android the App Link hands the whole https link to the app, so
// the server's page, which carries a safe query over into diaspora://, never
// runs and `/open/<route>` is the only thing between the link and the route.
describe('what /open/<route> forwards', () => {
  it('carries the query the link brought', () => {
    expect(openRouteTarget({ route: ['profile', 'trust-center'], tab: 'documents' })).toBe(
      '/profile/trust-center?tab=documents'
    );
  });

  it('opens the bare path when the link brought no query', () => {
    expect(openRouteTarget({ route: ['profile', 'trust-center'] })).toBe('/profile/trust-center');
  });

  it('keeps every value of a repeated key', () => {
    expect(openRouteTarget({ route: ['explore'], tag: ['food', 'housing'] })).toBe(
      '/explore?tag=food&tag=housing'
    );
  });

  it('encodes what it carries, so a value cannot read as URL syntax', () => {
    expect(openRouteTarget({ route: ['search'], q: 'a b&c=d#e' })).toBe(
      '/search?q=a%20b%26c%3Dd%23e'
    );
  });

  it('re-encodes the path a segment at a time, as the server does', () => {
    expect(openRouteTarget({ route: ['profile', 'a?b#c'], tab: 'x' })).toBe(
      '/profile/a%3Fb%23c?tab=x'
    );
  });

  it('never carries the route itself, or a fragment the server could not have seen', () => {
    expect(openRouteTarget({ route: ['wallet'], '#': 'top', tab: 'cards' })).toBe(
      '/wallet?tab=cards'
    );
  });

  it('sends a path this build cannot render home, and carries nothing there', () => {
    expect(openRouteTarget({ route: ['nowhere'], tab: 'x' })).toBe('/(tabs)');
    expect(openRouteTarget({})).toBe('/(tabs)');
  });
});
