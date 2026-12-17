/**
 * Home, Discover, Knowledge, Messaging and Notifications keep amber for one
 * action and for progress (visual audit, Wave 3h, 13 Dec 2026).
 *
 * What the area drew in amber that was neither: Home's "See all" on every rail
 * and "All communities"; category eyebrows on guide and provider cards and in
 * the reader; "Featured" markers; Discover's "Set location" and "Clear"; "Mark
 * all as read"; "REPLAY →" on every tour; a guide's and an update's Edit; the
 * unread dot on every notification and the unread count on every conversation.
 * Labels and text actions are neutral now (VI-061, VI-005), an owner's Edit is
 * an outline button as a listing's is, and unread is the badge colour the
 * Messages tab and the bell already count it in.
 *
 * What is left is progress (spinners, pull-to-refresh, the reader's progress
 * bar, the walkthroughs finished) and the chat bubbles: the own bubble is amber
 * with near-black words since Wave 4a (OD-1, VI-079).
 *
 * The roadmap's own items for the area are checked below it: slugs read as words
 * (VI-032), one chip treatment on Knowledge (VI-036), and the swipe hint said
 * once (VI-067). VI-031, Home's emoji header actions, has been `IconButton`s since
 * Wave 2c.
 */
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { blankComments, withoutComments } from '@/lib/__tests__/support/source-text';
import { readableKey } from '@/lib/platform/readable-key';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync: (p: string, enc: string) => string };
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

const SRC = path.join(process.cwd(), 'src');
const at = (...parts: string[]) => path.join(SRC, ...parts);
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');
const code = (file: string) => withoutComments(fs.readFileSync(at(file), 'utf8'));

/** Every screen and component of the five areas. */
const AREA = [
  ...['index.tsx', 'discover.tsx', 'messages.tsx'].map((file) => at('app', '(tabs)', file)),
  at('app', 'search.tsx'),
  ...filesUnder(at('app', '(tabs)', 'knowledge')),
  at('app', 'notifications.tsx'),
  ...['conversation', 'saved', 'guide', 'update', 'country', 'explore', 'contributor'].flatMap((dir) =>
    filesUnder(at('app', dir))
  ),
  ...['screens/discover', 'conversation', 'guides', 'knowledge'].flatMap((dir) => filesUnder(at('components', dir))),
  ...[
    'RecommendationCard',
    'NotificationBell',
    'NotificationItem',
    'SavedCollection',
    'SearchBar',
    'SectionHeader',
    'GuideCard',
    'GuideQualityBadge',
    'StartupNotificationPrompt',
  ].map((component) => at('components', `${component}.tsx`)),
];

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
  /\bscrollProgress\b/, // how far into a guide the reader is
  /\{toursCompleted\}\/\{totalTours\}/, // walkthroughs finished
];

/** Files left as they are, and why. Each must still hold amber: a fixed one is struck from here. */
const LATER: Record<string, string> = {
  'components/conversation/MessageBubble.tsx': 'the own bubble is amber, its words near-black since Wave 4a (OD-1, VI-079)',
  'components/conversation/ReplyBubble.tsx': "a quote's bar is amber on either side, a mark; its author is the brand text colour since Wave 4b (VI-005)",
};

const LINES = AREA.flatMap((file) =>
  blankComments(fs.readFileSync(file, 'utf8'))
    // `\r?`: the checkout is CRLF.
    .split(/\r?\n/)
    .map((text, index) => ({ file: name(file), line: index + 1, text: text.trim() }))
    .filter(({ text }) => AMBER.test(text))
);

describe('amber in Home, Discover, Knowledge, Messaging and Notifications', () => {
  it('reads every screen and component of the areas', () => {
    // A sweep that found no files would pass every check below.
    expect(AREA.length).toBeGreaterThanOrEqual(80);
    expect(AREA.map(name)).toEqual(
      expect.arrayContaining(['app/(tabs)/index.tsx', 'app/notifications.tsx', 'components/SectionHeader.tsx', ...Object.keys(LATER)])
    );
  });

  it('knows amber however it is written', () => {
    for (const sample of [
      'className="text-sm text-primary-500 font-medium"',
      'style={{ color: tokens.color.primary[500] }}',
      'tintColor={palettes.primary[500]}',
      'style={{ color: tokens.color.text.brand }}',
      'className="w-2 h-2 rounded-full bg-primary-500 mr-2"',
    ]) {
      expect(AMBER.test(sample)).toBe(true);
    }
    expect(AMBER.test('className="text-sm text-content-secondary font-medium"')).toBe(false);
  });

  it('is only progress, outside the chat bubbles', () => {
    const unexplained = LINES.filter(
      ({ file, text }) => !(file in LATER) && !PROGRESS.some((form) => form.test(text))
    );
    expect(unexplained.map(({ file, line, text }) => `${file}:${line} ${text}`)).toEqual([]);
  });

  it.each(Object.entries(LATER))('still has amber where it is left for later: %s (%s)', (file) => {
    expect(LINES.some((entry) => entry.file === file)).toBe(true);
  });
});

describe('a key is shown as words, not as a slug (VI-032)', () => {
  it('reads a key as words', () => {
    expect(readableKey('first-week')).toBe('First week');
    expect(readableKey('place-of-worship')).toBe('Place of worship');
  });

  it.each([
    ['a recommendation card', 'components/RecommendationCard.tsx', /readableKey\(item\.categoryKey\)/],
    ["a guide card's fallback", 'components/guides/GuideResultCard.tsx', /categoryName \?\? readableKey\(guide\.categoryKey\)/],
    ["the guide reader's fallback", 'app/guide/[id].tsx', /\?\.name \?\? readableKey\(guide\.categoryKey\)/],
    ["an Academy course's tags", 'app/creator/academy/course/[id].tsx', /\{readableKey\(tag\)\}/],
    ["the Milestones chips", 'app/creator/milestones.tsx', /label=\{item === 'all' \? 'All' : readableKey\(item\)\}/],
    ["the Milestones section", 'app/creator/milestones.tsx', /title=\{category === 'all' \? 'All milestones' : readableKey\(category\)\}/],
  ])('%s', (_where, file, use) => {
    expect(code(file)).toMatch(use);
  });
});

describe('the Knowledge hub draws every filter as a Chip (VI-036)', () => {
  const LAYOUT = code('app/(tabs)/knowledge/_layout.tsx');

  it('has no hand-drawn selection', () => {
    // The sort chips were TouchableOpacitys that went inverse when chosen.
    expect(LAYOUT).not.toMatch(/isSelected \? 'bg-surface-inverse/);
  });

  it('sorts with the same Chip as the country and the categories', () => {
    expect(LAYOUT).toMatch(/\.map\(\(opt\) => \(\s*<Chip\b[\s\S]*?selected=\{sortBy === opt\.value\}/);
  });
});

describe('unread is drawn in the badge colour', () => {
  it.each([
    ['a notification', 'components/NotificationItem.tsx'],
    ['a conversation', 'components/conversation/ConversationCard.tsx'],
  ])('on %s', (_row, file) => {
    // The Messages tab and the bell count unread in this colour already.
    expect(code(file)).toMatch(/tokens\.color\.navigation\.badge/);
  });
});

describe('the inbox says it can be swiped once (VI-067)', () => {
  it('on its first row', () => {
    expect(code('app/notifications.tsx')).toMatch(/showSwipeHint=\{index === 0\}/);
  });
});
