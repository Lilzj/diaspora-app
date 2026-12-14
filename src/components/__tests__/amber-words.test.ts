/**
 * Amber words are the brand text colour (visual audit, Wave 4b: VI-005).
 *
 * Brand amber as a word is 2.32:1 on white, under the 4.5:1 words need. The
 * scheme has a brand text colour for it: `text-content-brand` and
 * `text-content-link` (`tokens.color.text.brand` and `.link`) are amber's dark
 * step in light mode, `#924F00`, 6.29:1, and amber itself in dark, where it reads
 * at about 7:1. Waves 2 and 3 took amber off labels and chips; what was left were
 * words that should keep the brand: links (Sign in, Forgot password?, the terms,
 * See all, Load more, Edit, Change…), progress (tours finished, a draft's share,
 * a wizard's step, the coach mark's "STEP 1 OF 3"), a quoted message's author,
 * amber through a constant that no line search saw, and a few labels, values and
 * an initial that were never brand at all and are neutral now.
 *
 * This reads every `Text` in the app, following a colour through the constants a
 * file names it by, and fails on one drawn in amber. Amber stays for fills, marks
 * and progress graphics (OD-2): spinners, bars, dots and the map's routes are not
 * words.
 */
import { schemeColours } from '@/design-system';
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { blankComments } from '@/lib/__tests__/support/source-text';
import { contrast } from '@/lib/__tests__/support/contrast';
import { readJsxColours } from '@/lib/__tests__/support/jsx-colours';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync: (p: string, enc: string) => string };
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

const SRC = path.join(process.cwd(), 'src');

/** Amber, however a file writes it, other than the brand text colour. */
const AMBER = /\btext-primary-\d+\b|\bprimary\[\d+\]|\bpalettes\.primary\b|\bprimaryPalette\b|#F59300|#FFA600/i;

/** A tag that draws words. */
const WORDS = /^(?:Text|Animated\.Text|AnimatedText)$/;

const amberWords = (source: string, file: string) =>
  // Comments are blanked, not removed, so a site's line is the file's.
  readJsxColours(blankComments(source), file)
    .filter((site) => WORDS.test(site.tag) && AMBER.test(site.colour))
    .map((site) => `${file}:${site.line} ${site.written}`);

const FILES = filesUnder(SRC)
  .filter((file) => file.endsWith('.tsx'))
  .map((file) => ({ file: path.relative(SRC, file).replace(/\\/g, '/'), text: fs.readFileSync(file, 'utf8') }));

describe('the brand text colour', () => {
  it.each(['light', 'dark'] as const)('reads on every surface words sit on, in the %s scheme', (scheme) => {
    const colours = schemeColours[scheme];
    for (const word of ['content-brand', 'content-link'] as const) {
      for (const surface of ['surface-background', 'surface-card', 'surface-muted'] as const) {
        expect(contrast(colours[word], colours[surface])).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('is not amber’s own step in light mode, where amber as a word fails', () => {
    expect(contrast('#F59300', schemeColours.light['surface-card'])).toBeLessThan(3);
    expect(schemeColours.light['content-brand']).not.toBe('#F59300');
  });
});

describe('amber as a word', () => {
  it('is found however a file writes it', () => {
    const cases: [string, number][] = [
      ['<Text className="font-bold text-primary-500">Sign in</Text>', 1],
      ['<Text style={{ color: tokens.color.primary[600] }}>Change</Text>', 1],
      ['const accent = palettes.primary[500]; const A = () => <Text style={{ color: accent, fontSize: 11 }}>Name</Text>;', 1],
      ["<Text style={{ color: mine ? 'rgba(0,0,0,0.5)' : tokens.color.primary[500] }}>9:41</Text>", 1],
      ["<Text style={[styles.label, { color: mine ? '}, ' : palettes.primary[500] }]}>Ade</Text>", 1],
      // A longer name that ends in `color` is not the text colour.
      ['<Text style={{ textDecorationColor: palettes.primary[500] }}>Ade</Text>', 0],
      // The brand text colour passes; amber that is not a word passes.
      ['<Text className="font-bold text-content-link">Sign in</Text>', 0],
      ['<Text style={{ color: tokens.color.text.brand }}>2/8</Text>', 0],
      ['<ActivityIndicator color={tokens.color.primary[500]} />', 0],
      ['<View style={{ backgroundColor: palettes.primary[500] }} />', 0],
    ];
    for (const [source, count] of cases) expect(amberWords(source, 'case.tsx')).toHaveLength(count);
  });

  it('reads the whole app', () => {
    // A walk that read nothing would pass the next check.
    expect(FILES.length).toBeGreaterThan(500);
    const texts = FILES.reduce(
      (sum, { file, text }) => sum + readJsxColours(blankComments(text), file).filter((site) => WORDS.test(site.tag)).length,
      0
    );
    // 3,876 on 14 Dec 2026.
    expect(texts).toBeGreaterThan(3500);
  });

  it('is nowhere', () => {
    expect(FILES.flatMap(({ file, text }) => amberWords(text, file))).toEqual([]);
  });
});
