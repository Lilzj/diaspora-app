/**
 * Amber is for the one primary action, and the action is a `Button` — visual
 * audit, Wave 2.
 *
 * The audit counted 214 hand-rolled touchables filled with brand amber beside
 * 148 `Button`s (VI-022). The survey at the start of Wave 2 found 264 in 170
 * files, because selection used the same fill. Each of them chose its own
 * height, radius, label size and disabled look. Every one had a white label on
 * amber (2.32:1, VI-004). A selected chip or tab looked like a button to press
 * (VI-019, VI-036).
 *
 * The rules this holds:
 *
 * - Something you press is filled with amber only inside `Button` and
 *   `IconButton`, which put a near-black label on it (OD-1). A selected chip,
 *   tab, segment or option uses the selection components (`Chip`,
 *   `FilterChips`, `Tabs`, `SegmentedControl`, `ChoiceCard`), which are never
 *   amber (OD-7).
 * - An on/off switch is `Toggle`, which is teal when on (OD-3). Switches were
 *   amber in some places and teal in others (VI-063).
 * - A state is never amber, whatever form it takes: an outline, a tint, an
 *   underline, a label colour or a check mark that a condition turns on. Moving
 *   the fills left 116 of these, which the device captures showed: amber-bordered
 *   chosen cards, amber-outlined filter chips, amber tab underlines and ✓ marks.
 *   Selection uses the selection colours; check marks and radios are teal (OD-3).
 *   The few that are not selection are listed, each with the PR that removes it.
 *
 * The check reads the source with the TypeScript parser, because a JSX opening
 * tag spans lines and carries arrow functions, and no regular expression finds
 * its end reliably.
 */
import { blankComments } from '@/lib/__tests__/support/source-text';

/* eslint-disable @typescript-eslint/no-require-imports */
const ts = require('typescript') as typeof import('typescript');
const fs = require('fs') as {
  readdirSync: (p: string, o: { withFileTypes: true }) => { name: string; isDirectory: () => boolean }[];
  readFileSync: (p: string, enc: string) => string;
};
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
  sep: string;
};

const SRC = path.join(process.cwd(), 'src');

/** Where amber may fill something you press: the two components that put a near-black label on it. */
const AMBER_FILL_HOMES = new Set(['components/Button.tsx', 'components/IconButton.tsx']);
const SWITCH_HOME = 'components/Toggle.tsx';

const TOUCHABLE = /^(?:Pressable|AnimatedPressable|Animated\.Pressable|Touchable\w*)$/;

/**
 * Something you press: a touchable, a `ChoiceCard`, or a `Card` with an action. Wave 2g made
 * hundreds of touchables into cards; read by tag alone, every amber state inside them went
 * unseen.
 */
function pressable(
  opening: import('typescript').JsxOpeningElement | import('typescript').JsxSelfClosingElement,
  source: import('typescript').SourceFile,
): boolean {
  const tag = opening.tagName.getText(source);
  if (TOUCHABLE.test(tag) || tag === 'ChoiceCard') return true;
  return (
    tag === 'Card' &&
    opening.attributes.properties.some((a) => ts.isJsxAttribute(a) && ['onPress', 'onLongPress'].includes(a.name.getText(source)))
  );
}
/**
 * The solid amber steps, as a class or as a palette reference in a style.
 *
 * The style's value may run over several lines (`backgroundColor: selected\n ?
 * tokens.color.primary[500]\n : …`), so the match crosses newlines and stops
 * only at the end of the value: the next `,` or `}`. The first version stopped
 * at a newline and missed 19 selected states written that way.
 */
const AMBER_CLASS = /(?<![\w-])bg-(?:primary|amber)-(?:400|500|600)(?![\w/-])/;
const AMBER_STYLE = /backgroundColor\s*:[^,}]*\bprimary(?:Palette)?\s*\[\s*['"]?(?:400|500|600)['"]?\s*\]/;

const amber = (text: string) => AMBER_CLASS.test(text) || AMBER_STYLE.test(text);

interface Source {
  name: string;
  code: string;
}

function sourceFiles(dir: string, pattern = /\.tsx$/): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return ['__tests__', 'mocks', 'design-system'].includes(entry.name) ? [] : sourceFiles(full, pattern);
    }
    return pattern.test(entry.name) ? [full] : [];
  });
}

const read = (file: string): Source => ({
  name: path.relative(SRC, file).split(path.sep).join('/'),
  code: fs.readFileSync(file, 'utf8'),
});

const FILES: Source[] = sourceFiles(SRC).map(read);

/** Class maps live in `.ts` files too, so the palette rule reads both. */
const ALL_FILES: Source[] = sourceFiles(SRC, /\.tsx?$/).map(read);

/** `file:line class` for every Tailwind amber, orange or yellow class in code, comments aside. */
function warmPaletteClasses(files: Source[] = ALL_FILES): string[] {
  return files.flatMap(({ name, code }) =>
    blankComments(code)
      .split('\n')
      .flatMap((line, index) => [...line.matchAll(WARM_PALETTE)].map((match) => `${name}:${index + 1} ${match[0]}`)),
  );
}

/** `file:line` for every touchable filled with amber, on itself or on the element directly inside it. */
function amberTouchables(files: Source[] = FILES): string[] {
  return files.flatMap(({ name, code }) => {
    if (AMBER_FILL_HOMES.has(name)) return [];
    const source = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found: string[] = [];

    const visit = (node: import('typescript').Node) => {
      if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
        const opening = ts.isJsxElement(node) ? node.openingElement : node;
        if (pressable(opening, source)) {
          const own = opening.attributes.getText(source);
          const inner = ts.isJsxElement(node)
            ? node.children
                .map((child) => (ts.isJsxElement(child) ? child.openingElement : ts.isJsxSelfClosingElement(child) ? child : null))
                .filter((child): child is import('typescript').JsxOpeningElement | import('typescript').JsxSelfClosingElement =>
                  Boolean(child) && !pressable(child!, source),
                )
                .map((child) => child.attributes.getText(source))
            : [];
          if (amber(own) || inner.some(amber)) {
            found.push(`${name}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return found;
  });
}

/** `file:line` for every React Native `Switch` drawn outside `Toggle`. */
function rawSwitches(files: Source[] = FILES): string[] {
  return files.flatMap(({ name, code }) => {
    if (name === SWITCH_HOME) return [];
    const source = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found: string[] = [];
    const visit = (node: import('typescript').Node) => {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(source) === 'Switch') {
        found.push(`${name}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return found;
  });
}

/** Any amber step, as a class or a palette reference, and brand text, which is amber as a word. */
const STATE_AMBER =
  /(?<![\w-])(?:bg|border(?:-[trblxy])?|text|ring)-(?:primary|amber)-(?:50|100|200|300|400|500|600|700|800)(?![\w-])|\bprimary(?:Palette)?\s*\[\s*['"]?\d{2,3}['"]?\s*\]|\bcontent-brand\b|\btext\.brand\b/;

/**
 * Tailwind's own warm palettes. Brand amber is `primary` and the warning colour
 * is `warning`; `amber`, `orange` and `yellow` sit a few degrees from both and
 * say neither. Until Wave 2c, the two rules above matched `primary` only, so a
 * hand-made `bg-amber-500` sign-in button with a white label (2.32:1) and an
 * amber tab underline passed them.
 */
const WARM_PALETTE =
  /(?<![\w-])(?:bg|text|border(?:-[trblxy])?|ring|from|via|to|fill|stroke|shadow|outline|divide|decoration|accent|caret)-(?:amber|orange|yellow)-\d{2,3}(?![\w-])/g;

/** A spinner is progress, which amber may show (OD-2), so it is read out first. */
const SPINNER = /<ActivityIndicator\b[^>]*\/>/g;

interface Allowance {
  file: string;
  /** Text of the condition that turns the amber on. */
  match: string;
  reason: string;
}

/**
 * Amber that comes and goes with a state but is not selection: each is another PR's to
 * remove, or an owner decision allows it.
 */
const NOT_SELECTION: Allowance[] = [
  { file: 'app/contributor/[id].tsx', match: 'guide.isFeatured', reason: 'A "featured" tag: tags and status pills are a later Wave 2 PR.' },
  { file: 'components/guides/GuideResultCard.tsx', match: 'guide.isFeatured', reason: 'A "featured" tag: tags and status pills are a later Wave 2 PR.' },
  { file: 'app/guide/[id].tsx', match: 'isCommunityGuide', reason: 'A "community guide" tag: tags and status pills are a later Wave 2 PR.' },
  { file: 'app/creator/index.tsx', match: 'badge ?', reason: 'A count badge: badges and status pills are a later Wave 2 PR.' },
  { file: 'components/creator-economy/CreatorPrimitives.tsx', match: 'badge && badge > 0', reason: 'A count badge: badges and status pills are a later Wave 2 PR.' },
  { file: 'components/monetization/MonetizationLayout.tsx', match: 'badge != null', reason: 'A count badge: badges and status pills are a later Wave 2 PR.' },
  { file: 'components/creator/organization/RolesTab.tsx', match: 'isMine', reason: 'A "You" tag: tags and status pills are a later Wave 2 PR.' },
  { file: 'components/NotificationItem.tsx', match: '!isRead', reason: 'The unread dot: notification rows are Wave 3 (VI-067).' },
  { file: 'components/conversation/ConversationCard.tsx', match: 'hasUnread', reason: 'An unread count badge: badges and status pills are a later Wave 2 PR.' },
  { file: 'components/conversation/MessageBubble.tsx', match: 'isCurrentUser', reason: 'The own-message bubble is amber with white text; Wave 4 applies OD-1 to it (VI-079).' },
  { file: 'components/conversation/MessageBubble.tsx', match: "message.type === 'voice'", reason: 'The own-message bubble is amber with white text; Wave 4 applies OD-1 to it (VI-079).' },
  { file: 'components/financial/WalletBalance.tsx', match: 'isDark', reason: 'The wallet card changes identity between themes: Wave 3 (VI-078).' },
  { file: 'components/maps/MapResultList.tsx', match: 'marker.badge', reason: 'A result’s figure (a price, a job type, a date) in amber text: figures take one colour in Wave 3 (VI-076).' },
  { file: 'components/creator/ContentCard.tsx', match: 'item.price || item.salaryRange', reason: 'A price or salary in amber text: money takes one colour in Wave 3 (VI-076).' },
  { file: 'components/creator/PublishingIdentitySelector.tsx', match: 'identity.badgeText', reason: 'An identity badge: tags and status pills are a later Wave 2 PR.' },
  { file: 'components/monetization/PlanCard.tsx', match: 'isNew', reason: 'A "NEW" tag on each added feature: the Plans screen is Wave 3 (VI-053).' },
];

interface StateSite {
  file: string;
  at: string;
  condition: string;
}

const allowanceFor = (file: string, condition: string) =>
  NOT_SELECTION.find((allowance) => allowance.file === file && condition.includes(allowance.match));

/**
 * Every condition on something you press that turns amber on. An allowed condition is
 * not read further, so a state inside it is its PR's too; a pressable nested inside is
 * read on its own.
 */
function amberStates(files: Source[] = FILES): { violations: StateSite[]; allowed: StateSite[] } {
  const violations: StateSite[] = [];
  const allowed: StateSite[] = [];

  for (const { name, code } of files) {
    if (AMBER_FILL_HOMES.has(name)) continue;
    const source = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const isTouchable = (node: import('typescript').Node) =>
      (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) &&
      pressable(ts.isJsxElement(node) ? node.openingElement : node, source);
    const lineOf = (node: import('typescript').Node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

    const visit = (node: import('typescript').Node) => {
      if (isTouchable(node)) {
        const inside = (child: import('typescript').Node) => {
          if (child !== node && isTouchable(child)) return;
          const conditional =
            ts.isConditionalExpression(child) ||
            (ts.isBinaryExpression(child) &&
              [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(
                child.operatorToken.kind,
              ));
          if (conditional) {
            const condition = child.getText(source).replace(SPINNER, '');
            if (STATE_AMBER.test(condition)) {
              const site = { file: name, at: `${name}:${lineOf(node)}`, condition: condition.replace(/\s+/g, ' ') };
              (allowanceFor(name, condition) ? allowed : violations).push(site);
              return;
            }
          }
          ts.forEachChild(child, inside);
        };
        inside(node);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return { violations, allowed };
}

describe('amber on something you press', () => {
  it('is only ever a Button or an IconButton', () => {
    expect(amberTouchables()).toEqual([]);
  });

  it('never marks a switch as on: switches are Toggle, teal when on', () => {
    expect(rawSwitches()).toEqual([]);
  });

  it('has one name: no Tailwind amber, orange or yellow class anywhere, only primary and the colour roles', () => {
    expect(warmPaletteClasses()).toEqual([]);
  });

  it('never comes and goes with a state: selection uses the selection colours', () => {
    expect(amberStates().violations.map((site) => `${site.at}  ${site.condition.slice(0, 90)}`)).toEqual([]);
  });

  it('is allowed in a state only where it still occurs, each with the PR that removes it or the decision that allows it', () => {
    const { allowed } = amberStates();
    const stale = NOT_SELECTION.filter(
      (allowance) => !allowed.some((site) => site.file === allowance.file && site.condition.includes(allowance.match)),
    );
    expect(stale.map((allowance) => `${allowance.file}: ${allowance.match}`)).toEqual([]);
    for (const allowance of NOT_SELECTION) expect(allowance.reason).toMatch(/PR|Wave \d|OD-\d/);
  });
});

// A guard that finds nothing passes. These show it read the app and can find
// each shape the fill took.
describe('the amber-fill guard', () => {
  it('read the whole app', () => {
    expect(FILES.length).toBeGreaterThan(300);
  });

  it('finds each shape the fill took', () => {
    const sample = (code: string): Source[] => [{ name: 'app/sample.tsx', code }];

    // A class on the touchable, from the brand palette or from Tailwind's own amber.
    expect(amberTouchables(sample('<Pressable className="bg-primary-500 rounded-full py-3" onPress={go} />'))).toHaveLength(1);
    expect(amberTouchables(sample('<TouchableOpacity className="bg-amber-500 px-8 py-4 rounded-2xl" onPress={go} />'))).toHaveLength(1);
    // A selected state, written as a ternary over lines.
    expect(
      amberTouchables(
        sample(`<TouchableOpacity
          onPress={() => setTab(entry)}
          className={\`px-3 rounded-full \${selected ? 'bg-primary-500' : 'bg-surface-card'}\`}
        ><Text>{entry}</Text></TouchableOpacity>`),
      ),
    ).toHaveLength(1);
    // A palette reference in a style, on one line and over several.
    expect(amberTouchables(sample('<Pressable style={{ backgroundColor: tokens.color.primary[500] }} />'))).toHaveLength(1);
    expect(
      amberTouchables(
        sample(`<Pressable
          style={{
            backgroundColor: selected
              ? tokens.color.primary[500]
              : tokens.color.surface.card,
          }}
        />`),
      ),
    ).toHaveLength(1);
    // The fill on the element directly inside.
    expect(
      amberTouchables(sample('<Pressable onPress={go}><View className="bg-primary-600 rounded-xl p-4"><Text>Go</Text></View></Pressable>')),
    ).toHaveLength(1);
    expect(rawSwitches(sample('<Switch value={on} onValueChange={setOn} />'))).toHaveLength(1);
  });

  it('finds a state in each form it takes', () => {
    const states = (code: string) => amberStates([{ name: 'app/sample.tsx', code }]).violations;

    // An outline and a tint.
    expect(states("<Pressable className={selected ? 'border-primary-500' : 'border-line'} />")).toHaveLength(1);
    expect(states("<Pressable className={on ? 'bg-primary-50 border-primary-300' : 'bg-surface-card'} />")).toHaveLength(1);
    // A label colour inside.
    expect(
      states("<Pressable><Text className={active ? 'text-primary-500' : 'text-content-muted'}>Tab</Text></Pressable>"),
    ).toHaveLength(1);
    // A palette reference in a style, and brand text.
    expect(
      states('<Pressable style={{ borderColor: chosen ? tokens.color.primary[500] : tokens.color.border.default }} />'),
    ).toHaveLength(1);
    expect(states('<Pressable><Text style={{ color: isActive ? tokens.color.text.brand : grey }}>Overview</Text></Pressable>')).toHaveLength(1);
    // An underline that only renders when active, in either amber.
    expect(states('<Pressable>{isActive && <View className="h-0.5 bg-primary-500" />}</Pressable>')).toHaveLength(1);
    expect(states('<Pressable>{isActive && <View className="h-0.5 bg-amber-500 mt-1" />}</Pressable>')).toHaveLength(1);
  });

  it('finds Tailwind’s warm palettes in each form, and lets the brand palette and the roles through', () => {
    const found = (code: string) => warmPaletteClasses([{ name: 'app/sample.ts', code }]);

    expect(found("dot: 'bg-amber-500'")).toEqual(['app/sample.ts:1 bg-amber-500']);
    expect(found('className="px-3 active:bg-amber-700"')).toEqual(['app/sample.ts:1 bg-amber-700']);
    expect(found('className="text-orange-400 border-l-yellow-300 bg-amber-500/20"')).toHaveLength(3);

    expect(found('className="bg-primary-500 text-warning-default border-selection-indicator"')).toEqual([]);
    expect(found("const amberAlert = 'amber-ish'; // was bg-amber-500")).toEqual([]);
  });

  it('leaves progress, a static colour and the selection colours alone', () => {
    const states = (code: string) => amberStates([{ name: 'app/sample.tsx', code }]).violations;

    // A spinner is progress.
    expect(
      states('<Pressable>{busy ? <ActivityIndicator color={tokens.color.primary[500]} /> : <Text>Go</Text>}</Pressable>'),
    ).toEqual([]);
    // Amber that does not depend on a state is not a state (amber as text is Wave 4).
    expect(states('<Pressable><Text className="text-primary-500">See all</Text></Pressable>')).toEqual([]);
    // The selection colours.
    expect(states("<Pressable className={selected ? 'border-selection-indicator' : 'border-line'} />")).toEqual([]);
  });

  it('leaves a tint, a plain view and the two homes alone', () => {
    const sample = (name: string, code: string): Source[] => [{ name, code }];
    expect(amberTouchables(sample('app/sample.tsx', '<Pressable className="bg-primary-500/10" />'))).toEqual([]);
    expect(amberTouchables(sample('app/sample.tsx', '<View className="bg-primary-500 h-1 rounded-full" />'))).toEqual([]);
    // The match ends with the value: amber on the next property is not a fill.
    expect(
      amberTouchables(sample('app/sample.tsx', '<Pressable style={{ backgroundColor: tokens.color.surface.card, borderColor: tokens.color.primary[500] }} />')),
    ).toEqual([]);
    expect(amberTouchables(sample('components/Button.tsx', '<Pressable className="bg-primary-500" />'))).toEqual([]);
  });
});
