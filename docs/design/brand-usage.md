# Brand usage

How Diaspora's colours, type and shapes are used. The values live in
`src/design-system/tokens.ts`. Every class below is generated from that file, and the
tests named at the end enforce these rules. The owner settled seven decisions on
8 Dec 2026 (OD-1 to OD-7) and an eighth on 9 Dec (OD-8), listed at the end of this page;
this page writes them out.

## Colour roles

| Colour | Value | What it is for | What it is not for |
|---|---|---|---|
| **Amber** (primary) | `#F59300` | The one primary action on a screen; the active bottom-navigation item; brand moments (the logo, onboarding); progress (spinners, progress bars). | Links, tags, eyebrows, icons, counters, selected chips or tabs, warnings. |
| **Teal** (secondary) | `#0D7C66` light, `#3DD4B3` dark | A headline money or points figure: a balance, a points total (`text-money`), and the wallet and points cards, forest teal with white words in both schemes. Selection controls: switches, checkboxes, radios, check marks (`selection.control`). | Links and information. A price or an amount in a list, card or row (ink). A button: paying is the amber primary. |
| **Coral** (accent) | `#E8533A` | A chart series (the third). | Anything else, until the owner assigns it a role. |
| **Neutrals** | `neutral` ramp | Surfaces, text, lines and dividers: everything without a role above. | — |
| **Status** | success, warning, error, info | Outcomes and system state, always with an icon or a word as well as the colour. | Decoration. |

### Amber

- **On an amber fill, labels and icons are near-black** (`text-on-primary`, `#0F1117`).
  That is 8.14:1; white was 2.32:1 and failed (OD-1).
- **Amber as a word is `text-content-brand`** (`#924F00` light, 6.29:1; `#F59300` dark),
  never `text-primary-500`, which fails as text on white.
- **One amber action per screen.** A second action is outline or neutral. If everything is
  amber, nothing is (OD-2).

### Quiet words

- **The smallest readable words are muted** (`text-content-muted`, `tokens.color.text.muted`):
  `#686F7C` in light, 4.60:1 or more on every surface a word sits on, and `#8A8FA8` in dark.
- **Faint is never a word.** It is 2.30–2.52:1 in light and 3.25:1 in dark, so it is for
  dividers, chevrons and disabled glyphs (VI-006). `Text` has no faint tone, and
  `tokens.color.text.disabled` is faint under another name, for a disabled part only.

### Words you press

The owner set this rule on 17 Dec 2026 (VI-035). It writes down the split Wave 3 drew.

- **A word that opens something from inside a form or a sentence is a link.** It is
  `text-content-link` (`#924F00` light, `#F59300` dark): "Forgot password?", "Sign up", and
  "Already have an account? Sign in". The `ghost` `Button` draws it.
- **"See all" and "View all" open a list from a section's heading.** They are neutral
  (`text-content-secondary`), sentence case, and followed by `ListRow`'s faint `chevron-forward`,
  as a row that opens something is (VI-005). They are not amber and not in capitals.
- **A word that goes back or dismisses is quiet.** It is grey (`text-content-muted` or
  `text-content-secondary`): "Back to sign in", "Cancel", "Not now". It is never the link
  colour, which would make leaving look like going somewhere.

### Money

The owner's decision of 14 Dec 2026 (VI-076, VI-072, VI-078):

- **Teal is for a headline figure only:** a balance, a points total, the wallet and points
  cards. A card is forest teal (`#0D7C66`) with white words in both schemes.
- **Every price and amount in a list, card or row is ink**, as `AmountDisplay` draws it,
  "Free" and a price's qualifiers ("OBO", "Negotiable") included.
- **Green is for a signed change:** a credit that shows its "+", or points earned with their
  sign. A total with no sign is ink.
- **Paying is the ordinary primary action:** the amber `Button`, near-black words.

### Selection

- A selected **filter chip** is inverse: `bg-selection-chip` with `text-selection-on-chip`
  (near-black in light, near-white in dark).
- The active **tab** is underlined with `border-selection-indicator`.
- A **switch, checkbox, radio or check mark** uses `selection.control`, which is teal.
- **A selected state never uses the primary button's amber fill (OD-7).** A selected filter
  should not look like a button to press.

### Focus

- **A field in focus has a 2 px ink edge** (`border-focus`: near-black in light, near-white
  in dark), 5.3:1 against its resting `edge` (4.3:1 in dark). It was a 1 px amber edge at 1.98:1, under
  the 3:1 a focus indicator needs (VI-082), and amber is reserved. The caret and the text
  selection are ink too, never the system's accent.
- **A field at rest, and a switch that is off, have the `edge` colour** (`#7E88A3` light,
  `#6E748C` dark): 3:1 or more on the page, a card and the muted surface, because an empty
  field is only its edge (WCAG 1.4.11). `line` stays the hairline of cards and dividers,
  which their words already identify; a disabled field keeps `subtle`.

### Status

- **Text and icons:** `text-success-default`, `text-warning-default`, `text-error-default`,
  `text-info-default`. These are the 700 shades in light mode, which keep small text near
  4.5:1, and lighter shades in dark mode.
- **A fill with white text on it** (a badge, the danger button): `bg-*-solid`.
- **Warning is `#B45309`, never brand amber's neighbour `#D97706`**, and always carries an
  icon. The two used to be indistinguishable (VI-021).
- **A tinted panel is a `Notice`:** the status colour at a tenth for the fill and three tenths
  for the edge, so it follows dark mode. The old fixed `bg-*-surface` colours do not, and
  nothing fills with them. A feature Diaspora does not have yet is `unavailable`, neutral with
  a clock, not a warning: amber told members to be careful of something simply not built.
- **A status is one of six tones** (`src/lib/domain/status-tone.ts`): `positive` (it went well),
  `pending` (not decided yet), `warning` (needs attention), `negative` (failed or refused),
  `neutral` (a fact with no verdict) and `brand` (promoted, top creator, nothing else). Every
  module names its statuses in these words, so one state is one colour everywhere (VI-064).
- **A status pill is a `StatusPill`:** the muted surface in every tone, with the colour in the
  words and the icon. Every tone reads at 4.5:1 or more on it in both schemes.

### Charts

- Use `tokens.color.chart.series`, in legend order. There is one set per scheme.
- The colours are spaced in lightness, so the series stay apart in greyscale (VI-093).
- There is no amber in the series.

## Type

- **The system font:** Roboto on Android, San Francisco on iOS. Nothing is loaded (OD-6).
  `font-mono` is the platform's monospace.
- **`Text`** (`src/components/Text.tsx`) is the type scale as a component: `variant`
  (`display-*`, `heading-*`, `body-*`, `label-*`, `eyebrow`, `numeral-*`) and `tone` (the
  colour roles above).
- **Tailwind's named sizes are the token sizes:** `text-xs` 12, `text-sm` 14,
  `text-base` 16, `text-lg` 18, `text-xl` 20, `text-2xl` 24, `text-3xl` 30, `text-4xl` 36
  (OD-5: the 14 px rem stays, and the sizes are mapped).
- **Floor:** readable text is 12 px or larger. 11 px is for the uppercase eyebrow only.
- **Weight stops at bold.** 800 is for display numerals (balances, stats), through `Text`'s
  `numeral-*` variants or the `fontWeight.extrabold` token. Nothing is 900.

## Shape and space

- **Cards** are `rounded-lg` (16 px), with a 1 px `line` edge, the `border.default` token, and
  drawn only by `Card` (VI-016, VI-028). A panel inside a card is the `inset` card, 12 px and
  muted. **Controls** (buttons, chips, inputs) are pills, `rounded-full` (OD-4).
- **Corners are named steps:** `rounded-xs` 4, `-sm` 8, `-md` 12, `-lg` 16, `-xl` 20, `-2xl` 24,
  `-3xl` 32 px, and `-full`. Plain `rounded` is not used: it was 4 px, below `-sm`, and the
  name said smaller where the corner was larger (VI-018).
- **Shadows are the four tokens:** `shadow-sm` (elevation 1), `shadow-card` (3),
  `shadow-elevated` (6) and `shadow-floating` (12), from `tokens.shadow`. Tailwind's stock
  `shadow`, `-md`, `-lg`, `-xl` and `-2xl` are not used, and a style takes its elevation from a
  token (VI-029).
- **Spacing** is a 4 px grid: `n` is `4n` px for every key, so `h-14` is 56 px, the large
  button.
- **The screen gutter is 20 px** (OD-8): the left and right margin of every screen's content,
  applied by `Gutter` and `useScreenGutter()`, never written as a number. On a window wider
  than 680 dp it grows, so content is never wider than 640 dp and sits centred (VI-087). It
  belongs only on what spans the window; a card, row, chip or sheet keeps its own inner padding.
- **A menu is rows in a group:** `ListRow`s in one `ListGroup` card with hairlines between
  them, not a card per row. A row opens with its faint chevron; no row has an accent colour or
  an "OPEN →" of its own (VI-038).
- **Nothing to show is an `EmptyState`:** an empty list or screen, a feature not open yet,
  something not there or not yours to see, a read that failed. A glyph in a neutral disc, a
  title and one sentence read out together, and at most two next steps, outlined: amber only
  for the screen's one primary action (OD-2). A result ("Signed in", "Listing published") is
  not an empty state.
- **The header owns the top inset.** `ScreenHeader` pads the status bar itself, so the bar
  takes the header's colour, and a screen cannot draw its header under the clock (VI-055) or
  without its inset on the first frame (VI-062). A `SafeAreaView` that holds a header leaves
  `top` out of its `edges`. A state with no header keeps its own top padding.

## Components

Each of these decides its look once; screens pass content and state, not colours.

| Component | For | Rules it carries |
|---|---|---|
| `Button` | Every action with a word on it. | Variants `primary` (amber, near-black label), `outline`, `ghost` (a text action in link colour), `danger`, `neutral`. Sizes 40, 48 and 56 px. Sentence case, semibold. One disabled look for every variant: a muted fill and a label that still reads. |
| `IconButton` | An action that is only an icon: a header action, close, send, the floating "+". | Round; a required label for screen readers; `primary` only for the one primary action. A toggle that is on takes the selected-chip fill. |
| `ScreenHeader` | The top of every screen; `WizardHeader` is it with a wizard's progress under it. | Three variants. **Default:** a 56 dp bar on the card surface with a hairline under it, the back button, the title centred (18 px semibold) with an optional subtitle under it, and up to two actions. **Large:** a top-level screen (a tab, a step of sign-in): a 30 px bold title on the page's own background, left-aligned on the 20 px gutter, its actions beside it. **Transparent:** over a photo, map or viewer: it floats, has no title, and draws its buttons on a card disc. One title per screen. Actions are `IconButton`s at 48 dp with a 24 px icon; one word action is a `neutral` `Button` at its own width (a `ghost` label is the link colour, which is amber). A subtitle may take two lines; the title takes one. Nothing in a header is amber. |
| `Icon` | Every icon. Never an emoji or a text glyph (✓ ✕ ★ ▼), and never a raw `Ionicons`: none of them can take a colour role or follow the scheme. | Ionicons at 16, 20, 24, 32 or 48 px, in a colour role (`tone`). **16** beside words (rows, chips, metadata); **20** in a control or a bottom-navigation item; **24** for a header action, back or close; **32** and **48** only for an illustration that stands for a whole state. A size between two steps takes the smaller; nothing is smaller than 16. Never amber, except the active navigation item and brand moments. Hidden from screen readers unless it is labelled, so a control that is only an icon carries the label. Outline by default; the filled form for a status or a selected state. An emoji that only decorated a sentence is deleted, not replaced. Country flags stay emoji. |
| `Input` | Every text field; `SearchBar` is its search variant. | A pill: 56 px for a form field, 48 px beside a default `Button`, in a sheet, a row or a dense editor, and a 64 px `amount` field for a money figure. A multiline field grows from `rows`, its corner half the single-line height. Focus is the ink edge; an error turns the edge red and says the message below; disabled is a muted fill with muted text. Placeholders in `content-muted`, text 16 px regular. `className` places it and never draws it; it takes no `style`. Labels are the screen's own. |
| `Chip`, `FilterChips` | Filters and quick choices. | A pill; inverse when selected. |
| `SegmentedControl` | Two to four views of one thing (Map, Both, List). | A raised neutral segment on a muted track. |
| `Tabs` | The views of a screen. | The active tab underlined; its label the strongest text. |
| `Card` | Every card, and every panel inside one. | `outlined` (the default): the card surface, a 1 px `line` edge, 16 px corners, 16 px padding. `elevated`: the raised surface with the card shadow and no edge, only for a card floating over other content. `inset`: muted, 12 px, no edge, for a panel inside a card. `padding` is 12, 16, 20 or 24 px, or none. `onPress` makes the whole card one button that takes the muted fill when pressed. `className` places and arranges it and never draws it; a state shows in the content, not in the edge. |
| `ChoiceCard` | An option drawn as a card. | Neutral card, a two-pixel selection border and a teal radio or check when chosen. An icon or, in its place, a `leading` flag, avatar or logo. |
| `Notice` | Every message about the screen it sits on: information, a warning, an error, a confirmation, or a feature not built yet. | `info`, `warning`, `error` or `success`: the status colour at 10% with a 30% edge; `unavailable`: muted with a `line` edge and a clock. 16 px corners and padding, or 12 with `compact` inside a card. The icon carries the tone; a one-line title and the message stay in the content colours. Up to two small outline actions, never the primary; `onDismiss` adds a close button. No internal codes: a gap's code belongs in the developers' registers, which a release build cannot open (VI-069). |
| `StatusPill` | Every status badge: a payment's state, an application's, a member's role, a simulated figure. | The muted surface in every tone, `rounded-full`, 24 px (`md`) or 20 px (`sm`). The 11 px uppercase micro-label and an optional icon in the tone's colour, from the one tone map (`STATUS_TEXT`, `STATUS_ICON_TONE`). Never pressable: a pressable pill is a chip. |
| `ListRow`, `ListGroup` | Every menu row: My Profile, Settings, the Wallet and Analytics hubs, a community's pages, Grow. | A neutral icon in a 40 px muted tile (or an avatar), a 16 px semibold title, a 14 px muted subtitle; on the right a muted value, a toggle, pill or count, and the faint chevron when the row opens something. `danger` for a row that deletes or leaves. `ListGroup` puts rows in one outlined card with hairlines, under an optional eyebrow. |
| `EmptyState` | Every "nothing to show, and why": an empty list (through `ListEmpty`), a read that failed (through `ListError`, as an alert), a feature not open yet, something not there or not yours to see. | A muted glyph in a 56 px `subtle` disc, a 16 px semibold title, a 14 px muted sentence; up to two next steps drawn by `Button`, outlined unless one is the screen's one primary action. `section` in place of rows or in a card; `screen` fills and centres a screen with nothing else. |
| `Gutter`, `useScreenGutter()` | A screen's content: its sections, a list's content (`contentContainerStyle={{ paddingHorizontal: gutter }}`), a full-bleed band, a pinned footer. | The side padding is the 20 px gutter; on a window wider than 680 dp it grows, so content stays within 640 dp, centred. `className` and `style` place and draw it (margins, vertical padding, a band's background), never its side padding. Only on what spans the window: never inside a card, a row, a chip or a sheet. |
| `Toggle` | Every on/off switch. | Teal when on. |
| `Sheet` | Pickers, menus, filters and action lists anchored to the bottom. | One scrim, one grab handle, a header with one close button, a pinned footer, the bottom safe area, lifting above the keyboard. Light status-bar icons over the scrim. |
| `Dialog` | A centred confirmation or message, including every alert. | The scrim, a 24 px card no wider than 420 px, `Button`s in its footer with one amber answer. Light status-bar icons over the scrim. |
| `ModalScreen` | A full-screen page over the screen: a form or a detail. | Both safe areas, one header and close button, lifting above the keyboard; it can refuse to close while something is in flight. Status-bar icons that suit its own background: dark in light mode, light in dark. |

## How it is held

| Test | Fails when |
|---|---|
| `theme-sync.test.ts` | `global.css` or `theme.generated.json` differs from `tokens.ts`. Fix it with `npm run tokens:sync`. |
| `hex-literals.test.ts` | A hex colour appears outside `src/design-system/` without an allow-list entry and a reason. |
| `type-scale.test.ts` | Text is below 11 px, or weight is above bold outside the numerals. |
| `sentence-case-actions.test.ts`, `sentence-case-titles.test.ts` | A button label, a header's or an empty state's action, the words of a plain text action, or a screen's or section's title is in Title Case (a word after the first capitalised, proper names aside); a proper name on the list is no longer used; or the Trust Centre is spelled "Center". |
| `palette-classes.test.ts` | A class names a palette step that does not exist. |
| `dark-mode-fills.test.ts` | A fill cannot follow the scheme. |
| `text-colour-on-containers.test.ts` | A text colour is set on a View, which React Native never passes to its Text. |
| `text-colour.test.ts` | A React Native Text draws no colour, or draws a fixed one on a surface that follows the scheme. A translucent fill (a class with an opacity, an eight-digit hex, an `rgba()` below 1) shows the surface under it. |
| `overlays.test.ts` | Any file but `AppModal.tsx` opens a React Native `Modal`, or the primitives' scrim is not the `scrim` token. |
| `focused-status-bar.test.tsx` | A screen renders a `StatusBar` other than through `FocusedStatusBar`, or code outside `AppModal.tsx` sets the bar imperatively. |
| `icons.test.ts` | An emoji or a glyph icon appears in `src/` outside tests (flags, ©, ® and ™ are let through, and two files are allowed with their reasons); anything but `Icon` imports `@expo/vector-icons`; an icon is amber outside its listed brand moments; or something pressable that is only an icon has no label. |
| `inputs.test.ts` | A `TextInput` is drawn anywhere but `Input` (the code-entry boxes are allowed, with their reason); an `Input`'s `className` draws (a colour, edge, radius, height, padding or type); or the focus edge is under 3:1 against the resting edge or a surface, in either scheme. |
| `cards.test.ts` | A box with a surface fill and corners of 12 px or more is drawn anywhere but `Card` (icon tiles and pills are not cards; the listed exceptions carry their reasons); a `Card`'s `className` or `style` draws a fill, an edge, corners or a shadow; or `Card` leaves the 16 px corners or the `line` edge. |
| `radius-shadow-scale.test.ts` | The radius steps or the four shadows stop increasing in order; a class is plain `rounded` (or a side of it) or `rounded-3xl`; a class is one of Tailwind's stock shadows; or a style writes its own elevation, but Welcome's amber glow and the unlock banner's ordering, listed with their reasons. |
| `notices.test.ts` | A panel with a status fill, or with a status or brand-amber edge, is drawn anywhere but `Notice` (pills, icon discs and full-width strips are not notices; the listed exception carries its reason); a gap code (`gap.id`, `missingContract`, a written `…-GAP-008`) reaches text or a label a member reads or hears, outside a `__DEV__` branch and the three developers' registers; or a `Notice`'s `className` or `style` draws. |
| `status-pills.test.ts` | A pill or a small tag with a status colour in its fill, edge or words is drawn anywhere but `StatusPill` (dots, icon discs, progress bars and pressable chips are not status pills); one of the old tone maps comes back; a module names its tones in its own words again; a `StatusPill`'s `className` or `style` draws; or a tone's words fall under 4.5:1 on the pill in either scheme. |
| `list-rows.test.ts` | A menu row (a pressable that starts with an icon, holds a title and at most a subtitle and a value, and ends in a chevron or an arrow) is drawn anywhere but `ListRow` (content cards with a picture or a body are not menu rows); anything says "OPEN →"; or a `ListRow`'s or `ListGroup`'s `className` draws. |
| `empty-states.test.ts` | An empty state (a centred column that opens with an icon in a round disc, or a bare icon over words that say there is nothing) is drawn anywhere but `EmptyState` (results, headers, pressable tiles and photo placeholders are not empty states; the listed exceptions carry their reasons); an area's own empty state (`ListEmpty`, `ListError`, `AnalyticsEmptyState`, …) draws anything but `EmptyState`; or an `EmptyState`'s `className` draws. |
| `gutters.test.ts` | Reading each screen from its default export and every component it draws, its own and imported ones, with children where they are drawn: the outermost side padding on a branch is not the gutter (a `px-4`, a `p-6`, a `paddingHorizontal: 16`, or a scroll container's content padding); a `Gutter` pads its own sides; or a `Card`, `ListGroup`, `Notice`, `Input` or `Button` has nothing padding it. Overlays and anything placed `absolute` keep their own insets. |
| `headers.test.ts` | A back arrow is drawn anywhere but `ScreenHeader` (the chat header, the guide reader's bar, two calendars' previous-month arrows and the photo gallery's move-earlier arrow are allowed, with their reasons); a header sits inside a `SafeAreaView` that pads the top as well, or whose edges are not written in place; or the safe-area provider starts without the window's insets. |
| `money-colour.test.tsx` | Teal is drawn on money other than a headline figure; a green amount has no sign; a price anywhere is drawn in a status colour, teal or amber; or paying is anything but the shared `Button`, outline by default. |
| `words-on-amber.test.tsx` | A word or mark on an opaque amber fill is white (near-black is 8.14:1, white 2.32:1), or the own chat bubble draws anything but its near-black ink. |
| `amber-words.test.ts` | A `Text` anywhere is drawn in amber itself (a class, a palette or token step, or a constant holding one) rather than the brand text colour. |
| `faint-words.test.ts` | A `Text` anywhere is drawn faint (the class, `text.disabled`, a pale palette step or its hex, directly or through a constant), but a disabled part listed with its reason; or muted reads under 4.5:1 on the page, a card or the muted surface, in either scheme. |
| `dark-maps.test.tsx` | In a dark app the Google map is not given the dark style; a drawn map draws a colour of the other scheme's palette; a dark map colour is light; the dark map's labels read under 4.5:1 on its land; or a map ID appears, which bills every load. |
| `reading-theme-contrast.test.ts` | A reading theme's words or title read under 4.5:1 on its page, or a theme stops scoping its own scheme to the reader. |
| `control-edges.test.tsx` | `edge` reads under 3:1 on the page, a card or the muted surface in either scheme, or a field at rest, a search field or a switch that is off draws anything but `edge` (a disabled field draws `subtle`). |
| `amber-fills.test.ts` | Something you press is filled with amber outside `Button` and `IconButton`; a switch is not a `Toggle`; or amber comes and goes with a state (an outline, tint, underline, label or check mark that marks a selection); or a Tailwind `amber`, `orange` or `yellow` class appears anywhere, because brand amber is `primary` and the warning colour is `warning`. The few exceptions are listed, each with the PR that removes it. |
| `words-you-press.test.ts` | A "See all", "View all" or a section heading's open link is not neutral, is in capitals, or has no faint chevron (Creator's section action, which is also a Show/Hide toggle, needs no chevron); a word that goes back or dismisses is not grey or is in the link colour; or sign-in's "Forgot password?" or "Sign up" leaves the link colour. |

## Owner decisions, 8 and 9 Dec 2026

| # | Decision |
|---|---|
| OD-1 | Near-black `#0F1117` labels and icons on the `#F59300` fill. |
| OD-2 | Amber only for the one primary action per screen, the active navigation item, brand moments and progress. |
| OD-3 | Teal for money and points, and for selection controls. |
| OD-4 | Cards 16 px; buttons, chips and inputs pill-shaped. |
| OD-5 | Keep the 14 px rem; Tailwind's text sizes come from the typography tokens. |
| OD-6 | The system font; Inter removed from the tokens. |
| OD-7 | Selected filter chip inverse; active tab underlined. |
| OD-8 | A 20 px screen gutter (set 9 Dec 2026). |
