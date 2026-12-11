/**
 * Every card is drawn by `Card` — visual audit, Wave 2g.
 *
 * The audit found 60-odd card components and 878 hand-drawn card boxes. Their
 * corners were 16, 20, 21 or 24 px, their edges one of two greys or none, and
 * some had a shadow (VI-016, VI-028), so two cards side by side from different
 * modules looked different. `Card` now draws them all: 16 px corners (OD-4) and
 * the `line` edge, or the inset's 12 px panel. So this fails on:
 *   - a box with a surface fill and corners of 12 px or more, drawn anywhere but
 *     `Card` and the files in `ALLOWED`, each with its reason, which must still
 *     draw one. An icon tile (both sides 80 px or less) and a pill are not cards;
 *   - a `Card` whose `className` or `style` draws a fill, an edge, corners or a
 *     shadow, which would make it a different card again;
 *   - `Card` itself leaving the 16 px corners or the `line` edge.
 */

/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as {
  readdirSync: (p: string, o: { withFileTypes: true }) => { name: string; isDirectory: () => boolean }[];
  readFileSync: (p: string, enc: string) => string;
};
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
  sep: string;
};
const ts = require('typescript') as typeof import('typescript');

const SRC = path.join(process.cwd(), 'src');
const PRIMITIVE = 'components/Card.tsx';

const NOTICE =
  'An alert drawn as a box with a tinted edge: a refusal, an error, a warning or a feature not built yet. `Notice` draws these, in the next Wave 2 PR.';

/**
 * Files that may still draw card boxes of their own: how many, and why. A file with more is drawing a
 * new one; a file with fewer has an entry to lower or delete.
 */
const ALLOWED: Record<string, { boxes: number; why: string }> = {
  'app/access-gateway.tsx': { boxes: 1, why: NOTICE },
  'app/employer/[id].tsx': { boxes: 1, why: NOTICE },
  'app/job/applications.tsx': { boxes: 1, why: NOTICE },
  'app/job/hiring.tsx': { boxes: 1, why: NOTICE },
  'app/listing-success.tsx': { boxes: 1, why: NOTICE },
  'app/profile/account-security.tsx': { boxes: 1, why: NOTICE },
  'app/profile/trust-center.tsx': { boxes: 2, why: NOTICE },
  'app/safety/trading.tsx': { boxes: 1, why: NOTICE },
  'app/update/[id].tsx': { boxes: 1, why: NOTICE },
  'components/legal/LegalDocument.tsx': { boxes: 1, why: NOTICE },
  'components/safety/MemberTrustLine.tsx': { boxes: 1, why: NOTICE },
  'components/safety/TradeSafetyNote.tsx': { boxes: 1, why: NOTICE },
  'components/settings/ContactSheet.tsx': { boxes: 1, why: NOTICE },
  'app/housing/viewings.tsx': {
    boxes: 2,
    why: "A two-line segmented control: its track and segment. `SegmentedControl` and `Tabs` cut a label to one line, and \"Requests for your homes\" would be truncated.",
  },
  'components/community-social/CommentThread.tsx': {
    boxes: 1,
    why: 'A comment bubble that holds its replies; its fill marks how deep the reply is. A message, not a card.',
  },
  'components/conversation/TypingIndicator.tsx': {
    boxes: 1,
    why: 'The message bubble around the typing dots, with its 4 px tail corner. A message, not a card.',
  },
  'components/screens/community-life-events/CalendarTab.tsx': {
    boxes: 1,
    why: 'A day in the month grid, filled when it has events. A calendar cell, not a card.',
  },
};

const TAGS = new Set(['View', 'Pressable', 'TouchableOpacity', 'TouchableHighlight', 'Animated.View']);
const FILL = /(?:^|\s)bg-surface-(?:card|elevated|muted|background)(?=\s|$)/;
const STYLE_FILL = /backgroundColor:\s*tokens\.color\.surface\.(?:card|elevated|muted|background)\b/;
const RADIUS = /(?:^|\s)rounded-(?:md|lg|xl|2xl|3xl|\[(?:1[2-9]|[2-9]\d)px\])(?=\s|$)/;
/**
 * A class a Card may not carry: fill, edge, corners and shadow are Card's to decide, pressed and dark
 * variants included (`active:bg-…` overrode Card's own pressed fill). Tested one class at a time.
 */
const DRAWS = /^(?:bg-|border|rounded|shadow)/;
/** A class without its variant prefixes: `active:bg-x` is `bg-x`. */
const bare = (cls: string) => cls.slice(cls.lastIndexOf(':') + 1);
const STYLE_DRAWS = /\b(?:backgroundColor|borderColor|borderWidth|borderRadius|shadow\w*|elevation)\s*:/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks', '__mocks__'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.tsx$/.test(entry.name) ? [full] : [];
  });
}

/** Every string piece inside a node, joined: for an expression this guard cannot split into branches. */
function allPieces(node: import('typescript').Node): string {
  const pieces: string[] = [];
  const grab = (n: import('typescript').Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) pieces.push(n.text);
    else ts.forEachChild(n, grab);
  };
  grab(node);
  return pieces.join(' ');
}

/**
 * The class strings a className can produce: one per branch of each condition, so a filled pill in
 * one branch and an unfilled panel in the other do not read as a filled panel. Capped at 64.
 */
function alternatives(node: import('typescript').Node): string[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isJsxExpression(node)) return node.expression ? alternatives(node.expression) : [''];
  if (ts.isParenthesizedExpression(node)) return alternatives(node.expression);
  if (ts.isConditionalExpression(node)) return [...alternatives(node.whenTrue), ...alternatives(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return [...alternatives(node.right), ''];
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
      return [...alternatives(node.left), ...alternatives(node.right)];
    }
  }
  if (ts.isTemplateExpression(node)) {
    let acc = [node.head.text];
    for (const span of node.templateSpans) {
      const middles = alternatives(span.expression);
      acc = acc.flatMap((a) => middles.map((m) => `${a} ${m} ${span.literal.text}`)).slice(0, 64);
    }
    return acc;
  }
  return [allPieces(node)];
}

function classAlternatives(attr: import('typescript').JsxAttribute | undefined): string[] {
  return attr && attr.initializer ? alternatives(attr.initializer) : [''];
}

interface Site {
  file: string;
  line: number;
  detail: string;
}

/** Hand-drawn card boxes, and Cards that draw, in one file's source. */
function inspect(code: string, file: string): { boxes: Site[]; drawingCards: Site[]; cards: number } {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const boxes: Site[] = [];
  const drawingCards: Site[] = [];
  let cards = 0;
  const visit = (node: import('typescript').Node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const tag = opening.tagName.getText();
      const attrs = opening.attributes.properties.filter(ts.isJsxAttribute);
      const variants = classAlternatives(attrs.find((a) => a.name.getText() === 'className'));
      const style = attrs.find((a) => a.name.getText() === 'style')?.getText() ?? '';
      const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      if (tag === 'Card') {
        cards++;
        const drawn =
          variants.flatMap((v) => v.split(/\s+/)).find((c) => DRAWS.test(bare(c))) ?? style.match(STYLE_DRAWS)?.[0];
        if (drawn) drawingCards.push({ file, line, detail: `a Card that draws its own ${drawn}` });
      } else if (TAGS.has(tag)) {
        const box = variants.find((cls) => {
          if (!(FILL.test(cls) || STYLE_FILL.test(style)) || !RADIUS.test(cls)) return false;
          const w = Number(cls.match(/(?:^|\s)w-(\d+)(?=\s|$)/)?.[1] ?? 99);
          const h = Number(cls.match(/(?:^|\s)h-(\d+)(?=\s|$)/)?.[1] ?? 99);
          return !(w <= 20 && h <= 20);
        });
        if (box) boxes.push({ file, line, detail: `<${tag}> draws a card box (${box.match(RADIUS)?.[0].trim()}); use Card` });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { boxes, drawingCards, cards };
}

const boxes: Site[] = [];
const drawingCards: Site[] = [];
const boxCounts = new Map<string, number>();
let cardCount = 0;

for (const full of sourceFiles(SRC)) {
  const file = path.relative(SRC, full).split(path.sep).join('/');
  if (file === PRIMITIVE) continue;
  const code = fs.readFileSync(full, 'utf8');
  if (!/rounded|<Card\b/.test(code)) continue;
  const found = inspect(code, file);
  cardCount += found.cards;
  drawingCards.push(...found.drawingCards);
  if (found.boxes.length) boxCounts.set(file, found.boxes.length);
  const allowed = ALLOWED[file]?.boxes ?? 0;
  if (found.boxes.length > allowed) {
    // Name them all: which one is new is for the reader to see.
    boxes.push(...found.boxes.map((s) => (allowed ? { ...s, detail: `${s.detail} (${allowed} allowed here)` } : s)));
  }
}

describe('cards', () => {
  it('finds the cards it guards', () => {
    // A sweep that finds nothing passes for the wrong reason.
    expect(cardCount).toBeGreaterThan(500);
  });

  it('draws a card box only in Card', () => {
    expect(boxes.map((s) => `${s.file}:${s.line} ${s.detail}`)).toEqual([]);
  });

  it('keeps no stale allowance', () => {
    const stale = Object.entries(ALLOWED).flatMap(([file, { boxes: allowed }]) => {
      const found = boxCounts.get(file) ?? 0;
      if (found === 0) return [`${file} draws no card box now: delete its entry`];
      return found < allowed ? [`${file} draws ${found}: lower its entry from ${allowed}`] : [];
    });
    expect(stale).toEqual([]);
  });

  it('lets a Card place and arrange, never draw', () => {
    expect(drawingCards.map((s) => `${s.file}:${s.line} ${s.detail}`)).toEqual([]);
  });

  it('reads a box the way it is meant to', () => {
    const one = (jsx: string) => inspect(`const A = () => ${jsx};`, 'a.tsx');
    expect(one('<View className="bg-surface-card rounded-2xl border p-4" />').boxes).toHaveLength(1);
    expect(one('<View className={`bg-surface-muted ${x ? "rounded-xl" : "rounded-xl"}`} />').boxes).toHaveLength(1);
    expect(one('<View style={{ backgroundColor: tokens.color.surface.card }} className="rounded-2xl border" />').boxes).toHaveLength(1);
    expect(one('<View className="w-12 h-12 rounded-2xl bg-surface-muted" />').boxes).toHaveLength(0);
    expect(one('<View className="bg-surface-card rounded-full px-3" />').boxes).toHaveLength(0);
    // A filled pill in one branch and an unfilled panel in the other is neither a filled panel.
    expect(one('<View className={`p-4 ${c ? "bg-surface-card rounded-full" : "rounded-lg border"}`} />').boxes).toHaveLength(0);
    expect(one('<View className={`p-4 ${c ? "bg-surface-card rounded-2xl" : "bg-surface-muted rounded-xl"}`} />').boxes).toHaveLength(1);
    expect(one('<Card className="mb-3 active:bg-surface-muted" />').drawingCards).toHaveLength(1);
    expect(one('<Card className="mb-3 rounded-2xl" />').drawingCards).toHaveLength(1);
    expect(one('<Card className="mb-3 flex-row px-4 py-3" />').drawingCards).toHaveLength(0);
    expect(one('<Card style={{ borderColor: tokens.color.border.default }} />').drawingCards).toHaveLength(1);
  });

  it('keeps 16 px corners and the line edge', () => {
    // OD-4: 16 px cards. The edge is the border.default token, which is `line`.
    const card = fs.readFileSync(path.join(SRC, 'components', 'Card.tsx'), 'utf8');
    expect(card).toMatch(/base:\s*'rounded-lg'/);
    expect(card).toMatch(/outlined:\s*'bg-surface-card border border-line'/);
    const theme = JSON.parse(fs.readFileSync(path.join(SRC, 'design-system', 'theme.generated.json'), 'utf8'));
    expect(theme.borderRadius.lg).toBe('16px');
  });
});
