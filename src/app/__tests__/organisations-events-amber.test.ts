/**
 * Organisations and events keep amber for one action and for progress (visual
 * audit, Wave 3g, 13 Dec 2026).
 *
 * The organisation profile showed a visitor three solid amber actions at once:
 * Follow hub, Join and Message hub (VI-074). Follow hub is its one primary action
 * now, and the other two are outline. Labels (an organisation's kind, an event's
 * category, the agenda's times) are neutral, as 3c made them on the cards
 * (VI-061). The "open" and in-place text actions are neutral too, including the
 * kit's "See all", which was amber on every section of the Community Life hub,
 * and the owners' Edit, which was brand-amber words and is an outline button as
 * on a listing.
 *
 * What is left is progress, which amber may mark (OD-2): the loading spinners,
 * the pull-to-refresh tint, and the dots that say which photo of an event is
 * showing. A new amber colour in these files fails here, however it is written.
 */
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { blankComments, withoutComments } from '@/lib/__tests__/support/source-text';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync: (p: string, enc: string) => string };
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

const SRC = path.join(process.cwd(), 'src');
const LIFE = path.join(SRC, 'app', 'community-life');

/** Every screen and component of the area: the organisation, dashboard, event and series screens, and their kit. */
const AREA = [
  ...['org', 'event', 'dashboard', 'series', 'occurrence'].flatMap((dir) => filesUnder(path.join(LIFE, dir))),
  path.join(LIFE, 'rsvps.tsx'),
  path.join(LIFE, 'attendees.tsx'),
  ...filesUnder(path.join(SRC, 'components', 'community')),
  ...filesUnder(path.join(SRC, 'components', 'screens', 'community-life-events')),
];

const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');
const code = (file: string) => withoutComments(fs.readFileSync(path.join(SRC, file), 'utf8'));

/**
 * Amber, however a file writes it: a class, a token's step, the brand tone, the
 * palette, the hex, or the brand text (`text.brand`, `content-link`), which is
 * primary-800 in light and amber itself in dark.
 */
const AMBER =
  /\b(?:text|bg|border)-primary-\d+|\bprimary\[\d+\]|tone="brand"|palettes\.primary\b|\btext\.(?:brand|link)\b|\bcontent-(?:brand|link)\b|#F59300|#FFA600/i;

/** Progress, which amber may mark (OD-2), each in the one form it takes here. */
const PROGRESS = [
  /<ActivityIndicator\b/, // loading
  /<RefreshControl\b/, // pull to refresh
  /activeImageIdx === idx \?/, // which of an event's photos is showing
];

const LINES = AREA.flatMap((file) =>
  blankComments(fs.readFileSync(file, 'utf8'))
    // `\r?`: the checkout is CRLF.
    .split(/\r?\n/)
    .map((text, index) => ({ file: name(file), line: index + 1, text: text.trim() }))
    .filter(({ text }) => AMBER.test(text))
);

describe('amber in organisations and events', () => {
  it('reads every screen and component of the area', () => {
    // A sweep that found no files would pass every check below.
    expect(AREA.length).toBeGreaterThanOrEqual(30);
    expect(AREA.map(name)).toEqual(
      expect.arrayContaining([
        'app/community-life/org/[id].tsx',
        'app/community-life/event/[id].tsx',
        'components/community/CommunityPrimitives.tsx',
      ])
    );
  });

  it('knows amber however it is written', () => {
    for (const sample of [
      'style={{ color: tokens.color.primary[500] }}',
      'className="text-[11px] font-bold text-primary-500"',
      '<Icon name="add" tone="brand" />',
      'color={palettes.primary[500]}',
      'style={{ color: tokens.color.text.brand }}',
      'className="text-content-link"',
    ]) {
      expect(AMBER.test(sample)).toBe(true);
    }
    expect(AMBER.test('style={{ color: tokens.color.text.secondary }}')).toBe(false);
    expect(AMBER.test('className="text-content-muted uppercase"')).toBe(false);
  });

  it('is only progress', () => {
    const unexplained = LINES.filter(({ text }) => !PROGRESS.some((form) => form.test(text)));
    expect(unexplained.map(({ file, line, text }) => `${file}:${line} ${text}`)).toEqual([]);
  });
});

/**
 * Each `<Button>` a screen draws that can be amber: one with no variant (primary
 * is the default) or one whose variant can come out as primary. Read off the
 * source, in order, as the screen writes the label.
 */
function amberButtons(source: string): string[] {
  return [...source.matchAll(/<Button\b([\s\S]*?)\/>/g)].flatMap(([, props]) => {
    const variant = props.match(/\bvariant=("[^"]*"|\{[^}]*\})/)?.[1];
    const label = props.match(/\blabel=("[^"]*"|\{[^}]*\})/)?.[1] ?? '(no label)';
    return variant === undefined || variant.includes('primary') ? [label] : [];
  });
}

describe('the organisation profile (VI-074)', () => {
  const PROFILE = code('app/community-life/org/[id].tsx');

  it('gives a visitor one primary action, Follow hub', () => {
    expect(amberButtons(PROFILE)).toEqual([
      '"Back to directory"', // the error screen, where it is the only action
      "{isFollowing ? 'Following' : 'Follow hub'}", // the one primary, until followed
      '"Publish organisation"', // a draft, shown only to its managers
    ]);
  });

  it('draws Message hub outline, and everything the membership card offers', () => {
    const message = PROFILE.match(/<Button\s+label="Message hub"[\s\S]*?\/>/)?.[0];
    const card = code('components/community/OrganizationMembershipCard.tsx');

    expect(message).toMatch(/variant="outline"/);
    // Join and the invitation's two answers moved there with the rest of the card (22 Dec 2026).
    for (const label of ['{policy.join}', '"Accept"', '"Decline"']) expect(card).toContain(`label=${label}`);
    expect(amberButtons(card)).toEqual([]);
  });

  it('gives a draft one primary action too: Follow hub is outline while Publish is offered', () => {
    // The same condition draws Publish and quiets Follow hub, so the two cannot drift apart.
    expect(PROFILE).toMatch(/\{canManage && org\.status === 'Draft' \? \(/);
    expect(PROFILE).toMatch(/variant=\{isFollowing \|\| \(canManage && org\.status === 'Draft'\) \? 'outline' : 'primary'\}/);
  });
});

describe('event details', () => {
  const EVENT = code('app/community-life/event/[id].tsx');

  it('has one primary action for each viewer', () => {
    expect(amberButtons(EVENT)).toEqual([
      '"Try again"', // the error screen: one or the other
      '"Back to events"',
      '"Publish event"', // a draft, shown only to its organiser
      '"Save"', // the organiser's places, while they are being changed
      '"Message organizer"', // everyone else
    ]);
  });

  it('does not offer the organiser a message to themself', () => {
    // The platform refuses a conversation whose two sides are one person, and the
    // organisation profile already hid Message hub from its owner for that reason.
    // `\r?`: the checkout is CRLF, and a kept `\r` would hide every line's end.
    const lines = EVENT.split(/\r?\n/);
    const index = lines.findIndex((line) => line.includes('label="Message organizer"'));
    expect(index).toBeGreaterThan(0);

    // The JSX condition that draws it: the nearest `{… ? (` above the button.
    const condition = lines.slice(0, index).reverse().find((line) => /^\s*\{.*\?\s*\($/.test(line));
    expect(condition).toMatch(/\{!isOrganiser \? \($/);
  });
});

describe('a recurring series', () => {
  const SERIES = code('app/community-life/series/[id].tsx');

  it('opens its next date with an outline button while it is a draft, so Publish is the one primary', () => {
    expect(SERIES).toMatch(/const NextButton = series\?\.status === 'Draft' \? SecondaryButton : PrimaryButton;/);
    expect(SERIES).toMatch(/<NextButton\s+label=\{`Open the next one/);
  });
});
