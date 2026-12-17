/**
 * Diaspora Platform — Design Tokens
 *
 * The single source of truth for every visual value, for both styling systems:
 *
 *   - `useTheme()` returns `lightTokens` / `darkTokens` below;
 *   - NativeWind classes resolve through `global.css` and `tailwind.config.js`,
 *     whose values are *generated* from this file by `npm run tokens:sync`.
 *     `theme-sync.test.ts` fails if either has drifted from what this file says.
 *
 * Change a value here, run `npm run tokens:sync`, and both systems change.
 * Never write a hex value or a pixel size outside `src/design-system/`;
 * `hex-literals.test.ts` and `type-scale.test.ts` hold the app to that.
 *
 * The brand rules these encode (owner decisions, 8 Dec 2026) are written up in
 * `docs/design/brand-usage.md`.
 */

// ---------------------------------------------------------------------------
// COLOUR PALETTE
// ---------------------------------------------------------------------------

const primaryPalette = {
  50: '#FFF8EB',
  100: '#FEEFC3',
  200: '#FDD98A',
  300: '#FCC052',
  400: '#FBA726',
  500: '#F59300', // Brand primary — Deep Amber
  600: '#D97D00',
  700: '#B56500',
  800: '#924F00',
  900: '#6B3800',
} as const;

const secondaryPalette = {
  50: '#E8F7F4',
  100: '#D1F5ED',
  200: '#A3EBDB',
  300: '#75E1C9',
  400: '#3DD4B3',
  500: '#0D7C66', // Brand secondary — Forest Teal
  600: '#0B6655',
  700: '#094F44',
  800: '#073933',
  900: '#042622',
} as const;

const accentPalette = {
  50: '#FEF4F2',
  100: '#FDEAE7',
  200: '#FAD0CB',
  300: '#F6B0A8',
  400: '#EE8175',
  500: '#E8533A', // Accent — Warm Coral
  600: '#D03D25',
  700: '#AD2F1A',
  800: '#8B2412',
  900: '#6B1B0C',
} as const;

// Neutrals
const neutralLight = {
  50: '#F8F9FC',
  100: '#F3F4F8',
  200: '#E5E7EF',
  300: '#C8CCD8',
  400: '#9BA3B8',
  // Muted words. #6B7280 read 4.40:1 on surface-muted; this clears 4.5:1 on every
  // light surface a word sits on, a change no eye can see (Wave 4c, VI-006).
  500: '#686F7C',
  600: '#4B5268',
  700: '#3A3D4A',
  800: '#272A35',
  900: '#0F1117',
} as const;

const neutralDark = {
  50: '#0F1117',
  100: '#151820',
  200: '#1A1D26',
  300: '#22263A',
  400: '#2A2E40',
  500: '#3A3D4A',
  600: '#8A8FA8',
  700: '#B0B5CC',
  800: '#D0D3DF',
  900: '#F5F6FA',
} as const;

const white = '#FFFFFF';

/**
 * Status colours: one value per role per scheme (visual audit VI-015).
 *
 * `light` / `dark` are for text, icons and outlines. In light they are the 700
 * shades, which keep small text near or above 4.5:1 on the muted surface (the
 * 600 shades gave warning 2.9:1); dark mode lightens them. `solid` is a fill
 * with white text on it, the same in both schemes, because white on a lightened
 * `dark` value would not read.
 *
 * Warning is `#B45309`, never brand amber's neighbour `#D97706` (VI-021): the
 * two were indistinguishable, so a warning read as a call to action. White on
 * `#B45309` is 5.02:1; on `#D97706` it was 3.19:1.
 *
 * `surface` / `darkSurface` stay only so the old classes resolve; nothing
 * should fill with them (dark-mode-fills.test.ts).
 */
const status = {
  success: { light: '#15803D', dark: '#4ADE80', solid: '#16A34A', surface: '#F0FDF4', darkSurface: '#052E16' },
  warning: { light: '#B45309', dark: '#FCD34D', solid: '#B45309', surface: '#FFFBEB', darkSurface: '#1C1400' },
  error: { light: '#B91C1C', dark: '#F87171', solid: '#DC2626', surface: '#FEF2F2', darkSurface: '#1F0000' },
  info: { light: '#1D4ED8', dark: '#60A5FA', solid: '#2563EB', surface: '#EFF6FF', darkSurface: '#0A1628' },
} as const;

/**
 * Chart series, in legend order (VI-093).
 *
 * Neighbouring series used to share one lightness (teal, blue and violet all at
 * L* 43–46), so in greyscale, or to a reader who cannot tell those hues apart,
 * they merged. Each set below is spaced in lightness: at least 9 L* apart in
 * light and 7.6 apart in dark. Every light series clears 3:1 on white, and every
 * dark one clears 4.7:1 on the dark card. There is no amber: amber is reserved
 * for actions (owner decision OD-2).
 */
const chartSeries = {
  light: ['#0D7C66', '#172554', '#E8533A', '#4C1D95', '#9D174D'],
  dark: ['#99F6E4', '#38BDF8', '#FDBA74', '#A78BFA', '#EC4899'],
} as const;

// ---------------------------------------------------------------------------
// SEMANTIC COLOURS — what the class system resolves through CSS variables
// ---------------------------------------------------------------------------

/**
 * Every colour that changes with the scheme, by role. `global.css` writes one
 * CSS variable per entry (`--color-<role>`) and `tailwind.config.js` maps a
 * class to each, so `text-content-primary` and `tokens.color.text.primary` are
 * the same value by construction.
 *
 * The owner decisions of 8 Dec 2026 that these encode:
 *   OD-1  `on-primary`: near-black on an amber fill (8.14:1); white was 2.32:1.
 *   OD-2  amber only for the one primary action, the active navigation item,
 *         brand moments and progress — so no role here is amber except `brand`.
 *   OD-3  teal for money and points (`money`) and for selection controls:
 *         switches, checkboxes, radios, check marks (`selection-control`).
 *   OD-7  a selected filter chip is inverse (`selection-chip`); the active tab
 *         is underlined (`selection-indicator`).
 */
export const schemeColours = {
  light: {
    'surface-background': neutralLight[50],
    'surface-card': white,
    'surface-muted': neutralLight[100],
    'surface-elevated': white,
    /** The deliberately inverted fill: near-black in light, near-white in dark. */
    'surface-inverse': neutralLight[900],

    'content-primary': neutralLight[900],
    'content-strong': neutralLight[800],
    'content-secondary': neutralLight[700],
    'content-tertiary': neutralLight[600],
    'content-muted': neutralLight[500],
    'content-faint': neutralLight[400],
    'content-inverse': white,
    /** Brand amber used as a word: `primary[500]` is 2.32:1 on white, this is 6.29:1. */
    'content-brand': primaryPalette[800],
    /** Links are brand text (OD-3 keeps teal off links). */
    'content-link': primaryPalette[800],
    'on-primary': neutralLight[900],

    faint: neutralLight[100],
    subtle: neutralLight[200],
    line: neutralLight[300],
    /**
     * The edge of a control with nothing else to show it is there: an empty field, a
     * switch that is off. 3:1 or more on the page, a card and the muted surface (WCAG
     * 1.4.11). `line` stays the hairline of cards and dividers, which need not be (Wave 4f).
     */
    edge: '#7E88A3',
    /**
     * The focus indicator: a 2 px edge in ink, 11:1 against `line`, the edge
     * it replaces. It was amber, which measured 1.98:1 where WCAG 2.2 asks 3:1
     * of a focus indicator (VI-082), and amber is reserved (OD-2).
     */
    focus: neutralLight[900],

    success: status.success.light,
    warning: status.warning.light,
    error: status.error.light,
    info: status.info.light,

    /** 5.13:1 on white: readable as text, for amounts and points. */
    money: secondaryPalette[500],
    'selection-chip': neutralLight[900],
    'on-selection-chip': white,
    'selection-indicator': neutralLight[900],
    'selection-control': secondaryPalette[500],
    'on-selection-control': white,

    /** A complete colour, not channels: its opacity differs by scheme. */
    scrim: 'rgba(0,0,0,0.6)',

    'chart-1': chartSeries.light[0],
    'chart-2': chartSeries.light[1],
    'chart-3': chartSeries.light[2],
    'chart-4': chartSeries.light[3],
    'chart-5': chartSeries.light[4],
  },
  dark: {
    'surface-background': neutralDark[50],
    'surface-card': neutralDark[200],
    /*
     * One step above the card, not equal to it (Wave 2g). Muted equalled card,
     * so in dark mode anything muted on a card vanished: an inset panel, an icon
     * disc, a chip, and the pressed fill a card takes. Muted text on it is
     * 4.68:1, still AA.
     */
    'surface-muted': neutralDark[300],
    'surface-elevated': neutralDark[300],
    'surface-inverse': neutralDark[900],

    /*
     * Seven distinct steps (VI-026). The ramp used to collapse: strong was
     * secondary and faint was muted, so a heading and its subtitle, or a hint
     * and a disabled label, rendered alike. On the dark card these run 15.6,
     * 13.3, 11.3, 8.3, 5.3 and 3.7 to 1.
     */
    'content-primary': neutralDark[900],
    'content-strong': '#E2E4EC',
    'content-secondary': neutralDark[800],
    'content-tertiary': neutralDark[700],
    'content-muted': neutralDark[600],
    'content-faint': '#6E7491',
    'content-inverse': neutralDark[50],
    /** 7.26:1 on the dark card: the ramp inverts against dark. */
    'content-brand': primaryPalette[500],
    'content-link': primaryPalette[500],
    'on-primary': neutralLight[900],

    // Three distinct line steps; `line` used to be `subtle` (VI-026).
    faint: neutralDark[300],
    subtle: neutralDark[400],
    line: neutralDark[500],
    edge: '#6E748C',
    focus: neutralDark[900],

    success: status.success.dark,
    warning: status.warning.dark,
    error: status.error.dark,
    info: status.info.dark,

    /** 9.03:1 on the dark card. */
    money: secondaryPalette[400],
    'selection-chip': neutralDark[900],
    'on-selection-chip': neutralDark[50],
    'selection-indicator': neutralDark[900],
    'selection-control': secondaryPalette[400],
    'on-selection-control': neutralDark[50],

    scrim: 'rgba(0,0,0,0.75)',

    'chart-1': chartSeries.dark[0],
    'chart-2': chartSeries.dark[1],
    'chart-3': chartSeries.dark[2],
    'chart-4': chartSeries.dark[3],
    'chart-5': chartSeries.dark[4],
  },
} as const;

export type SchemeColourRole = keyof (typeof schemeColours)['light'];

/** The fixed palettes, the same in both schemes, as `tailwind.config.js` exposes them. */
export const palettes = {
  primary: primaryPalette,
  secondary: secondaryPalette,
  accent: accentPalette,
  neutral: neutralLight,
  neutralDark,
} as const;

export const statusColours = status;

/**
 * Colours that are the same in either scheme and belong to no palette step.
 *
 * `white` is for a label or icon on a solid status fill or a photo; on an
 * amber fill use `onPrimary` (OD-1). `black` is for shadows.
 */
export const fixedColours = {
  white,
  black: '#000000',
} as const;

// Surface (for `useTheme()`; the class system reads `schemeColours`)
const lightSurface = {
  background: schemeColours.light['surface-background'],
  card: schemeColours.light['surface-card'],
  elevated: schemeColours.light['surface-elevated'],
  overlay: schemeColours.light.scrim,
  border: schemeColours.light.line,
} as const;

const darkSurface = {
  background: schemeColours.dark['surface-background'],
  card: schemeColours.dark['surface-card'],
  elevated: schemeColours.dark['surface-elevated'],
  overlay: schemeColours.dark.scrim,
  /** The dark `line` step, now distinct from `subtle` (VI-026). */
  border: schemeColours.dark.line,
} as const;

// ---------------------------------------------------------------------------
// TYPOGRAPHY
// ---------------------------------------------------------------------------

/**
 * Fonts: the platform's own (owner decision OD-6, 8 Dec 2026).
 *
 * Inter and SpaceMono were named here and never loaded, so the app has always
 * rendered Roboto on Android and San Francisco on iOS; naming them only misled
 * (VI-017). There is therefore no `primary` family: leaving `fontFamily` unset
 * is how a screen gets the system font. `mono` is the platform's monospace,
 * picked per platform by `font-mono` in tailwind.config.js.
 */
export const fontFamily = {
  mono: { ios: 'Menlo', android: 'monospace', default: 'monospace' },
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  /** Display numerals only (balances, stats); everything else stops at bold. */
  extrabold: '800',
} as const;

export const typography = {
  display: {
    xl: { fontSize: 36, lineHeight: 44, fontWeight: fontWeight.bold, letterSpacing: -0.5 },
    lg: { fontSize: 30, lineHeight: 38, fontWeight: fontWeight.bold, letterSpacing: -0.3 },
  },
  heading: {
    xl: { fontSize: 24, lineHeight: 32, fontWeight: fontWeight.bold, letterSpacing: -0.2 },
    lg: { fontSize: 20, lineHeight: 28, fontWeight: fontWeight.semibold, letterSpacing: -0.1 },
    md: { fontSize: 18, lineHeight: 26, fontWeight: fontWeight.semibold, letterSpacing: 0 },
    sm: { fontSize: 16, lineHeight: 24, fontWeight: fontWeight.semibold, letterSpacing: 0 },
  },
  body: {
    lg: { fontSize: 17, lineHeight: 25, fontWeight: fontWeight.regular, letterSpacing: 0 },
    md: { fontSize: 15, lineHeight: 23, fontWeight: fontWeight.regular, letterSpacing: 0 },
    sm: { fontSize: 14, lineHeight: 21, fontWeight: fontWeight.regular, letterSpacing: 0.1 },
  },
  label: {
    lg: { fontSize: 14, lineHeight: 20, fontWeight: fontWeight.medium, letterSpacing: 0.1 },
    md: { fontSize: 13, lineHeight: 19, fontWeight: fontWeight.medium, letterSpacing: 0.2 },
    sm: { fontSize: 12, lineHeight: 18, fontWeight: fontWeight.medium, letterSpacing: 0.3 },
  },
  /**
   * The uppercase micro-label above a card title: 11 px is the floor, and only
   * for this (visual audit T3). Readable text stops at 12 px.
   */
  eyebrow: { fontSize: 11, lineHeight: 14, fontWeight: fontWeight.bold, letterSpacing: 0.8 },
  mono: {
    md: { fontSize: 14, lineHeight: 21, fontWeight: fontWeight.regular, letterSpacing: 0 },
  },
} as const;

/**
 * Tailwind's named text sizes, held to the token scale (owner decision OD-5).
 *
 * NativeWind's rem is 14 px, so `text-xs` rendered at 10.5 px, `text-sm` at
 * 12.25 and `text-base` at 14: 85 % of the app's type was 12.25 px or smaller
 * and no size matched a token (VI-017). The rem stays, because spacing reads it
 * too; these sizes are now the ones Tailwind documents, which are the token
 * sizes, with Tailwind's line heights.
 */
export const namedTextSizes = {
  xs: { fontSize: typography.label.sm.fontSize, lineHeight: 16 },
  sm: { fontSize: typography.body.sm.fontSize, lineHeight: 20 },
  base: { fontSize: typography.heading.sm.fontSize, lineHeight: 24 },
  lg: { fontSize: typography.heading.md.fontSize, lineHeight: 28 },
  xl: { fontSize: typography.heading.lg.fontSize, lineHeight: 28 },
  '2xl': { fontSize: typography.heading.xl.fontSize, lineHeight: 32 },
  '3xl': { fontSize: typography.display.lg.fontSize, lineHeight: 36 },
  '4xl': { fontSize: typography.display.xl.fontSize, lineHeight: 40 },
  '5xl': { fontSize: 48, lineHeight: 48 },
  '6xl': { fontSize: 60, lineHeight: 60 },
} as const;

// ---------------------------------------------------------------------------
// SPACING
// ---------------------------------------------------------------------------

/**
 * Every Tailwind spacing key on a 4 px grid (visual audit VI-018).
 *
 * Only some keys used to be defined; the rest fell back to NativeWind's 14 px
 * rem, off the grid and out of order: `h-9` was 31.5 px, shorter than `h-8`,
 * and `h-11` 38.5 px, shorter than `h-10`. Now `n` is `4n` px throughout, so
 * `Button` lg (`h-14`) is the 56 px the design names.
 */
export const spacing = {
  0: 0,
  px: 1,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  2.5: 10,
  3: 12,
  3.5: 14,
  4: 16, // Default padding
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  9: 36,
  10: 40,
  11: 44,
  12: 48,
  14: 56,
  16: 64,
  20: 80,
  24: 96,
  28: 112,
  32: 128,
  36: 144,
  40: 160,
  44: 176,
  48: 192,
  52: 208,
  56: 224,
  60: 240,
  64: 256,
  72: 288,
  80: 320,
  96: 384,
} as const;

// ---------------------------------------------------------------------------
// LAYOUT
// ---------------------------------------------------------------------------

/**
 * One screen gutter and one content width: owner decision OD-8, VI-087.
 *
 * The visual audit measured three gutters, 16, 20 and 24 dp, across 152
 * screens, so the left edge of content moved as a member went from screen to
 * screen. The owner chose 20, the most common. `contentMaxWidth` stops a tablet
 * getting a stretched phone: content is never wider than 640 dp, and is centred.
 *
 * Screens never read these numbers. `useScreenGutter()` and `Gutter`
 * (`components/layout/gutter.tsx`) apply them, and `gutters.test.ts` holds that.
 */
export const layout = {
  screenGutter: 20,
  contentMaxWidth: 640,
} as const;

// ---------------------------------------------------------------------------
// BORDER RADIUS
// ---------------------------------------------------------------------------

/**
 * Cards are `lg` (16 px) and controls are pills (`full`): owner decision OD-4.
 *
 * `3xl` was 21 px, smaller than `2xl`; it is held at `2xl` until Wave 2's `Card`
 * moves cards to `lg` (VI-018, VI-028). `DEFAULT` is the plain `rounded` class.
 */
/**
 * In Tailwind's order, each step larger than the last (VI-018). `DEFAULT` (plain
 * `rounded`) was 4 px, below `sm`, and `3xl` repeated `2xl`. No class names either
 * now (`radius-shadow-scale.test.ts`): `DEFAULT` holds its place so Tailwind's own
 * 3.5 px cannot come back under the name.
 */
export const radius = {
  none: 0,
  xs: 4,
  sm: 8,
  DEFAULT: 10,
  md: 12,
  lg: 16, // Standard card radius
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  full: 9999,
} as const;

// ---------------------------------------------------------------------------
// SHADOWS
// ---------------------------------------------------------------------------

export const shadow = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  elevated: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
  },
  floating: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 32,
    elevation: 12,
  },
} as const;

// ---------------------------------------------------------------------------
// ICON SIZES
// ---------------------------------------------------------------------------

/**
 * The icon scale: five sizes (VI-027). The audit counted 24 distinct sizes in use,
 * from 6 to 40, because nothing read this scale. `Icon` takes only these keys.
 */
export const iconSize = {
  xs: 16,
  sm: 20,
  md: 24, // Default
  lg: 32,
  xl: 48,
} as const;

// ---------------------------------------------------------------------------
// OPACITY
// ---------------------------------------------------------------------------

export const opacity = {
  disabled: 0.4,
  overlay: 0.6,
  subtle: 0.08,
  medium: 0.16,
} as const;

// ---------------------------------------------------------------------------
// Z-INDEX
// ---------------------------------------------------------------------------

export const zIndex = {
  base: 0,
  card: 10,
  header: 100,
  bottomSheet: 200,
  modal: 300,
  toast: 400,
} as const;

// ---------------------------------------------------------------------------
// MOTION
// ---------------------------------------------------------------------------

export const motion = {
  duration: {
    instant: 0,
    fast: 100,
    normal: 200,
    slow: 300,
    xslow: 400,
  },
  spring: {
    default: { damping: 15, mass: 1, stiffness: 150 },
    bouncy: { damping: 10, mass: 1, stiffness: 200 },
    snappy: { damping: 20, mass: 1, stiffness: 300 },
  },
} as const;

// ---------------------------------------------------------------------------
// COMPOSED THEME OBJECTS
// ---------------------------------------------------------------------------

/** The roles `useTheme()` exposes beside the palettes, read from `schemeColours`. */
function semanticColours(scheme: 'light' | 'dark') {
  const c = schemeColours[scheme];
  return {
    /** A label or icon on an amber (`primary[500]`) fill: OD-1. */
    onPrimary: c['on-primary'],
    /** Amounts, balances and points: OD-3. */
    money: c.money,
    selection: {
      /** A selected filter chip's fill, and its label. */
      chip: c['selection-chip'],
      onChip: c['on-selection-chip'],
      /** The active tab's underline. */
      indicator: c['selection-indicator'],
      /** A switch's track when on, a checked box, a radio dot, a check mark. */
      control: c['selection-control'],
      onControl: c['on-selection-control'],
    },
    /** Behind a modal, a sheet or a dialog. */
    scrim: c.scrim,
    chart: {
      series: [c['chart-1'], c['chart-2'], c['chart-3'], c['chart-4'], c['chart-5']],
    },
  };
}

export const lightTokens = {
  color: {
    primary: primaryPalette,
    secondary: secondaryPalette,
    accent: accentPalette,
    neutral: neutralLight,
    surface: lightSurface,
    success: {
      default: status.success.light,
      surface: status.success.surface,
      /** Fixed: a fill with white text on it. */
      solid: status.success.solid,
    },
    warning: {
      default: status.warning.light,
      surface: status.warning.surface,
      /** Fixed: a fill with white text on it. */
      solid: status.warning.solid,
    },
    error: {
      default: status.error.light,
      surface: status.error.surface,
      /** Fixed: a fill with white text on it. */
      solid: status.error.solid,
    },
    info: {
      default: status.info.light,
      surface: status.info.surface,
      /** Fixed: a fill with white text on it. */
      solid: status.info.solid,
    },
    text: {
      primary: schemeColours.light['content-primary'],
      secondary: schemeColours.light['content-secondary'],
      placeholder: schemeColours.light['content-muted'],
      /** The smallest readable words: notes, hints, times. 4.5:1 or more on every surface. */
      muted: schemeColours.light['content-muted'],
      /** Disabled glyphs only: faint is 2.30:1, under the 4.5:1 a word needs (VI-006). */
      disabled: schemeColours.light['content-faint'],
      inverse: schemeColours.light['content-inverse'],
      /**
       * The brand amber used *as text* on a light surface.
       *
       * `primary[500]` scores 2.32:1 on white, so it fails WCAG AA (1.4.3) for
       * body and label text. Anything that renders the brand colour as a word
       * rather than as a fill must use this instead.
       */
      brand: schemeColours.light['content-brand'],
      /** Links are brand text. */
      link: schemeColours.light['content-link'],
    },
    border: {
      default: schemeColours.light.line,
      focused: schemeColours.light.focus,
      error: status.error.light,
    },
    /**
     * The loading-placeholder fill.
     *
     * It needs its own token because it is defined by *contrast against the
     * card*, not by a fixed step on the neutral ramp: one step darker than the
     * card in light, one step lighter in dark. Reusing `neutral[200]` for both
     * lands exactly on the dark card colour and the placeholder disappears.
     */
    skeleton: neutralLight[200],
    /**
     * Bottom navigation. Both the tab bar and the scroll-end menu read from
     * here so the two can never drift apart again.
     */
    navigation: {
      background: lightSurface.card,
      border: neutralLight[200],
      /** Icon tint for the selected destination — brand-true. */
      activeIcon: primaryPalette[500],
      /**
       * Label tint for the selected destination — 6.29:1, clears WCAG AA.
       *
       * This was `primary[500]`, which scores 2.32:1 and made the *selected*
       * destination the least readable text in the app: the unselected labels
       * beside it score 4.83:1 and pass. Held open for a while as a brand
       * decision, and that was the wrong reading. `color.text.brand` exists
       * precisely for "the brand amber used as a word rather than as a fill",
       * and its own documentation says anything in that position must use it.
       * The navigation label was the one place that did not, so this is the
       * design system being applied rather than overruled.
       *
       * The *icon* stays `primary[500]`, so the selected destination still
       * reads as brand orange — only the 12px label darkens.
       */
      activeLabel: primaryPalette[800],
      /** 4.83:1 on the navigation background — clears AA for the 12px label. */
      inactive: neutralLight[500],
      badge: status.error.light,
      onBadge: white,
    },
    ...semanticColours('light'),
  },
  typography,
  spacing,
  radius,
  shadow,
  iconSize,
  opacity,
  zIndex,
  motion,
} as const;

export const darkTokens = {
  color: {
    primary: primaryPalette,
    secondary: secondaryPalette,
    accent: accentPalette,
    neutral: neutralDark,
    surface: darkSurface,
    success: {
      default: status.success.dark,
      surface: status.success.darkSurface,
      /** Fixed: white text on the dark value would not read. */
      solid: status.success.solid,
    },
    warning: {
      default: status.warning.dark,
      surface: status.warning.darkSurface,
      /** Fixed: white text on the dark value would not read. */
      solid: status.warning.solid,
    },
    error: {
      default: status.error.dark,
      surface: status.error.darkSurface,
      /** Fixed: white text on the dark value would not read. */
      solid: status.error.solid,
    },
    info: {
      default: status.info.dark,
      surface: status.info.darkSurface,
      /** Fixed: white text on the dark value would not read. */
      solid: status.info.solid,
    },
    text: {
      primary: schemeColours.dark['content-primary'],
      secondary: schemeColours.dark['content-secondary'],
      placeholder: schemeColours.dark['content-muted'],
      muted: schemeColours.dark['content-muted'],
      disabled: neutralDark[500],
      inverse: schemeColours.dark['content-inverse'],
      /** 7.26:1 on the dark card surface — the ramp inverts against dark. */
      brand: schemeColours.dark['content-brand'],
      link: schemeColours.dark['content-link'],
    },
    skeleton: neutralDark[300],
    border: {
      default: darkSurface.border,
      focused: schemeColours.dark.focus,
      error: status.error.dark,
    },
    navigation: {
      background: darkSurface.card,
      border: darkSurface.border,
      activeIcon: primaryPalette[500],
      /** 7.26:1 on the dark navigation background — already clears AA. */
      activeLabel: primaryPalette[500],
      inactive: neutralDark[600],
      badge: status.error.dark,
      onBadge: neutralDark[50],
    },
    ...semanticColours('dark'),
  },
  typography,
  spacing,
  radius,
  shadow: {
    // In dark mode, shadows are replaced with subtle borders
    sm: { ...shadow.sm, shadowOpacity: 0.02, elevation: 0 },
    card: { ...shadow.card, shadowOpacity: 0.04, elevation: 0 },
    elevated: { ...shadow.elevated, shadowOpacity: 0.06, elevation: 0 },
    floating: { ...shadow.floating, shadowOpacity: 0.08, elevation: 2 },
  },
  iconSize,
  opacity,
  zIndex,
  motion,
} as const;

export type Tokens = typeof lightTokens;
export type ColorScheme = 'light' | 'dark';
