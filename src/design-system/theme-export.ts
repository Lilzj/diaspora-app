/**
 * `tokens.ts`, rendered into the two shapes the class system needs.
 *
 * NativeWind reads colours from CSS variables in `global.css` and everything
 * else from `tailwind.config.js`. Neither can import TypeScript, so both are
 * generated from here: `npm run tokens:sync` writes them, and
 * `theme-sync.test.ts` fails if what is on disk differs from what this renders.
 */
import {
  fontFamily,
  namedTextSizes,
  palettes,
  radius,
  schemeColours,
  shadow,
  spacing,
  statusColours,
  typography,
  type SchemeColourRole,
} from './tokens';

type Scheme = 'light' | 'dark';

/** `#RRGGBB` as the space-separated channels Tailwind's `<alpha-value>` needs. */
export function channels(hex: string): string {
  const match = /^#([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})$/.exec(hex);
  if (!match) throw new Error(`Not a #RRGGBB colour: ${hex}`);
  return match.slice(1).map((pair) => parseInt(pair, 16)).join(' ');
}

const isHex = (value: string) => /^#[0-9A-Fa-f]{6}$/.test(value);

/**
 * One scheme's CSS variables, `--color-<role>`. A hex value becomes channels so
 * classes take an opacity modifier; anything else (the scrim, whose opacity
 * differs by scheme) is written whole.
 */
export function cssVariables(scheme: Scheme): Record<string, string> {
  return Object.fromEntries(
    Object.entries(schemeColours[scheme]).map(([role, value]) => [
      `--color-${role}`,
      isHex(value) ? channels(value) : value,
    ])
  );
}

export const GENERATED_START =
  '/* tokens:start: generated from src/design-system/tokens.ts by `npm run tokens:sync`. Do not edit by hand. */';
export const GENERATED_END = '/* tokens:end */';

/**
 * A CSS comment, assembled rather than written inside a template literal: the
 * guards' comment reader (scripts/source-text.js) takes a slash-star that
 * follows a `${}` in a template for the start of a real comment.
 */
const cssComment = (text: string) => ['/*', text, '*/'].join(' ');

function variableLines(scheme: Scheme, indent: string): string[] {
  const roles = schemeColours[scheme] as Record<string, string>;
  const vars = cssVariables(scheme);
  const width = Math.max(...Object.keys(vars).map((name) => name.length + 1));
  return Object.entries(vars).map(([name, value]) => {
    const hex = roles[name.slice('--color-'.length)];
    const declaration = `${`${name}:`.padEnd(width)} ${value};`;
    return isHex(hex) ? indent + declaration.padEnd(width + 16) + ' ' + cssComment(hex) : indent + declaration;
  });
}

/** The block between the markers in `global.css`. */
export function renderCssBlock(): string {
  return [
    GENERATED_START,
    '@layer base {',
    '  :root {',
    ...variableLines('light', '    '),
    '  }',
    '',
    '  @media (prefers-color-scheme: dark) {',
    '    :root {',
    ...variableLines('dark', '      '),
    '    }',
    '  }',
    '}',
    GENERATED_END,
  ].join('\n');
}

const v = (role: SchemeColourRole) => `rgb(var(--color-${role}) / <alpha-value>)`;
const px = (value: number) => `${value}px`;

function statusClass(name: keyof typeof statusColours) {
  const s = statusColours[name];
  return {
    default: v(name),
    // Fixed, for a fill with white text on it (a danger button, a badge):
    // `default` lightens in dark mode, and white on it would not read.
    solid: s.solid,
    surface: s.surface,
    darkDefault: s.dark,
    darkSurface: s.darkSurface,
  };
}

type TextStyle = { fontSize: number; lineHeight: number; letterSpacing?: number };

function textSize(style: TextStyle): [string, Record<string, string>] {
  const extra: Record<string, string> = { lineHeight: px(style.lineHeight) };
  if (style.letterSpacing) extra.letterSpacing = px(style.letterSpacing);
  return [px(style.fontSize), extra];
}

/** The token text styles as `text-<group>-<size>` classes, beside Tailwind's named sizes. */
function tokenTextSizes(): Record<string, [string, Record<string, string>]> {
  const out: Record<string, [string, Record<string, string>]> = {};
  for (const [group, sizes] of Object.entries(typography)) {
    if ('fontSize' in sizes) {
      out[group] = textSize(sizes);
      continue;
    }
    for (const [size, style] of Object.entries(sizes as Record<string, TextStyle>)) {
      out[`${group}-${size}`] = textSize(style);
    }
  }
  return out;
}

/** `theme.extend` for `tailwind.config.js`, as plain JSON. */
export function tailwindTheme() {
  return {
    colors: {
      surface: {
        background: v('surface-background'),
        card: v('surface-card'),
        muted: v('surface-muted'),
        elevated: v('surface-elevated'),
        inverse: v('surface-inverse'),
      },
      content: {
        primary: v('content-primary'),
        strong: v('content-strong'),
        secondary: v('content-secondary'),
        tertiary: v('content-tertiary'),
        muted: v('content-muted'),
        faint: v('content-faint'),
        inverse: v('content-inverse'),
        brand: v('content-brand'),
        link: v('content-link'),
      },
      'on-primary': v('on-primary'),
      faint: v('faint'),
      subtle: v('subtle'),
      line: v('line'),
      focus: v('focus'),
      money: v('money'),
      selection: {
        chip: v('selection-chip'),
        'on-chip': v('on-selection-chip'),
        indicator: v('selection-indicator'),
        control: v('selection-control'),
        'on-control': v('on-selection-control'),
      },
      scrim: 'var(--color-scrim)',
      chart: {
        1: v('chart-1'),
        2: v('chart-2'),
        3: v('chart-3'),
        4: v('chart-4'),
        5: v('chart-5'),
      },
      primary: palettes.primary,
      secondary: palettes.secondary,
      accent: palettes.accent,
      success: statusClass('success'),
      warning: statusClass('warning'),
      error: statusClass('error'),
      info: statusClass('info'),
      neutral: palettes.neutral,
      neutralDark: palettes.neutralDark,
    },
    fontSize: {
      ...Object.fromEntries(Object.entries(namedTextSizes).map(([name, style]) => [name, textSize(style)])),
      ...tokenTextSizes(),
    },
    spacing: Object.fromEntries(Object.entries(spacing).map(([key, value]) => [key, px(value)])),
    borderRadius: Object.fromEntries(Object.entries(radius).map(([key, value]) => [key, px(value)])),
    // The four shadow tokens as classes (VI-029): `shadow-sm`, `shadow-card`,
    // `shadow-elevated`, `shadow-floating`. NativeWind takes Android's elevation
    // from `elevation` under the same key as the box shadow.
    boxShadow: Object.fromEntries(
      Object.entries(shadow).map(([key, value]) => [
        key,
        `${value.shadowOffset.width}px ${value.shadowOffset.height}px ${value.shadowRadius}px rgba(0, 0, 0, ${value.shadowOpacity})`,
      ])
    ),
    elevation: Object.fromEntries(Object.entries(shadow).map(([key, value]) => [key, String(value.elevation)])),
    fontFamily: { mono: fontFamily.mono },
  };
}
