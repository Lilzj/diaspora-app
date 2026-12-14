/**
 * Marketplace and Create keep amber for position, and nothing else (visual audit,
 * Wave 3e, 13 Dec 2026).
 *
 * The area drew labels, links, a banner and a button repeated on every card in
 * amber (VI-037, VI-060, VI-066). What is left is listed below, each with why: a
 * gallery's dot for the photo on show is position, which amber may mark (OD-2).
 * A listing's price was left amber for the owner's decision about money's
 * colour; on 14 Dec it went ink, as every price in a list or on a card (VI-076).
 * A new amber class in these files fails here, and so does an entry whose amber
 * has gone, so the list stays true.
 *
 * The listing screen and the wizard's last step are too heavy to render in a
 * test, so this reads the source, as the hex-literals guard does. The Create
 * menu and Charitable Causes are also rendered, in their own tests.
 */
import { blankComments } from '@/lib/__tests__/support/source-text';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync: (p: string, enc: string) => string };
const path = require('path') as { join: (...parts: string[]) => string };

const SRC = path.join(process.cwd(), 'src');

/** The area's screens, and the card they show listings with. */
const AREA = [
  'app/(tabs)/create.tsx',
  'app/listing-success.tsx',
  'app/marketplace/create.tsx',
  'app/marketplace/[id].tsx',
  'app/marketplace/edit/[id].tsx',
  'app/marketplace/swap-create.tsx',
  'app/marketplace/donation-causes.tsx',
  'components/MarketplaceCard.tsx',
];

interface Left {
  file: string;
  /** The classes of the amber element, as its line writes them. */
  classes: string;
  count: number;
  reason: string;
}

const LEFT: Left[] = [
  {
    file: 'app/marketplace/[id].tsx',
    classes: 'w-4 bg-primary-500',
    count: 1,
    reason: 'The gallery’s dot for the photo on show: position, drawn as on the event and housing screens (OD-2).',
  },
];

const AMBER = /\b(?:text|bg|border)-primary-\d+/;

const LINES = AREA.flatMap((file) =>
  blankComments(fs.readFileSync(path.join(SRC, file), 'utf8'))
    .split('\n')
    .map((text, index) => ({ file, line: index + 1, text: text.trim() }))
    .filter(({ text }) => AMBER.test(text))
);

const explains = (entry: Left, line: { file: string; text: string }) =>
  entry.file === line.file && line.text.includes(entry.classes);

describe('amber in Marketplace and Create', () => {
  it('is only the photo on show', () => {
    const unexplained = LINES.filter((line) => !LEFT.some((entry) => explains(entry, line)));
    expect(unexplained.map(({ file, line, text }) => `${file}:${line} ${text}`)).toEqual([]);
  });

  it('is listed only where it still is, as often as it is', () => {
    const wrong = LEFT.map((entry) => ({ entry, found: LINES.filter((line) => explains(entry, line)).length }))
      .filter(({ entry, found }) => found !== entry.count)
      .map(({ entry, found }) => `${entry.file} "${entry.classes}": listed ${entry.count}, found ${found}`);
    expect(wrong).toEqual([]);
  });

  it('carries a reason for each', () => {
    for (const entry of LEFT) expect(entry.reason.length).toBeGreaterThan(30);
  });
});
