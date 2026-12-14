/**
 * Jobs, Housing, Analytics, Settings, Integrations and Maps keep amber for one
 * action and for progress (visual audit, Wave 3i, 13 Dec 2026).
 *
 * What the areas drew in amber that was neither: an owner's "How it is doing ›"
 * and a job's "How this job is doing ›", the employer's links and name, a job's
 * guides and its requirement bullets, a listing's type and its lifestyle tags,
 * the landlord's initials, a photo's "Cover" tag (white on amber), the map's
 * "Choose a place" and "Use my position", a result's category, and analytics'
 * Chart/Table, Clear and its insights' links. They are neutral now (VI-061,
 * VI-005), the links with ListRow's chevron rather than a "›" or "→". On a
 * listing, Message is outline: "Ask to view this property" is the one primary,
 * and "How to trade safely" under its pay button is bold neutral text, as
 * `TradeSafetyNote` writes it. That note is in Wallet's folder, which no area read.
 *
 * What is left is named below with its reason: progress, money (whose colour is
 * the owner's decision, VI-076 and VI-072), and the map's own drawing (its dark
 * style is VI-044, Wave 4). Each must still be there: a fixed one is struck.
 * VI-069, internal identifiers, was settled on the screens the audit cited by
 * earlier waves (`moduleLabel`, the gift titles, gap notices without their codes).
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
const at = (...parts: string[]) => path.join(SRC, ...parts);
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');
const code = (file: string) => withoutComments(fs.readFileSync(at(file), 'utf8'));

/** Every screen and component of the six areas, and the payment note a listing shows. */
const AREA = [
  ...['job', 'housing', 'analytics', 'settings', 'map'].flatMap((dir) => filesUnder(at('app', dir))),
  ...['jobs', 'analytics', 'integrations', 'maps', 'settings', 'screens/housing-create'].flatMap((dir) =>
    filesUnder(at('components', dir))
  ),
  // Wallet's folder, whose money is the owner's decision: only the file a listing shows.
  at('components', 'financial', 'SubjectPayment.tsx'),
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
  /\btintColor=/, // pull to refresh
  /\bactiveImageIdx === \w+ \?/, // which of a listing's photos is showing
];

/** Amber left as it is, by the line it is on, and why. Each must still be there. */
const LEFT: { file: string; match: string; reason: string }[] = [
  { file: 'app/housing/[id].tsx', match: 'text-xl font-bold text-primary-500 mt-0.5', reason: 'the rent: money, VI-076' },
  { file: 'app/job/create.tsx', match: '{payLabel}', reason: 'the pay: money, VI-076' },
  {
    file: 'components/screens/housing-create/ReviewStep.tsx',
    match: '<Text className="text-sm font-bold text-primary-500">',
    reason: 'the rent in the preview: money, VI-076',
  },
  {
    file: 'components/maps/MapResultList.tsx',
    match: 'style={{ color: tokens.color.primary[500] }}',
    reason: "a pin's badge, which is a price on housing and marketplace pins: money, VI-076",
  },
  { file: 'app/map/area.tsx', match: 'fillColor: `${tokens.color.primary[500]}18`', reason: "the area's outline: the map's drawing, VI-044" },
  { file: 'app/map/area.tsx', match: 'strokeColor: `${tokens.color.primary[500]}66`', reason: "the area's outline: the map's drawing, VI-044" },
  { file: 'app/map/navigate.tsx', match: 'color: tokens.color.primary[500],', reason: 'the route being followed: the map\'s drawing, VI-044' },
  { file: 'app/map/route.tsx', match: 'color: tokens.color.primary[500],', reason: 'the chosen route: the map\'s drawing, VI-044' },
  { file: 'components/maps/RoutePanels.tsx', match: 'isRide ? tokens.color.primary[500]', reason: "a ride leg's dot, in its route's colour" },
  {
    file: 'components/maps/IntelligencePanels.tsx',
    match: 'if (score >= 50) return tokens.color.primary[500];',
    reason: "a band of the area score's scale; warning against brand amber is VI-021",
  },
  {
    file: 'components/analytics/AnalyticsPanels.tsx',
    match: 'backgroundColor: tokens.color.primary[500],',
    reason: 'a share of the total, drawn as a bar: progress',
  },
];

const LINES = AREA.flatMap((file) =>
  blankComments(fs.readFileSync(file, 'utf8'))
    // `\r?`: the checkout is CRLF.
    .split(/\r?\n/)
    .map((text, index) => ({ file: name(file), line: index + 1, text: text.trim() }))
    .filter(({ text }) => AMBER.test(text))
);

const isLeft = (file: string, text: string) => LEFT.some((entry) => entry.file === file && text.includes(entry.match));

describe('amber in Jobs, Housing, Analytics, Settings, Integrations and Maps', () => {
  it('reads every screen and component of the areas', () => {
    // A sweep that found no files would pass every check below.
    expect(AREA.length).toBeGreaterThanOrEqual(100);
    expect(AREA.map(name)).toEqual(
      expect.arrayContaining([
        'app/job/[id].tsx',
        'app/housing/[id].tsx',
        'components/maps/MapResultList.tsx',
        'components/financial/SubjectPayment.tsx',
      ])
    );
  });

  it('knows amber however it is written', () => {
    for (const sample of [
      'className="text-sm font-bold text-primary-500"',
      'style={{ color: tokens.color.primary[500] }}',
      'className="w-20 h-20 rounded-full border-2 border-primary-500"',
      'style={{ color: tokens.color.text.brand }}',
    ]) {
      expect(AMBER.test(sample)).toBe(true);
    }
    expect(AMBER.test('style={{ color: tokens.color.text.secondary }}')).toBe(false);
  });

  it('is only progress, money and the map, each named', () => {
    const unexplained = LINES.filter(
      ({ file, text }) => !PROGRESS.some((form) => form.test(text)) && !isLeft(file, text)
    );
    expect(unexplained.map(({ file, line, text }) => `${file}:${line} ${text}`)).toEqual([]);
  });

  it.each(LEFT.map((entry) => [`${entry.file}: ${entry.reason}`, entry] as const))(
    'still has what it leaves: %s',
    (_label, entry) => {
      expect(LINES.some(({ file, text }) => file === entry.file && text.includes(entry.match))).toBe(true);
    }
  );
});

describe('a link says where it goes with the chevron, not a text arrow', () => {
  it.each([
    ['job details', 'app/job/[id].tsx'],
    ['a listing', 'app/housing/[id].tsx'],
    ['the simple job form', 'components/jobs/SimpleJobForm.tsx'],
    ['the job form', 'app/job/create.tsx'],
  ])('on %s', (_screen, file) => {
    // At either end of the words: "How it is doing ›", "← Back to the simple form".
    expect(code(file)).not.toMatch(/[›→←]\s*<\/Text>|<Text\b[^>]*>\s*[←→›]/);
  });
});

describe('a listing (OD-2)', () => {
  const LISTING = code('app/housing/[id].tsx');

  it('has one primary action, asking to view it', () => {
    // Message was primary in the contact row too, so a visitor met two.
    expect(LISTING).not.toMatch(/isPrimary: true/);
    expect(LISTING).toMatch(/<Button\s+label="Ask to view this property"/);
  });
});
