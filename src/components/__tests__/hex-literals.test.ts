/**
 * Colours come from the design system — visual audit, Wave 1.
 *
 * The audit counted 551 hex literals outside `src/design-system/` in 168 files.
 * 94 of them were the brand amber `#F59300` and 86 of those stood in for the
 * token; the rest were white, black, Tailwind's default greys and reds (a few
 * RGB units off the palette, so two greys never quite matched) and warning in
 * `#D97706`, which was indistinguishable from brand amber (VI-021). A literal
 * cannot follow the scheme or a palette change, and nobody can find it when the
 * brand moves.
 *
 * Wave 1 pointed 381 of them at `palettes`, `statusColours` and `fixedColours`
 * in `tokens.ts`. What remains is listed below, each with why a literal is the
 * right thing there. Anything else fails: use a token, or add an entry with a
 * reason a reviewer can agree with.
 */
import { withoutComments } from '@/lib/__tests__/support/source-text';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as {
  readdirSync: (p: string, o: { withFileTypes: true }) => Array<{ name: string; isDirectory: () => boolean }>;
  readFileSync: (p: string, enc: string) => string;
};
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
  sep: string;
};

const SRC = path.join(process.cwd(), 'src');

interface Allowance {
  /** Relative to src/, with forward slashes; a folder when it ends in '/'. */
  path: string;
  /** When given, the only values allowed there (#RRGGBB, upper case). */
  values?: string[];
  reason: string;
}

const ALLOWED: Allowance[] = [
  { path: 'lib/maps/', reason: 'Maps: layer palettes, pins and heat shapes are data colours drawn on a map.' },
  { path: 'components/MapPreviewCard.tsx', reason: 'Maps: a drawn map preview, with its water, roads and range rings.' },
  { path: 'components/screens/community-life-events/EventMap.tsx', reason: 'Maps: a drawn map, with its water, land and roads.' },
  { path: 'lib/platform/receipt-document.ts', reason: 'Print: a receipt is an HTML document, printed light whatever the app scheme.' },
  { path: 'components/guides/reading-theme.ts', reason: 'Reading themes: fixed pages the reader chose, whatever the scheme.' },
  { path: 'mocks/', reason: 'Fixtures: colours carried by records that stand in for server data.' },
  {
    path: 'app/(tabs)/create.tsx',
    reason: 'The Create menu’s own six-hue gradients (VI-037); Wave 3 replaces them with the brand roles.',
  },
  {
    path: 'providers/notification-provider.tsx',
    reason: 'In-app banner tints with no token yet; Wave 2’s Notice and its tone map replace them.',
  },
  { path: 'app/(auth)/index.tsx', values: ['#050B18'], reason: 'Illustration: the night sky behind the globe photograph.' },
  {
    path: 'app/community-life/org/[id].tsx',
    values: ['#3B5998', '#C13584', '#1DA1F2', '#FF0000', '#0A66C2'],
    reason: 'Third-party brands: each social network’s own colour.',
  },
  {
    path: 'app/listing-success.tsx',
    values: ['#F59300', '#FFA600', '#2563EB', '#10B981', '#EC4899', '#8B5CF6'],
    reason: 'Illustration: the celebration confetti.',
  },
];

const HEX = /#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})(?![0-9A-Za-z])/g;

const normalise = (hex: string) => {
  const upper = hex.toUpperCase();
  return upper.length === 4 ? `#${upper[1]}${upper[1]}${upper[2]}${upper[2]}${upper[3]}${upper[3]}` : upper;
};

const covers = (allowance: Allowance, file: string) =>
  allowance.path.endsWith('/') ? file.startsWith(allowance.path) : file === allowance.path;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' || entry.name === 'design-system' ? [] : sourceFiles(full);
    }
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const FILES = sourceFiles(SRC).map((file) => ({
  name: path.relative(SRC, file).split(path.sep).join('/'),
  code: withoutComments(fs.readFileSync(file, 'utf8')),
}));

function literals(files = FILES) {
  return files.flatMap(({ name, code }) => [...code.matchAll(HEX)].map((match) => ({ file: name, value: normalise(match[0]) })));
}

const allowanceFor = (file: string, value: string) =>
  ALLOWED.find((allowance) => covers(allowance, file) && (!allowance.values || allowance.values.includes(value)));

describe('hex colours outside the design system', () => {
  it('are each allowed for a reason', () => {
    const unexplained = literals()
      .filter(({ file, value }) => !allowanceFor(file, value))
      .map(({ file, value }) => `${file}: ${value}`);
    expect(unexplained).toEqual([]);
  });

  it('are allowed only where they still occur', () => {
    const used = new Set(literals().map(({ file, value }) => allowanceFor(file, value)).filter(Boolean));
    const stale = ALLOWED.filter((allowance) => !used.has(allowance)).map((allowance) => allowance.path);
    expect(stale).toEqual([]);
  });

  it('carry a reason', () => {
    for (const allowance of ALLOWED) expect(allowance.reason.length).toBeGreaterThan(20);
  });
});

// A guard that finds nothing passes. These show it read the app and can find a
// literal in each form it takes.
describe('the hex-colour guard', () => {
  it('read the whole app', () => {
    expect(FILES.length).toBeGreaterThan(300);
  });

  it('finds every form a literal takes', () => {
    const sample = [
      {
        name: 'components/Sample.tsx',
        code: [
          '<Ionicons color="#F59300" />',
          "const s = { color: '#fff', borderColor: '#9CA3AF80' };",
          '<View className="bg-[#050B18]" />',
        ].join('\n'),
      },
    ];
    expect(literals(sample).map(({ value }) => value)).toEqual(['#F59300', '#FFFFFF', '#9CA3AF80', '#050B18']);
  });
});
