/**
 * Faint is never a word (visual audit, Wave 4c: VI-006).
 *
 * Faint grey `#9BA3B8` is 2.30–2.52:1 in light and 3.25:1 in dark, under the
 * 4.5:1 a word needs. The audit's remedy: keep faint for what is not text (a
 * divider, a chevron, a disabled glyph) and draw the smallest readable words in
 * muted. 527 words were faint: 489 through the class, 32 through
 * `tokens.color.text.disabled` (faint under another name) and 6 in the palette's
 * step 400, the received chat bubble's time among them.
 *
 * Muted itself read 4.40:1 on the muted surface, so its palette step darkens from
 * `#6B7280` to `#686F7C`: a change no eye can see (ΔE 1.4) that clears 4.5:1 on
 * every surface a word sits on.
 *
 * This reads every Text in the app through the reader that writes a file's
 * constants out, and fails on one drawn faint, but the date picker's days out of
 * range, which are disabled.
 */
import { schemeColours } from '@/design-system';
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { blankComments, withoutComments } from '@/lib/__tests__/support/source-text';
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

/** Faint, however a file writes it: the class, the token under its other name, the palette's pale steps, the hex. */
const FAINT =
  /\btext-content-faint\b|\bcolor\.text\.disabled\b|\bcontent-faint\b|\b(?:neutral|neutralLight)\[(?:300|400)\]|#9BA3B8|#9CA3AF|#C8CCD8/i;

/** A tag that draws words. */
const WORDS = /^(?:Text|Animated\.Text|AnimatedText)$/;

/** Faint words left as they are, and why. Each must still be there: a fixed one is struck from here. */
const DISABLED: { file: string; match: string; reason: string }[] = [
  {
    file: 'components/DatePickerInput.tsx',
    match: "'text-content-faint opacity-40'",
    reason: 'a day out of range, which cannot be chosen: a disabled part, which needs no contrast (WCAG 1.4.3)',
  },
];

const faintWords = (source: string, file: string) =>
  // Comments are blanked, not removed, so a site's line is the file's.
  readJsxColours(blankComments(source), file).filter((site) => WORDS.test(site.tag) && FAINT.test(site.colour));

const FILES = filesUnder(SRC)
  .filter((file) => file.endsWith('.tsx'))
  .map((file) => ({ file: path.relative(SRC, file).replace(/\\/g, '/'), text: fs.readFileSync(file, 'utf8') }));

describe('muted and faint', () => {
  it.each(['light', 'dark'] as const)('muted reads on every surface a word sits on, in the %s scheme', (scheme) => {
    const colours = schemeColours[scheme];
    for (const surface of ['surface-background', 'surface-card', 'surface-muted'] as const) {
      expect(contrast(colours['content-muted'], colours[surface])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['light', 'dark'] as const)('faint does not, in the %s scheme, so it is never a word', (scheme) => {
    const colours = schemeColours[scheme];
    expect(contrast(colours['content-faint'], colours['surface-card'])).toBeLessThan(4.5);
  });

  it('is not a tone `Text` offers', () => {
    // TypeScript refuses `<Text tone="faint">` now; this says why the tone went.
    expect(withoutComments(fs.readFileSync(path.join(SRC, 'components/Text.tsx'), 'utf8'))).not.toMatch(/content-faint/);
  });
});

describe('faint as a word', () => {
  it('is found however a file writes it', () => {
    const cases: [string, number][] = [
      ['<Text className="text-xs text-content-faint">Note</Text>', 1],
      ['<Text style={{ color: tokens.color.text.disabled }}>Owner</Text>', 1],
      ['const quiet = mine ? own.quiet : palettes.neutral[400]; const A = () => <Text style={{ color: quiet }}>9:41</Text>;', 1],
      ["<Text className={`text-xs ${done ? 'text-content-strong' : 'text-content-faint'}`}>Step</Text>", 1],
      // Muted passes; faint that is not a word passes.
      ['<Text className="text-xs text-content-muted">Note</Text>', 0],
      ['<Text style={{ color: tokens.color.text.muted }}>Owner</Text>', 0],
      ['<Icon name="chevron-forward" size="xs" tone="faint" />', 0],
      ['<View style={{ width: 6, height: 6, backgroundColor: palettes.neutral[400] }} />', 0],
    ];
    for (const [source, count] of cases) expect(faintWords(source, 'case.tsx')).toHaveLength(count);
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

  it('is nowhere but a disabled part', () => {
    const left = FILES.flatMap(({ file, text }) =>
      faintWords(text, file)
        .filter((site) => !DISABLED.some((entry) => entry.file === file && site.attributes.includes(entry.match)))
        .map((site) => `${file}:${site.line} ${site.written}`)
    );
    expect(left).toEqual([]);
  });

  it.each(DISABLED.map((entry) => [entry.reason, entry] as const))('still has what it leaves: %s', (_reason, entry) => {
    const file = FILES.find(({ file: name }) => name === entry.file);
    expect(file?.text).toContain(entry.match);
  });
});
