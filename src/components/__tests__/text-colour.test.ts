/**
 * Every `Text` draws a colour, and the colour follows the scheme (visual audit RC-7, Wave 4e).
 *
 * React Native passes no text colour down from a View, so a `Text` with no
 * colour of its own draws the platform default, black: light mode hides it, dark
 * mode makes it invisible (VI-077, VI-057, VI-092 were three of its faces). A
 * colour fixed in one hex fails the same way, from the other side: a grey made
 * for a light page is too dark on a dark one.
 *
 * This reads every React Native `Text` and fails on one that draws no colour
 * (none of its own, none from a `Text` around it, and no emoji), and on one whose
 * colour is fixed rather than the scheme's (a palette step, a Tailwind default,
 * a hex, white), but those named below with their reasons. `Text` from
 * `@/components/Text` always draws a tone.
 */
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { blankComments } from '@/lib/__tests__/support/source-text';
import { readTextColours, type ModuleReader, type TextSite } from '@/lib/__tests__/support/text-colour';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync: (p: string, enc: string) => string; existsSync: (p: string) => boolean };
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
  dirname: (p: string) => string;
};
const TAILWIND = require(path.join(process.cwd(), 'tailwind.config.js')) as {
  theme: { extend: { colors: Record<string, unknown> } };
};
const TAILWIND_DEFAULTS = require('tailwindcss/colors') as Record<string, unknown>;

const SRC = path.join(process.cwd(), 'src');

/** A `text-…` class whose first segment names a colour: the theme's, or Tailwind's own. */
const COLOUR_KEYS = new Set([...Object.keys(TAILWIND.theme.extend.colors), ...Object.keys(TAILWIND_DEFAULTS)]);
const isColourKey = (key: string) => COLOUR_KEYS.has(key);

/** The scheme's text colours: CSS variables that change with it. An alpha suffix is read off first. */
const SCHEME_CLASS = /^text-(?:content-[\w-]+|on-primary|money|selection-[\w-]+|chart-\d|(?:success|warning|error|info)(?:-default)?)$/;

/** A style or prop colour that is one fixed value in both schemes. */
const FIXED_VALUE = /\bpalettes\.|\bstatusColours\b|\bfixedColours\.|#[0-9A-Fa-f]{3,8}\b|['"](?:white|black)['"]|\brgba?\(/;

/** Fixed colours that are right where the reader cannot see their fill: the file, its words, and why. */
const FIXED_ALLOWED: { file: string; match: string; reason: string }[] = [
  {
    file: 'components/creator-economy/EconomyPanels.tsx',
    match: 'className="text-white/65 text-[11px] font-bold uppercase tracking-widest mb-1"',
    reason: "a points figure's label: `PointsFigure` is drawn only inside the points card, forest teal in both schemes",
  },
  {
    file: 'components/creator-economy/EconomyPanels.tsx',
    match: 'className="text-white text-sm font-bold" style={{ fontVariant: [\'tabular-nums\'] }}',
    reason: "a points figure: the same card's",
  },
  {
    file: 'components/financial/AmountDisplay.tsx',
    match: 'accessibilityRole="text"',
    reason: 'a figure in the `onFill` tone is white: it is given only on the wallet and points cards, forest teal in both schemes',
  },
];

const FILES = filesUnder(SRC)
  .filter((file) => file.endsWith('.tsx') && !/__tests__|[\\/]mocks[\\/]/.test(file))
  .map((file) => ({ file: path.relative(SRC, file).replace(/\\/g, '/'), text: fs.readFileSync(file, 'utf8') }));

/** An imported module's source, for a name a file looks up (`STATUS_TEXT`), or null. */
const readModule: ModuleReader = (specifier, fromFile) => {
  const base = specifier.startsWith('@/')
    ? path.join(SRC, specifier.slice(2))
    : specifier.startsWith('.')
      ? path.join(SRC, path.dirname(fromFile), specifier)
      : null;
  if (!base) return null;
  const found = ['.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => base + end).find((candidate) => fs.existsSync(candidate));
  return found ? blankComments(fs.readFileSync(found, 'utf8')) : null;
};

const sitesOf = (text: string, file: string) => readTextColours(blankComments(text), file, isColourKey, readModule);

const uncoloured = (site: TextSite) =>
  site.classes.length === 0 && site.colours.length === 0 && !site.inherited && !site.emoji && !site.forwarded;

/** A fixed colour on the scheme's surface: on a fixed fill it reads the same in both schemes. */
const fixed = (site: TextSite) =>
  !site.fillFixed &&
  (site.classes.some((cls) => !SCHEME_CLASS.test(cls.replace(/\/\d+$/, ''))) || site.colours.some((value) => FIXED_VALUE.test(value)));

const describeSite = (file: string, site: TextSite) =>
  `${file}:${site.line} ${[...site.classes, ...site.colours.map((value) => value.replace(/\s+/g, ' ').slice(0, 70))].join(' | ')}`;

describe('a React Native Text', () => {
  it('is read across the whole app', () => {
    // A walk that read nothing would pass the checks below.
    const texts = FILES.reduce((sum, { file, text }) => sum + sitesOf(text, file).length, 0);
    expect(FILES.length).toBeGreaterThan(500);
    expect(texts).toBeGreaterThan(2000);
  });

  it('always draws a colour', () => {
    const missing = FILES.flatMap(({ file, text }) =>
      sitesOf(text, file)
        .filter(uncoloured)
        .map((site) => `${file}:${site.line} ${site.attributes.replace(/\s+/g, ' ').slice(0, 90)}`)
    );
    expect(missing).toEqual([]);
  });

  it('draws the scheme’s colours, but where a fixed one is named with its reason', () => {
    const off = FILES.flatMap(({ file, text }) =>
      sitesOf(text, file)
        .filter(fixed)
        .filter((site) => !FIXED_ALLOWED.some((entry) => entry.file === file && site.attributes.includes(entry.match)))
        .map((site) => describeSite(file, site))
    );
    expect(off).toEqual([]);
  });
});

describe('the reader', () => {
  const RN = "import { Image, Text, View } from 'react-native';\n";
  const read = (source: string) => readTextColours(`${RN}${source}`, 'case.tsx', isColourKey, () => null);

  it('finds a Text with no colour, and lets one take it from the Text around it', () => {
    expect(uncoloured(read('const A = () => <Text className="text-xs font-bold">Hi</Text>;')[0])).toBe(true);
    const [outer, inner] = read('const A = () => <Text className="text-content-primary">A <Text className="font-bold">B</Text></Text>;');
    expect(uncoloured(outer)).toBe(false);
    expect(uncoloured(inner)).toBe(false);
  });

  it('reads a colour looked up, written as a shorthand, or behind a name', () => {
    const [looked] = read("const STATUS_TEXT = { good: 'text-success-default' };\nconst A = ({ tone }) => <Text className={`text-xs ${STATUS_TEXT[tone]}`}>A</Text>;");
    expect(looked.classes).toContain('text-success-default');
    const [shorthand] = read('const color = tokens.color.text.primary;\nconst A = () => <Text style={{ color }}>A</Text>;');
    expect(uncoloured(shorthand)).toBe(false);
  });

  it('lets an emoji or a flag be, and a class from a prop be the caller’s', () => {
    expect(uncoloured(read('const A = () => <Text className="text-2xl">\u{1F1F2}\u{1F1FA}</Text>;')[0])).toBe(false);
    expect(uncoloured(read('const A = ({ className }) => <Text className={`text-xs ${className}`}>A</Text>;')[0])).toBe(false);
    // Words that mention a flag are words.
    expect(uncoloured(read('const A = () => <Text className="text-xs">Flagged posts</Text>;')[0])).toBe(true);
  });

  it('tells a fixed colour on a fixed fill from one on the scheme’s surface', () => {
    expect(fixed(read('const A = () => <View className="bg-secondary-500"><Text className="text-white">A</Text></View>;')[0])).toBe(false);
    expect(fixed(read('const A = () => <View className="bg-surface-card"><Text className="text-white">A</Text></View>;')[0])).toBe(true);
    // A translucent chip over a surface that changes with the scheme changes with it.
    expect(
      fixed(read('const A = () => <View className="bg-surface-inverse"><View className="bg-rose-900/60"><Text className="text-rose-300">X</Text></View></View>;')[0])
    ).toBe(true);
    // A scrim is drawn over a photo, usually its sibling.
    expect(fixed(read('const A = () => <View><Image /><View className="bg-black/50"><Text className="text-white">3</Text></View></View>;')[0])).toBe(false);
  });

  it('reads an rgba() below 1 as translucent, written in place or behind a name', () => {
    // The reply quote: a fixed grey on 8 % amber over the page, 3.37:1 in dark mode.
    const quote = '<Text style={{ color: palettes.neutral[500] }}>Q</Text>';
    expect(fixed(read(`const A = () => <View style={{ backgroundColor: 'rgba(245, 147, 0, 0.08)' }}>${quote}</View>;`)[0])).toBe(true);
    expect(fixed(read(`const TINT = 'rgba(245,147,0,.08)';\nconst A = () => <View style={{ backgroundColor: TINT }}>${quote}</View>;`)[0])).toBe(true);
    // At 1 it is a fixed fill, and a black or white one is a scrim.
    expect(fixed(read(`const A = () => <View style={{ backgroundColor: 'rgba(245, 147, 0, 1)' }}>${quote}</View>;`)[0])).toBe(false);
    expect(
      fixed(read(`const A = () => <View><Image /><View style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}><Text style={{ color: 'white' }}>3</Text></View></View>;`)[0])
    ).toBe(false);
  });
});

describe('the fixed colours left', () => {
  it.each(FIXED_ALLOWED.map((entry) => [entry.reason, entry] as const))('are still there: %s', (_reason, entry) => {
    expect(FILES.find(({ file }) => file === entry.file)?.text).toContain(entry.match);
  });
});
