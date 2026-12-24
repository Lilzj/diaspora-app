// ─────────────────────────────────────────────────────────────────────────────
// A rule set to `error` may only ever have fewer suppressions (FSEC-007 / FARCH-001)
//
// ── What the ratchet does not cover ─────────────────────────────────────────
//
// `eslint-suppressions.json` is ESLint's own bulk-suppression file and it is a
// two-way ratchet: a new violation fails the build, and an entry for a
// violation that no longer exists fails it too. That is a good mechanism and it
// has one hole — `npm run lint:baseline` runs `--suppress-all`, which absorbs
// *everything* currently failing into the file. It exists for adopting a rule
// on a legacy tree, which is exactly what it was used for. Run again to make a
// red build green, it silently re-suppresses whatever the ratchet just caught.
//
// So the ratchet protects the file's contents and nothing protects the file
// itself. This does.
//
// ── Why ceilings rather than zero ───────────────────────────────────────────
//
// The audit named two rules and asked for them as errors *with zero
// violations*. `@typescript-eslint/no-floating-promises` reached zero on
// 19 Nov 2026 — 199 of them, none by suppression. `react-hooks/exhaustive-deps`
// has not: 61 remain, and each one is a judgement about whether an effect
// should re-run, not a mechanical edit.
//
// A ceiling records that difference honestly and still only moves one way. When
// a rule reaches zero its ceiling becomes 0 and this test is what keeps it
// there; until then the number may only be lowered, and lowering it is the
// whole of the remaining work.
//
// Both of the audit's rules reached zero on 19 Nov 2026. The entries that
// remain are debt that arrived with the linter rather than from any finding,
// recorded here so it cannot grow back.
//
// The error-level rules are read from the config itself rather than listed
// here, so a rule promoted to `error` with suppressions still on it fails this
// test rather than quietly arriving unprotected.
// ─────────────────────────────────────────────────────────────────────────────

declare const __dirname: string;

const { readFileSync }: { readFileSync(p: string, e: string): string } = require('fs');
const { join }: { join(...parts: string[]): string } = require('path');

const ROOT = join(__dirname, '..', '..', '..');

interface SuppressionEntry {
  count?: number;
}

type Suppressions = Record<string, Record<string, SuppressionEntry | number>>;

const suppressions: Suppressions = JSON.parse(
  readFileSync(join(ROOT, 'eslint-suppressions.json'), 'utf8')
);

/**
 * The config is required rather than scanned, because a regex over its source
 * reads only the spellings it was written for — and the one that matters here
 * is "set to error in one block and off in another", which a scan sees as two
 * unrelated matches.
 */
interface ConfigBlock {
  rules?: Record<string, unknown>;
  files?: string[];
}

const config = require(join(ROOT, 'eslint.config.js')) as ConfigBlock[];

/** Rules set to `error` for production files — a test-only override is not one. */
function errorRules(): string[] {
  const found = new Set<string>();

  for (const block of config) {
    const isTestOverride = (block.files ?? []).some((pattern) => pattern.includes('test'));
    if (isTestOverride) continue;

    for (const [rule, setting] of Object.entries(block.rules ?? {})) {
      const level = Array.isArray(setting) ? setting[0] : setting;
      if (level === 'error' || level === 2) found.add(rule);
    }
  }

  return [...found].sort();
}

function suppressed(rule: string): number {
  let total = 0;

  for (const rules of Object.values(suppressions)) {
    const entry = rules[rule];
    if (entry === undefined) continue;
    total += typeof entry === 'number' ? entry : (entry.count ?? 0);
  }

  return total;
}

/**
 * The most this rule may still have suppressed. Only ever edited downwards, and
 * the test below is what makes that true rather than customary.
 */
const CEILING: Record<string, number> = {
  // The two the audit named, both at zero: 199 floating promises and 61
  // dependency arrays, none of them re-suppressed. These two zeroes are what
  // FSEC-007 and FARCH-001 asked for, and this file is what keeps them.
  '@typescript-eslint/no-floating-promises': 0,
  'react-hooks/exhaustive-deps': 0,
  // ── FSOLID-006, the third rule the audit named ──────────────────────────
  //
  // 105 `any` usages, reviewed one at a time on 20 Nov 2026. 71 went and 34
  // stayed; these are the 24 still here, and why:
  //
  //   13  app/marketplace/[id].tsx     the six companion lists. The API types
  //                                    them `unknown[]` on purpose -- the
  //                                    published contract has no such members
  //                                    and only the development fixture fills
  //                                    them -- so typing this screen would
  //                                    assert the fixture's shape as if it
  //                                    were the contract. Removing the six
  //                                    sections is the real fix and it is a
  //                                    product decision, which the API module
  //                                    says in as many words.
  //
  //   10  three API row mappers and    `(row: any) => Typed` at a wire the
  //       `saved-resolver`             platform does not describe. The honest
  //                                    form is `unknown` plus a declared
  //                                    shape per mapper; that is work, not a
  //                                    judgement, and it is the next bite.
  //                                    The fourth, the feed's `toFeedPost`,
  //                                    held three; they went on 24 Nov 2026,
  //                                    when it was typed with the feed item
  //                                    the route sends (RMD-009).
  //
  //    1  `creator-workspace`         a fixture builder. `JobCard` held
  //                                    another, a wire read defensively; it
  //                                    went on 24 Nov 2026, when the card was
  //                                    typed as the `JobCardResponse` every
  //                                    job list sends (RMD-009). The third,
  //                                    in the community life mock handler,
  //                                    was `const calendarItems: any[]`; it
  //                                    went on 23 Nov 2026, when the calendar
  //                                    mock was rebuilt from the wire type
  //                                    (RMD-008).
  //
  // Five more were the create screens' draft singletons, a draft held in a
  // module variable because one restored from storage may predate the current
  // shape. They went on 27 Nov 2026 (FARCH-007), when those wizards moved onto
  // one draft hook: each draft is declared as the shape its wizard writes, with
  // the fields an older draft may lack marked optional.
  //
  // The rule is an error, so a new one fails the build. This number may only
  // go down, and the test below is what makes that true.
  '@typescript-eslint/no-explicit-any': 24,
  // Debt that came with the linter rather than from the audit, recorded so it
  // cannot grow. Not named by any finding.
  'react-hooks/refs': 81,
  // Five fewer since 27 Nov 2026 (FARCH-007): the effect five draft wizards each
  // ran on opening to show the banner. The shared draft hook starts with it
  // shown when the session holds a draft, and shows it once a stored one is read.
  // One fewer the same day (FARCH-004): `ListingPhoto` cleared a failed load in an
  // effect after the render; it now holds which photograph failed, so a recycled
  // row's next photograph is never "unavailable" for a frame.
  // Two fewer since 23 Dec 2026: a poll and an opportunity each chose the first
  // organisation in an effect. `useOrganizationChoice` starts with it chosen.
  'react-hooks/set-state-in-effect': 67,
  // Three fewer since 27 Nov 2026 (FARCH-007): the location search's "No locations
  // found" sentence, an apostrophe and two quotes in JSX text, is a string the
  // shared list state draws now.
  // One fewer since 10 Dec 2026 (visual audit, Wave 2f): phone sign-in's "We'll
  // send…" moved into the large header's subtitle, a string rather than JSX text.
  // Two fewer since 23 Dec 2026: the quotes around a sentence on the access gateway,
  // in a state that no account could be in. The state is gone.
  'react/no-unescaped-entities': 18,
  // `MessageBubble` held one more: a voice note's bars were `Math.random()`
  // during render. It went on 24 Nov 2026, with the waveform no route sends
  // (RMD-009).
  'react-hooks/purity': 14,
  // Two fewer since 9 Dec 2026 (visual audit, Wave 2): the alert dialog set
  // Reanimated shared values in an effect for its own scale-and-fade entrance.
  // It opens on the shared `Dialog` now, and the animation went with it.
  'react-hooks/immutability': 7,
  // `discover.tsx` held two more, both on the callback that clears a search
  // sentence, where the compiler inferred two of its setters as dependencies.
  // It reports neither for the same callback in the hook that callback moved
  // to when the screen was split (FSOLID-001, 27 Nov 2026).
  // Two fewer since 22 Dec 2026: the organisation page's photographs and its
  // guides and services. Both memos read a list through `org?.` and named that
  // read as the dependency, which the compiler does not keep. The page takes
  // each list off the organisation first now.
  'react-hooks/preserve-manual-memoization': 2,
  'react-hooks/static-components': 4,
  'react-hooks/globals': 2,
  'react-hooks/use-memo': 1,
};

describe('suppressions for error-level rules', () => {
  // The canary. Everything below iterates the error rules, and an empty list
  // would make every assertion vacuously true — which is how a config this
  // test cannot parse would read as a clean bill of health.
  it('finds the rules the config sets to error', () => {
    expect(errorRules().length).toBeGreaterThan(2);
  });

  // Only rules that actually carry suppressions need a ceiling. The config sets
  // dozens to `error` through its presets, and a rule nothing is suppressed for
  // needs no entry here — it is already at zero and the ratchet keeps it there.
  it('every error-level rule with suppressions has a ceiling', () => {
    const unlisted = errorRules().filter((rule) => suppressed(rule) > 0 && !(rule in CEILING));

    // Add it with its current count, then work that count down.
    expect(unlisted).toEqual([]);
  });

  // The other direction: an entry here must name a rule the config really does
  // treat as an error, or the ceiling is guarding nothing.
  it.each(Object.keys(CEILING))('%s is an error-level rule', (rule: string) => {
    expect(errorRules()).toContain(rule);
  });

  it.each(Object.entries(CEILING))(
    '%s has no more than %i suppressions left',
    (rule: string, ceiling: number) => {
      expect(suppressed(rule)).toBeLessThanOrEqual(ceiling);
    }
  );

  it.each(Object.entries(CEILING))(
    '%s does not have a ceiling higher than it needs',
    (rule: string, ceiling: number) => {
      // The other half of the ratchet: once the count drops, the ceiling drops
      // with it. Without this the number stays where someone first wrote it and
      // the rule can creep back up to it unnoticed.
      expect(suppressed(rule)).toBe(Math.min(suppressed(rule), ceiling));
      expect(ceiling).toBe(suppressed(rule));
    }
  );

  // Stated on their own because they are the two the audit named, and because
  // the fix was 260 individual decisions rather than one `--suppress-rule`.
  it('no longer suppresses a single floating promise', () => {
    expect(suppressed('@typescript-eslint/no-floating-promises')).toBe(0);
  });

  it('no longer suppresses a single dependency array', () => {
    expect(suppressed('react-hooks/exhaustive-deps')).toBe(0);
  });
});
