/**
 * The radius scale and the shadows are ordered steps (VI-018, VI-029; the owner's go-ahead, 17 Dec 2026).
 *
 * Radius: plain `rounded` was 4 px, below `rounded-sm` at 8 px, so the name said
 * smaller where the corner was larger; and `rounded-2xl` and `rounded-3xl` were
 * both 24 px. Every bare `rounded` moved to `rounded-xs` and every `3xl` to
 * `2xl`, the same sizes, so nothing changed on screen. Then `DEFAULT` took 10 px,
 * between `sm` and `md` where Tailwind's order puts it, and `3xl` 32 px.
 *
 * Shadows: 26 classes used Tailwind's stock shadows, and eight styles wrote
 * their own elevation, from 2 to 24, beside four tokens nothing but `Card` used.
 * The classes are now the tokens (`shadow-sm`, `shadow-card`, `shadow-elevated`,
 * `shadow-floating`); NativeWind gives each the token's elevation on Android, so
 * `shadow`, `shadow-sm` and `shadow-md` draw as they did and only the three larger
 * ones moved, to 12. Six of the styles take a token's elevation now; the other
 * two are not shadows, and are listed.
 */
import path from 'path';
import { filesUnder, sourceOf } from '@/lib/__tests__/support/screen-files';
import { withoutComments } from '@/lib/__tests__/support/source-text';
import { radius, shadow } from '@/design-system/tokens';
import { tailwindTheme } from '@/design-system/theme-export';

const SRC = path.join(process.cwd(), 'src');
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

/** Tailwind's order for the radius keys: each step is larger than the one before. */
const RADIUS_ORDER = ['none', 'xs', 'sm', 'DEFAULT', 'md', 'lg', 'xl', '2xl', '3xl', 'full'] as const;
const SHADOW_ORDER = ['sm', 'card', 'elevated', 'floating'] as const;

/** An elevation written as a number, allowed only where it is not a shadow. */
const ELEVATION_ALLOWED: { file: string; elevation: number; why: string }[] = [
  { file: 'app/(auth)/index.tsx', elevation: 4, why: "Welcome's amber glow under its one action, a brand moment" },
  {
    file: 'components/explore/ProgressiveUnlockCard.tsx',
    elevation: 24,
    why: 'orders the banner above the screen on Android; the wrapper has no fill and casts no shadow',
  },
];

const SIDES = '(?:-(?:t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee))?';
const BARE_RADIUS = new RegExp(`(?<![\\w-])rounded${SIDES}(?![\\w-])`);
const RADIUS_3XL = new RegExp(`(?<![\\w-])rounded${SIDES}-3xl(?![\\w-])`);
const STOCK_SHADOW = /(?<![\w-])shadow(?:-(?:md|lg|xl|2xl|inner))?(?![\w-])/;
/** Class-shaped literals only: a sentence that says "rounded" is not a class. */
const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
const CLASS_WORD = /^[a-z0-9:[\]#/.%!-]+$/;

function classLists(code: string): string[] {
  return [...code.matchAll(LITERAL)]
    .map((match) => match[0].slice(1, -1).replace(/\$\{[^}]*\}/g, ' '))
    .filter((body) => {
      const words = body.split(/\s+/).filter(Boolean);
      return words.length > 0 && words.every((word) => CLASS_WORD.test(word)) && words.some((word) => /[-:]/.test(word));
    });
}

const files = [
  ...filesUnder(path.join(SRC, 'app')),
  ...filesUnder(path.join(SRC, 'components')),
  ...filesUnder(path.join(SRC, 'providers')),
].filter((file) => file.endsWith('.tsx'));
const sources = files.map((file) => ({ file: name(file), code: withoutComments(sourceOf(file)) }));

describe('radius and shadows are ordered steps (VI-018, VI-029)', () => {
  it('orders the radius scale as Tailwind names it', () => {
    const steps = RADIUS_ORDER.map((key) => radius[key]);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(new Set(steps).size).toBe(steps.length);
  });

  it('orders the four shadows, and exports each as a class with its elevation', () => {
    const elevations = SHADOW_ORDER.map((key) => shadow[key].elevation);
    expect(elevations).toEqual([...elevations].sort((a, b) => a - b));
    const theme = tailwindTheme();
    expect(Object.keys(theme.boxShadow).sort()).toEqual([...SHADOW_ORDER].sort());
    for (const key of SHADOW_ORDER) expect(theme.elevation[key]).toBe(String(shadow[key].elevation));
  });

  it('reads the classes of every screen and component', () => {
    // A reader that found nothing would pass everything.
    expect(sources.flatMap(({ code }) => classLists(code)).length).toBeGreaterThan(3000);
  });

  it('names a step for every corner: no bare `rounded`, no `3xl`', () => {
    const found = sources.flatMap(({ file, code }) =>
      classLists(code)
        .filter((list) => BARE_RADIUS.test(list) || RADIUS_3XL.test(list))
        .map((list) => `${file}: "${list.trim()}"`)
    );
    expect(found).toEqual([]);
  });

  it('draws shadows only from the tokens', () => {
    const found = sources.flatMap(({ file, code }) =>
      classLists(code)
        .filter((list) => STOCK_SHADOW.test(list))
        .map((list) => `${file}: "${list.trim()}"`)
    );
    expect(found).toEqual([]);
  });

  it('takes every elevation from a token, but the two that are not shadows', () => {
    const found = sources.flatMap(({ file, code }) =>
      [...code.matchAll(/\belevation:\s*([1-9]\d*)/g)]
        .map((match) => Number(match[1]))
        .filter((elevation) => !ELEVATION_ALLOWED.some((entry) => entry.file === file && entry.elevation === elevation))
        .map((elevation) => `${file}: elevation ${elevation}`)
    );
    expect(found).toEqual([]);
    // Each exception is still there, so the list stays true.
    for (const entry of ELEVATION_ALLOWED) {
      const code = sources.find(({ file }) => file === entry.file)?.code ?? '';
      expect([entry.file, new RegExp(`\\belevation:\\s*${entry.elevation}\\b`).test(code)]).toEqual([entry.file, true]);
    }
  });

  it('would have caught the classes and literals it replaced', () => {
    expect(BARE_RADIUS.test('bg-surface-muted px-2 py-0.5 rounded')).toBe(true);
    expect(BARE_RADIUS.test('rounded-t w-full')).toBe(true);
    expect(RADIUS_3XL.test('bg-surface-card rounded-t-3xl -mt-6')).toBe(true);
    expect(STOCK_SHADOW.test('w-9 h-9 rounded-full items-center justify-center shadow')).toBe(true);
    expect(STOCK_SHADOW.test('absolute bottom-20 self-center shadow-md')).toBe(true);
    expect(BARE_RADIUS.test('rounded-xs rounded-full rounded-t-2xl')).toBe(false);
    expect(STOCK_SHADOW.test('shadow-sm shadow-card shadow-elevated shadow-floating shadow-none')).toBe(false);
    expect(classLists('const note = "amounts are rounded down";')).toEqual([]);
  });
});
