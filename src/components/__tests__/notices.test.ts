/**
 * Every notice is drawn by Notice — visual audit, Wave 2h (VI-069, VI-075).
 *
 * The audit found 13 "not available yet" components, each a module's copy of
 * the last, and some 80 warning, error and information panels drawn by hand:
 * pale amber whatever they meant, with corners from 12 to 24 px. In preview
 * builds most ended in an internal code such as `FRONTEND-PHASE16-GAP-008`
 * (VI-069). This guard holds four things:
 *
 * 1. A panel with a status fill is a `Notice`. A pill is `StatusPill`'s
 *    (`status-pills.test.ts`), and an icon disc is `EmptyState`'s, in its own PR.
 * 2. A panel does not borrow a status colour for its edge either: an alert is
 *    a `Notice`, not a card with a red outline.
 * 3. No gap code reaches the screen, in text or in what a screen reader says.
 *    Codes belong in logs and in the developer's registers, which a release
 *    build cannot open.
 * 4. A `Notice` is placed by its `className`, never drawn by it.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const SRC = path.resolve(__dirname, '../..');
const PRIMITIVE = 'components/Notice.tsx';

const REGISTER =
  "A developer's register of the backend's gaps. The codes are what it is for, and a release build cannot open it.";

/** Files that may show gap codes, with the reason. */
const CODES_ALLOWED: Record<string, string> = {
  // Release builds draw `AnalyticsGapUnavailable` in its place.
  'app/analytics/gaps.tsx': REGISTER,
  // Release builds draw `CommunityUnavailablePanel` in its place (`isEnabled`, from `areMultiCommunityGapsEnabled()`).
  'app/community/gaps.tsx': REGISTER,
  // `CreatorScreen` draws the unavailable state when `areCreatorGapsEnabled()` is off.
  'app/creator/gaps.tsx': REGISTER,
};

/** Panels that keep a status colour for a reason, counted per file. Lower or delete an entry as its panels go. */
const ALLOWED: Record<string, { panels: number; why: string }> = {
  'components/maps/RoutePanels.tsx': {
    panels: 1,
    why: 'The live turn-by-turn panel over the map. Its tint is the navigation phase (on course, off route, failed, arrived), and it holds the next instruction, the distance to it, Stop and a new route: a control, not a message about the screen.',
  },
  'components/monetization/PromotionPreview.tsx': {
    panels: 1,
    why: 'A drawing of the promoted slot in a preview of the feed, hidden from screen readers. Its amber edge marks the slot; it is not an alert.',
  },
};

const TAGS = new Set(['View', 'Pressable', 'TouchableOpacity', 'TouchableHighlight', 'Animated.View', 'SafeAreaView', 'Card']);
const TONE = '(?:success|warning|error|info)';
/** The tone at an alpha, its old fixed surface, or a step that does not exist (`bg-error-subtle` drew nothing). */
const FILL = new RegExp(`^bg-${TONE}-(?:surface|darkSurface|subtle|(?:default|solid)/\\d+)$`);
/** A status edge, or brand amber's (OD-2 keeps amber for the one primary action): the old alert look. */
const EDGE = new RegExp(`^border-(?:${TONE}-(?:default|solid)|primary-\\d+)(?:/\\d+)?$`);
/**
 * A status colour as a style: a token, or a tone map's `surface` (`tone.surface`, `colors.surface`).
 * The neutral surfaces (`tokens.color.surface.card`) are Card's, not a status.
 */
const STYLE_FILL = new RegExp(
  `backgroundColor:\\s*(?:\`\\$\\{)?(?:tokens\\.color\\.${TONE}\\.(?:surface|default|solid)\\b|(?!tokens\\.color\\.surface\\.)[A-Za-z_][\\w.]*\\.surface\\b(?!\\.))`,
);
const STYLE_EDGE = new RegExp(`borderColor:\\s*(?:\`\\$\\{)?tokens\\.color\\.(?:${TONE}\\.(?:default|solid)\\b|primary\\[)`);
const RADIUS = /(?:^|\s)rounded-(?:md|lg|xl|2xl|3xl|\[(?:1[2-9]|[2-9]\d)px\])(?=\s|$)/;
/** A class a Notice may not carry: it draws its own fill, edge, corners and padding. */
const DRAWS = /^(?:bg-|border|rounded|shadow|p[xytblr]?-)/;
const STYLE_DRAWS = /\b(?:backgroundColor|borderColor|borderWidth|borderRadius|padding\w*)\s*:/;
/** A class without its variant prefixes: `active:bg-x` is `bg-x`. */
const bare = (cls: string) => cls.slice(cls.lastIndexOf(':') + 1);

/** An expression that puts a gap's code, or the contract it is missing, on screen. */
const CODE_EXPR = /\b(?:missingContract|missingBackendCapability|requiredCapabilities|gapIds?)\b|\bgap\w*\.id\b/i;
/** A gap code written out. */
const CODE_TEXT = /\b[A-Z][A-Z0-9-]*-GAP-\d+\b/;
/** Attributes whose text a member reads or hears. */
const SPOKEN = new Set(['accessibilityLabel', 'accessibilityHint', 'title', 'subtitle', 'label', 'message', 'description', 'detail', 'body', 'text', 'placeholder']);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks', '__mocks__'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.tsx$/.test(entry.name) ? [full] : [];
  });
}

/** Every string piece inside a node, joined: for an expression this guard cannot split into branches. */
function allPieces(node: ts.Node): string {
  const pieces: string[] = [];
  const grab = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) pieces.push(n.text);
    else ts.forEachChild(n, grab);
  };
  grab(node);
  return pieces.join(' ');
}

/** The class strings a className can produce, one per branch of each condition. Capped at 64. */
function alternatives(node: ts.Node): string[] {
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

interface Site {
  file: string;
  line: number;
  detail: string;
}

interface Found {
  panels: Site[];
  codes: Site[];
  drawingNotices: Site[];
  notices: number;
}

/** Is this class string a panel: corners of 12 px or more, and not a small square such as an icon tile? */
function isPanel(cls: string): boolean {
  if (!RADIUS.test(cls)) return false;
  const w = Number(cls.match(/(?:^|\s)w-(\d+)(?=\s|$)/)?.[1] ?? 99);
  const h = Number(cls.match(/(?:^|\s)h-(\d+)(?=\s|$)/)?.[1] ?? 99);
  return !(w <= 20 && h <= 20);
}

function inspect(code: string, file: string): Found {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: Found = { panels: [], codes: [], drawingNotices: [], notices: 0 };
  const at = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;

  /**
   * `dev`: inside a `__DEV__` branch, which no release build runs, preview builds included, so a
   * code there reaches no member. The gap flags (`areXGapsEnabled()`) are not that: preview builds
   * turn them on, and the audit read its codes off one.
   */
  const visit = (node: ts.Node, dev = false): void => {
    const DEV = /\b__DEV__\b/;
    if (ts.isConditionalExpression(node) && DEV.test(node.condition.getText())) {
      visit(node.condition, dev);
      visit(node.whenTrue, true);
      visit(node.whenFalse, dev);
      return;
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && DEV.test(node.left.getText())) {
      visit(node.left, dev);
      visit(node.right, true);
      return;
    }
    const codeAt = (site: Site) => {
      if (!dev) found.codes.push(site);
    };

    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const tag = opening.tagName.getText();
      const attrs = opening.attributes.properties.filter(ts.isJsxAttribute);
      const classAttr = attrs.find((a) => a.name.getText() === 'className');
      const variants = classAttr?.initializer ? alternatives(classAttr.initializer) : [''];
      const style = attrs.find((a) => a.name.getText() === 'style')?.getText() ?? '';

      if (tag === 'Notice') {
        found.notices++;
        const drawn =
          variants.flatMap((v) => v.split(/\s+/)).find((c) => DRAWS.test(bare(c))) ?? style.match(STYLE_DRAWS)?.[0];
        if (drawn) found.drawingNotices.push({ file, line: at(node), detail: `a Notice that draws its own ${drawn}` });
      } else if (TAGS.has(tag)) {
        // A tinted fill counts on a panel whatever drew the corners: a Card is a panel by definition.
        const panel = (cls: string) => tag === 'Card' || isPanel(cls);
        const classes = (cls: string) => cls.split(/\s+/).map(bare);
        const filled = variants.find((cls) => panel(cls) && (classes(cls).some((c) => FILL.test(c)) || STYLE_FILL.test(style)));
        const edged = variants.find((cls) => panel(cls) && (classes(cls).some((c) => EDGE.test(c)) || STYLE_EDGE.test(style)));
        if (filled !== undefined) {
          found.panels.push({ file, line: at(node), detail: `<${tag}> draws a status panel; use Notice` });
        } else if (edged !== undefined) {
          found.panels.push({ file, line: at(node), detail: `<${tag}> draws an alert with a status edge; use Notice` });
        }
      }

      for (const attr of attrs) {
        const name = attr.name.getText();
        if (!SPOKEN.has(name) || !attr.initializer) continue;
        const text = attr.initializer.getText();
        if (CODE_EXPR.test(text) || CODE_TEXT.test(text)) {
          codeAt({ file, line: at(attr), detail: `${name} carries a gap code` });
        }
      }
    }

    // What an element renders: its text and the expressions among its children.
    if (ts.isJsxText(node) && CODE_TEXT.test(node.getText())) {
      codeAt({ file, line: at(node), detail: 'a gap code written on screen' });
    }
    if (ts.isJsxExpression(node) && node.expression && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      const text = node.expression.getText();
      // A child that renders elements of its own is visited through them, not read whole, except
      // for what it maps over: `{gap.missingContract.map((line) => <Text>{line}</Text>)}` shows codes.
      const rendersElements = /<[A-Za-z]/.test(text);
      const read = rendersElements ? text.split(/=>|</)[0] : text;
      if (CODE_EXPR.test(read) || CODE_TEXT.test(read)) {
        codeAt({ file, line: at(node), detail: `renders a gap code: {${read.replace(/\s+/g, ' ').trim().slice(0, 60)}}` });
      }
    }
    ts.forEachChild(node, (child) => visit(child, dev));
  };
  visit(source);
  return found;
}

const panels: Site[] = [];
const codes: Site[] = [];
const drawingNotices: Site[] = [];
const panelCounts = new Map<string, number>();
const codeFiles = new Set<string>();
let noticeCount = 0;

for (const full of sourceFiles(SRC)) {
  const file = path.relative(SRC, full).split(path.sep).join('/');
  if (file === PRIMITIVE) continue;
  const code = fs.readFileSync(full, 'utf8');
  const found = inspect(code, file);
  noticeCount += found.notices;
  drawingNotices.push(...found.drawingNotices);
  if (found.codes.length) codeFiles.add(file);
  if (!CODES_ALLOWED[file]) codes.push(...found.codes);
  if (found.panels.length) panelCounts.set(file, found.panels.length);
  const allowed = ALLOWED[file]?.panels ?? 0;
  if (found.panels.length > allowed) {
    panels.push(...found.panels.map((s) => (allowed ? { ...s, detail: `${s.detail} (${allowed} allowed here)` } : s)));
  }
}

const list = (sites: Site[]) => sites.map((s) => `${s.file}:${s.line} ${s.detail}`);

describe('notices', () => {
  it('finds the notices it guards', () => {
    // A sweep that finds nothing passes for the wrong reason.
    expect(noticeCount).toBeGreaterThan(90);
  });

  it('draws a status panel only in Notice', () => {
    expect(list(panels)).toEqual([]);
  });

  it('keeps no stale allowance', () => {
    const stale = Object.entries(ALLOWED).flatMap(([file, { panels: allowed }]) => {
      const found = panelCounts.get(file) ?? 0;
      if (found === 0) return [`${file} draws no status panel now: delete its entry`];
      return found < allowed ? [`${file} draws ${found}: lower its entry from ${allowed}`] : [];
    });
    const staleCodes = Object.keys(CODES_ALLOWED)
      .filter((file) => !codeFiles.has(file))
      .map((file) => `${file} shows no gap code now: delete its entry`);
    expect([...stale, ...staleCodes]).toEqual([]);
  });

  it('puts no gap code on screen', () => {
    expect(list(codes)).toEqual([]);
  });

  it('lets a Notice place itself, never draw', () => {
    expect(list(drawingNotices)).toEqual([]);
  });

  it('reads a panel and a code the way they are meant to', () => {
    const one = (jsx: string) => inspect(`const A = () => ${jsx};`, 'a.tsx');
    expect(one('<View className="rounded-2xl bg-warning-default/10 p-4" />').panels).toHaveLength(1);
    expect(one('<View className="rounded-xl bg-error-subtle px-4 py-3" />').panels).toHaveLength(1);
    expect(one('<View style={{ backgroundColor: tokens.color.info.surface }} className="rounded-2xl border p-4" />').panels).toHaveLength(1);
    expect(one('<View style={{ backgroundColor: `${tokens.color.warning.default}14` }} className="rounded-xl p-3" />').panels).toHaveLength(1);
    expect(one('<View style={{ backgroundColor: tone.surface, borderColor: `${tone.default}44` }} className="rounded-3xl border p-4" />').panels).toHaveLength(1);
    expect(one('<View style={{ backgroundColor: tokens.color.surface.card }} className="rounded-2xl p-4" />').panels).toHaveLength(0);
    expect(one('<View className="rounded-2xl border border-error-default/30 bg-surface-card p-4" />').panels).toHaveLength(1);
    expect(one('<Card style={{ borderColor: tokens.color.warning.default }} />').panels).toHaveLength(1);
    expect(one('<View style={{ backgroundColor: tokens.color.surface.elevated, borderColor: tokens.color.primary[500] }} className="rounded-2xl border px-4 py-3" />').panels).toHaveLength(1);
    // A pill is StatusPill's (status-pills.test.ts) and an icon disc is EmptyState's: not notices.
    expect(one('<View className="rounded-full bg-warning-default/10 px-2 py-0.5" />').panels).toHaveLength(0);
    expect(one('<View className="w-12 h-12 rounded-xl bg-info-default/10" />').panels).toHaveLength(0);
    expect(one('<View className="rounded-2xl bg-surface-card p-4" />').panels).toHaveLength(0);
    expect(one('<Notice className="mt-4" tone="warning" />').drawingNotices).toHaveLength(0);
    expect(one('<Notice className="mt-4 p-2" />').drawingNotices).toHaveLength(1);
    expect(one('<Notice style={{ backgroundColor: "red" }} />').drawingNotices).toHaveLength(1);
    expect(one('<Text>{gap.id} · needs {gap.missingContract[0]}</Text>').codes.length).toBeGreaterThan(0);
    expect(one('<Text>FRONTEND-PHASE16-GAP-008</Text>').codes).toHaveLength(1);
    expect(one('<View accessibilityLabel={`${gap.id}. ${gap.title}`} />').codes).toHaveLength(1);
    expect(one('<View key={gap.id} testID={`gap-${gap.id}`}><Text>{gap.title}</Text></View>').codes).toHaveLength(0);
    expect(one('<View>{gap.missingContract.slice(0, 3).map((line) => <Text key={line}>{line}</Text>)}</View>').codes).toHaveLength(1);
    expect(one('<View>{gaps.map((gap) => <Text key={gap.id}>{gap.title}</Text>)}</View>').codes).toHaveLength(0);
    expect(one('<Text>{gapIds.join(" · ")}</Text>').codes).toHaveLength(1);
    // A development build may name the gap; a preview build, which turns the gap flags on, may not.
    expect(one('<View>{__DEV__ ? <Text>{gap.id}</Text> : null}</View>').codes).toHaveLength(0);
    expect(one('<View>{typeof __DEV__ !== "undefined" && __DEV__ && <Text>{gap.missingContract[0]}</Text>}</View>').codes).toHaveLength(0);
    expect(one('<View>{isDev ? <Text>{gap.id}</Text> : null}</View>').codes).toHaveLength(1);
  });
});
