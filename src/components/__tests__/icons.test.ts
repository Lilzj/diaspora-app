/**
 * Icons are drawn by `Icon`, not by emoji or text glyphs — visual audit, Wave 2c.
 *
 * The audit counted 819 emoji standing in for icons beside 652 Ionicons
 * (VI-010), emoji used as controls — a ⬜ checkbox, a 🎛 filter button, 📎 and
 * 🎤 in the composer (VI-084) — and text glyphs such as ✓ that took the
 * platform's default black and vanished in dark mode (VI-092). An emoji draws in
 * the font's own colours, so it cannot take a tone, cannot follow the colour
 * scheme, changes between Android versions and grows with the text beside it.
 * At the start of Wave 2c there were 921 emoji and 126 glyph icons in 205 files,
 * a fifth of them in data: category, badge and reaction maps that the screens
 * printed inside a `Text`.
 *
 * Every one now draws through `Icon`, or is gone where it only decorated a
 * sentence. This fails on an emoji or a glyph icon anywhere in `src/` outside
 * tests, except:
 *   - country flags (two regional-indicator letters): no icon set has them, and
 *     a flag is the country's own mark rather than a picture of an idea;
 *   - ©, ® and ™, which are text;
 *   - the files in `ALLOWED`, each with its reason.
 */
import { blankComments } from '@/lib/__tests__/support/source-text';

/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as {
  readdirSync: (p: string, o: { withFileTypes: true }) => { name: string; isDirectory: () => boolean }[];
  readFileSync: (p: string, enc: string) => string;
};
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
  sep: string;
};

const SRC = path.join(process.cwd(), 'src');

/**
 * One emoji or glyph icon: a flag (two regional indicators, let through below), a
 * pictograph with any variation selector, keycap, skin tone or ZWJ sequence, or
 * one of the text glyphs that stood in for icons.
 */
const ICON_CHARACTER =
  /\p{RI}\p{RI}|\p{Extended_Pictographic}(?:️|⃣|\p{EMod}|‍\p{Extended_Pictographic}️?)*|[✓✔✕✖✗✘★☆▼▲▾▴▸◂↗]/gu;

const FLAG = /^\p{RI}\p{RI}$/u;
const TEXT_SYMBOLS = new Set(['©', '®', '™']);

/** Files that may hold emoji, and why. Each must still hold some, or the entry is stale. */
const ALLOWED: Record<string, string> = {
  'lib/platform/served-icon.ts':
    'Older catalogue rows still carry an emoji where newer ones name an icon; the map from those emoji to icon names has to spell them.',
  'store/location.ts': 'The 🌍 that fills the flag slot for a place with no country flag, beside the flags themselves.',
};

interface Source {
  name: string;
  code: string;
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks', '__mocks__'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.(tsx?|jsx?)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name) ? [full] : [];
  });
}

const FILES: Source[] = sourceFiles(SRC).map((file) => ({
  name: path.relative(SRC, file).split(path.sep).join('/'),
  code: blankComments(fs.readFileSync(file, 'utf8')),
}));

/** `file:line character` for every emoji or glyph icon in code, flags and text symbols aside. */
function iconCharacters(files: Source[]): string[] {
  return files.flatMap(({ name, code }) =>
    code.split('\n').flatMap((line, index) =>
      [...line.matchAll(ICON_CHARACTER)]
        .map((match) => match[0])
        .filter((found) => !FLAG.test(found) && !TEXT_SYMBOLS.has(found.replace(/️/g, '')))
        .map((found) => `${name}:${index + 1} ${found}`),
    ),
  );
}

/** A Text whose whole content is one arrow or menu glyph, written plainly or as a `{'…'}` string. */
const GLYPH_ONLY_TEXT = /<Text\b[^>]*>\s*(?:\{\s*['"])?([›‹←→↑↓⋮⋯])(?:['"]\s*\})?\s*<\/Text>/g;

function glyphOnlyTexts(files: Source[]): string[] {
  return files.flatMap(({ name, code }) =>
    [...code.matchAll(GLYPH_ONLY_TEXT)].map(
      (match) => `${name}:${code.slice(0, match.index).split('\n').length} ${match[1]}`,
    ),
  );
}

describe('icons', () => {
  it('are drawn by Icon: no emoji or glyph icon in the app, outside the allowed files', () => {
    const offenders = iconCharacters(FILES.filter(({ name }) => !(name in ALLOWED)));
    expect(offenders).toEqual([]);
  });

  it('read the whole app, and each allowed file still needs its exception', () => {
    expect(FILES.length).toBeGreaterThan(900);
    const stale = Object.keys(ALLOWED).filter((name) => {
      const file = FILES.find((source) => source.name === name);
      return !file || iconCharacters([file]).length === 0;
    });
    expect(stale).toEqual([]);
  });

  // A guard that finds nothing passes. These show what it catches and what it lets through.
  it('catches emoji and glyph icons in each form, and lets flags and text through', () => {
    const caught = (code: string) => iconCharacters([{ name: 'sample.tsx', code }]);

    expect(caught("<Text>📍 Port Louis</Text>")).toEqual(['sample.tsx:1 📍']);
    expect(caught("const done = '✅';")).toEqual(['sample.tsx:1 ✅']);
    expect(caught("title: '⚠️ Check this'")).toEqual(['sample.tsx:1 ⚠️']);
    expect(caught("<Text>👨‍👩‍👧</Text>")).toEqual(['sample.tsx:1 👨‍👩‍👧']);
    expect(caught("{open ? '▲' : '▼'}")).toEqual(['sample.tsx:1 ▲', 'sample.tsx:1 ▼']);
    expect(caught("<Text>✓ Verified</Text>\n<Text>✕</Text>\n'★★★☆☆'")).toHaveLength(7);

    expect(caught("label: 'Mauritius 🇲🇺'")).toEqual([]);
    expect(caught("attribution: 'Map data © Google'")).toEqual([]);
    expect(caught("`${town} · ${distance}`\n'• Bullet'\n'Open →'")).toEqual([]);
  });

  // Arrows and ellipses are text inside a sentence ("Open →", "View profile ›"),
  // so the character alone cannot be the rule. A Text that holds nothing else is
  // an icon: a row's ›, a back ←, a ⋮ menu. 37 of them became Icons in Wave 2c.
  it('has no Text that holds only an arrow or a menu glyph', () => {
    expect(glyphOnlyTexts(FILES)).toEqual([]);
  });

  it('tells a glyph-only Text from an arrow in a sentence', () => {
    const found = (code: string) => glyphOnlyTexts([{ name: 'sample.tsx', code }]);
    expect(found('<Text className="text-content-faint">›</Text>')).toEqual(['sample.tsx:1 ›']);
    expect(found('<Text className="text-xl">\n  {"←"}\n</Text>')).toEqual(['sample.tsx:1 ←']);
    expect(found("<Text>{'⋮'}</Text>")).toEqual(['sample.tsx:1 ⋮']);
    expect(found('<Text className="font-bold">How it is doing ›</Text>')).toEqual([]);
    expect(found('<Text>Open →</Text>')).toEqual([]);
  });

  it('ignores emoji in comments, which nobody sees', () => {
    const code = blankComments("// 📍 was the old pin\nconst pin = 'location-outline'; /* ✅ */");
    expect(iconCharacters([{ name: 'sample.tsx', code }])).toEqual([]);
  });
});
