/**
 * Automation keeps amber for its one action and for progress (visual audit,
 * Wave 3f, 13 Dec 2026).
 *
 * The area drew its section labels ("WHEN", "IF", "THEN"), its "open" links and
 * each dependency's step in amber, mostly as `tokens.color.primary[600]` in a
 * style, which no class guard reads (VI-005, VI-060, VI-066). The labels are
 * neutral now, and the links neutral with a ListRow's faint chevron. What is
 * left is the loading spinner: progress, which amber may mark (OD-2). A screen's
 * one action is a `Button`, whose fill is the amber-fills guard's. A new amber
 * colour in these files fails here, however it is written.
 *
 * The hub also opens the ready-made automations from one place. Its "Browse
 * ready-made ones" card opened the same screen as "Create an automation", one
 * above the other (VI-054); the roadmap asked for it to go.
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

/** Every screen and component of the area. */
const AREA = [
  ...filesUnder(path.join(SRC, 'app', 'automation')),
  ...filesUnder(path.join(SRC, 'components', 'automation')),
];

const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

/** Amber, however a file writes it: a class, a token's step, the brand tone, the palette or the hex. */
const AMBER = /\b(?:text|bg|border)-primary-\d+|\bprimary\[\d+\]|tone="brand"|palettes\.primary\b|#F59300|#FFA600/i;

/** A loading spinner: progress, which amber may mark (OD-2). */
const SPINNER = /<ActivityIndicator\b/;

const LINES = AREA.flatMap((file) =>
  blankComments(fs.readFileSync(file, 'utf8'))
    // `\r?`: the checkout is CRLF.
    .split(/\r?\n/)
    .map((text, index) => ({ file: name(file), line: index + 1, text: text.trim() }))
    .filter(({ text }) => AMBER.test(text))
);

describe('amber in Automation', () => {
  it('reads every screen and component of the area', () => {
    // A sweep that found no files would pass every check below.
    expect(AREA.length).toBeGreaterThanOrEqual(15);
  });

  it('knows amber however it is written', () => {
    for (const sample of [
      'style={{ color: tokens.color.primary[600] }}',
      'className="text-[11px] font-bold text-primary-500"',
      '<Icon name="add" tone="brand" />',
      'color: palettes.primary[500]',
    ]) {
      expect(AMBER.test(sample)).toBe(true);
    }
    expect(AMBER.test('style={{ color: tokens.color.text.secondary }}')).toBe(false);
  });

  it('is only a loading spinner', () => {
    const unexplained = LINES.filter(({ text }) => !SPINNER.test(text));
    expect(unexplained.map(({ file, line, text }) => `${file}:${line} ${text}`)).toEqual([]);
  });
});

describe('the Automations hub', () => {
  const HUB = withoutComments(fs.readFileSync(path.join(SRC, 'app', 'automation', 'index.tsx'), 'utf8'));

  it('opens the ready-made automations from its one action, not twice', () => {
    expect(HUB.match(/\breadyMadeAddress\(/g) ?? []).toHaveLength(1);
    expect(HUB).not.toMatch(/\/automation\/templates/);
    expect(HUB).toMatch(/label="Create an automation"/);
    expect(HUB).not.toMatch(/Browse ready-made/);
  });
});
