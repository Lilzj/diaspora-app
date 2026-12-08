/**
 * The type scale's floor and its weight cap — visual audit, Wave 1.
 *
 * The audit measured the app's type (VI-017): `text-[10px]` ×877, `[9px]` ×225,
 * `[8px]` ×56 beside the named sizes, which NativeWind's 14 px rem had already
 * shrunk to 10.5 and 12.25 px. 85 % of size declarations were 12.25 px or
 * smaller. The most common weight was 900 (`font-black`, ×1,537), ahead of
 * bold, so screens read as heavy and hierarchy had nothing left to climb.
 *
 * The rules now (audit T3, T4):
 *   - Nothing below 11 px. 11 px is for the uppercase micro-label alone;
 *     readable text starts at 12 (`text-xs`, now 12 px, or `Text`'s variants).
 *   - Weight stops at bold. 800 is for display numerals (balances, stats), and
 *     only through `Text`'s `numeral-*` variants or the `fontWeight.extrabold`
 *     token; nothing is 900.
 *
 * Wave 1 moved 1,170 sizes up to 11 px and 1,812 weights down to bold. This
 * keeps them there.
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
};

const SRC = path.join(process.cwd(), 'src');
/** The one file allowed a weight above bold: `Text`'s numeral variants. */
const TEXT_PRIMITIVE = path.join('components', 'Text.tsx');

interface Rule {
  name: string;
  pattern: RegExp;
  offends: (match: RegExpMatchArray) => boolean;
  allowIn?: string[];
}

const below11 = (m: RegExpMatchArray) => parseFloat(m[1]) < 11;

const FLOOR: Rule[] = [
  { name: 'text below 11 px', pattern: /(?<![\w-])text-\[(\d+(?:\.\d+)?)px\]/g, offends: below11 },
  { name: 'inline font size below 11 px', pattern: /\bfontSize:\s*(\d+(?:\.\d+)?)(?![\d.])/g, offends: below11 },
];

const WEIGHT: Rule[] = [
  { name: 'weight above bold', pattern: /(?<![\w-])font-(?:black|extrabold)(?![\w-])/g, offends: () => true, allowIn: [TEXT_PRIMITIVE] },
  { name: 'inline weight above bold', pattern: /\bfontWeight:\s*(['"]?)(?:800|900)\1/g, offends: () => true },
];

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
  name: path.relative(SRC, file),
  code: withoutComments(fs.readFileSync(file, 'utf8')),
}));

function offenders(rules: Rule[], files = FILES): string[] {
  const out: string[] = [];
  for (const { name, code } of files) {
    for (const rule of rules) {
      if (rule.allowIn?.includes(name)) continue;
      for (const match of code.matchAll(rule.pattern)) {
        if (rule.offends(match)) out.push(`${name}: ${rule.name} (${match[0]})`);
      }
    }
  }
  return out;
}

describe('the type scale', () => {
  it('has nothing below 11 px', () => {
    expect(offenders(FLOOR)).toEqual([]);
  });

  it('stops at bold outside the display numerals', () => {
    expect(offenders(WEIGHT)).toEqual([]);
  });
});

// A guard that finds nothing passes. These show it read the app and can find
// each thing it forbids.
describe('the type-scale guard', () => {
  it('read the whole app', () => {
    expect(FILES.length).toBeGreaterThan(300);
  });

  it('finds each forbidden form', () => {
    const sample = [
      {
        name: 'sample.tsx',
        code: [
          '<Text className="text-[10px] font-black" />',
          '<Text className="text-[10.5px] font-extrabold" />',
          "<Text style={{ fontSize: 9, fontWeight: '900' }} />",
          '<Text style={{ fontSize: 10, fontWeight: 800 }} />',
          '<Text className="text-[11px] font-bold" style={{ fontSize: 11, fontWeight: \'700\' }} />',
        ].join('\n'),
      },
    ];
    expect(offenders(FLOOR, sample)).toHaveLength(4);
    expect(offenders(WEIGHT, sample)).toHaveLength(4);
  });

  it('lets Text keep its numeral weight', () => {
    const text = FILES.find((file) => file.name === TEXT_PRIMITIVE);
    expect(text?.code).toContain('font-extrabold');
  });
});
