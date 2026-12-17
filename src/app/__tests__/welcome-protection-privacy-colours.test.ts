/**
 * Welcome, Protection and Privacy keep colour for what it means (visual audit,
 * Wave 3j, 14 Dec 2026).
 *
 * Three findings the register gives Wave 3 that no area PR took:
 *
 * - VI-033: Welcome told its three categories apart by amber, teal and
 *   info-blue discs, and drew "50+", "10k+" and "200+" in amber, success green
 *   and info blue. Status colours as decoration, after which colour stops
 *   meaning anything in particular. The icons and the figures are ink now.
 * - VI-042: Protection ended four of its five cards with an amber uppercase
 *   link. They are neutral now, with ListRow's faint chevron, as Wave 3 drew
 *   every "open" link.
 * - VI-049: Privacy's one amber button was "Notification settings": the
 *   screen's primary action was a way off it. Its three ways off are rows now,
 *   as Settings draws the same three.
 *
 * What amber is left on Welcome is named below with its reason, and must still
 * be there.
 */
import { withoutComments } from '@/lib/__tests__/support/source-text';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync: (p: string, enc: string) => string };
const path = require('path') as { join: (...parts: string[]) => string };

const SRC = path.join(process.cwd(), 'src');
const code = (file: string) => withoutComments(fs.readFileSync(path.join(SRC, file), 'utf8'));
/** Each line of a file without its comments, as written. */
const lines = (file: string) =>
  code(file)
    // `\r?`: the checkout is CRLF.
    .split(/\r?\n/)
    .map((text) => text.trim());

const WELCOME = 'app/(auth)/index.tsx';
const PROTECTION = 'app/wallet/protection.tsx';
const PRIVACY = 'app/profile/privacy-settings.tsx';

/** Amber, however a file writes it: a class, a token's step, the brand tone, the palette, the brand text, the hex. */
const AMBER =
  /\b(?:text|bg|border)-primary-\d+|\bprimary\[\d+\]|tone="brand"|palettes\.primary\b|\btext\.(?:brand|link)\b|\bcontent-(?:brand|link)\b|#F59300|#FFA600/i;

/** A status colour or teal, however a file writes it. */
const STATUS_OR_TEAL =
  /\bstatusColours\b|\b(?:text|bg|border)-(?:success|info|warning|error)-|\bcolor\.(?:success|info|warning|error)\b|\bpalettes\.secondary\b|\bsecondary\[\d+\]|\b(?:text|bg|border)-secondary-\d+/;

/** Welcome's amber, by the line it is on, and why. */
const WELCOME_AMBER: { match: string; reason: string }[] = [
  { match: 'shadowColor: palettes.primary[500],', reason: "the glow under Join your community, the screen's one primary action" },
  {
    match: 'Already have an account? <Text className="font-bold text-content-link">Sign in</Text>',
    reason: 'a link in the link colour: 6.29:1 on white, amber itself in dark (Wave 4b, VI-005)',
  },
];

describe('the patterns', () => {
  it('know amber, status colours and teal however they are written', () => {
    for (const sample of ['className="text-lg font-bold text-primary-500"', 'iconBg={palettes.primary[500]}']) {
      expect(AMBER.test(sample)).toBe(true);
    }
    for (const sample of [
      'iconBg={statusColours.info.solid}',
      'className="text-lg font-bold text-success-default"',
      'className="text-lg font-bold text-info-default"',
      'iconBg={palettes.secondary[500]}',
      'style={{ color: tokens.color.error.default }}',
    ]) {
      expect(STATUS_OR_TEAL.test(sample)).toBe(true);
    }
    expect(STATUS_OR_TEAL.test('className="text-lg font-bold text-content-primary"')).toBe(false);
    expect(AMBER.test('<Icon name={icon} size="xs" tone="primary" />')).toBe(false);
  });
});

describe('Welcome (VI-033)', () => {
  it('spends no status colour and no teal', () => {
    expect(lines(WELCOME).filter((text) => STATUS_OR_TEAL.test(text))).toEqual([]);
  });

  it('keeps amber for its one action, and names the rest', () => {
    const unexplained = lines(WELCOME).filter(
      (text) => AMBER.test(text) && !WELCOME_AMBER.some((entry) => text.includes(entry.match))
    );
    expect(unexplained).toEqual([]);
  });

  it.each(WELCOME_AMBER.map((entry) => [entry.reason, entry] as const))('still has what it leaves: %s', (_reason, entry) => {
    expect(code(WELCOME)).toContain(entry.match);
  });
});

describe('Protection (VI-042)', () => {
  it('draws no amber and no uppercase link', () => {
    expect(lines(PROTECTION).filter((text) => AMBER.test(text))).toEqual([]);
    // The one uppercase line left is the development note's eyebrow, which a
    // release build does not draw.
    expect(lines(PROTECTION).filter((text) => /\buppercase\b/.test(text))).toEqual([
      'className="text-[11px] font-bold uppercase tracking-widest mb-2"',
    ]);
  });

  it('ends a card that opens something with a neutral link and a chevron', () => {
    // In order: the link's label, its neutral colour, its words, its chevron.
    expect(code(PROTECTION)).toMatch(
      /accessibilityLabel=\{item\.action\.label\}[\s\S]*?color: tokens\.color\.text\.secondary[\s\S]*?\{item\.action\.label\}\s*<\/Text>\s*<Icon name="chevron-forward" size="xs" tone="faint"/
    );
  });
});

describe('Privacy (VI-049)', () => {
  it('has no primary button: its three ways off are rows', () => {
    const screen = code(PRIVACY);
    expect(screen).not.toMatch(/<Button\b/);
    expect(lines(PRIVACY).filter((text) => AMBER.test(text))).toEqual([]);
    // Each route inside a `<ListRow … />`, read up to the tag's own end.
    for (const route of ['/settings/notifications', '/settings/data-export', '/settings/delete-account']) {
      expect(screen).toMatch(new RegExp(`<ListRow(?:(?!<ListRow|/>)[\\s\\S])*?router\\.push\\('${route}'\\)`));
    }
  });
});
