/**
 * Every status pill is drawn by StatusPill, from one tone map — visual audit, Wave 2i (VI-064).
 *
 * The audit counted more than ten badge components and four tone maps with four
 * vocabularies, so the same state could be green in one module and grey in
 * another: an accepted job application was grey while a claimed reward was green
 * (VI-064). Padding and corners changed from badge to badge, and the fills were
 * pastel. This guard holds five things:
 *
 * 1. A pill or a small tag that carries a status colour, in its fill, its edge or
 *    the words inside it, is a `StatusPill`. A pressable pill is a chip or a
 *    button, not a status; a dot, an icon disc and a progress bar are not pills.
 * 2. The old tone maps are gone: `StatusPill`'s `STATUS_TEXT` and
 *    `STATUS_ICON_TONE` are the one map from a tone to colour.
 * 3. Every status vocabulary is `StatusTone`: positive, pending, warning,
 *    negative, neutral, brand.
 * 4. A `StatusPill` is placed by its `className`, never drawn by it.
 * 5. Every tone's words read at 4.5:1 or more on the pill, in both schemes.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { schemeColours } from '@/design-system/tokens';
import { STATUS_TEXT } from '@/components/StatusPill';
import { STATUS_TONES } from '@/lib/domain/status-tone';

const SRC = path.resolve(__dirname, '../..');
const PRIMITIVE = 'components/StatusPill.tsx';

/** Pills that keep a status colour for a reason, counted per file. Lower or delete an entry as its pills go. */
const ALLOWED: Record<string, { pills: number; why: string }> = {};

/** The tone maps this PR removed. None may come back under its old name. */
const OLD_MAPS = ['useToneColours', 'useStatusColours', 'statusIconTone', 'STATE_ICON_TONE', 'STATUS_ICON_TONES', 'toneColors'];

/** Where each former vocabulary lives, and how it must now read. */
const VOCABULARIES: { file: string; reads: RegExp }[] = [
  { file: 'lib/domain/community-state.ts', reads: /export type StateTone = StatusTone;/ },
  { file: 'lib/domain/creator-economy.ts', reads: /export type \{ StatusTone \};/ },
  { file: 'lib/domain/financial-status.ts', reads: /export type \{ StatusTone \};/ },
  { file: 'types/automation.ts', reads: /tone: StatusTone;/ },
];

const BOXES = new Set(['View', 'Animated.View']);
const TONE = '(?:success|warning|error|info)';
const FILL = new RegExp(`^bg-${TONE}-\\w+(?:/\\d+)?$`);
const EDGE = new RegExp(`^border-${TONE}-\\w+(?:/\\d+)?$`);
const STYLE_FILL = new RegExp(
  `backgroundColor:\\s*(?:\`\\$\\{)?(?:tokens\\.color\\.${TONE}\\.\\w+|(?!tokens\\.color\\.surface\\.)[A-Za-z_][\\w.]*\\.(?:surface|bg|background)\\b(?!\\.)|background\\b|surface\\b|tone\\b)`,
);
const STYLE_EDGE = new RegExp(`borderColor:\\s*(?:\`\\$\\{)?(?:tokens\\.color\\.${TONE}\\.\\w+|tone\\b)`);
const TEXT = new RegExp(`^text-${TONE}-default$`);
const STYLE_TEXT = new RegExp(
  `color:\\s*(?:tokens\\.color\\.${TONE}\\.\\w+|[A-Za-z_][\\w.]*\\.(?:fg|foreground)\\b|foreground\\b|fg\\b|colou?r\\b|tone\\b)`,
);
const PILL = /(?:^|\s)rounded-full(?=\s|$)/;
const TAG = /(?:^|\s)rounded(?:-sm|-md)?(?=\s|$)/;
const SNUG = /(?:^|\s)py-(?:0|0\.5|1|px)(?=\s|$)/;
/** A class StatusPill may not carry: it draws its own fill, edge, corners, padding, height and words. */
const DRAWS = /^(?:bg-|border|rounded|shadow|p[xytblr]?-|min-h-|h-|text-|font-|uppercase|tracking-)/;
const STYLE_DRAWS = /\b(?:backgroundColor|borderColor|borderWidth|borderRadius|padding\w*|height|minHeight|color)\s*:/;
const bare = (cls: string) => cls.slice(cls.lastIndexOf(':') + 1);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks', '__mocks__'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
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

/** Is this a pill or a small tag, and not a dot, a disc or a bar? */
function isPill(cls: string, style = ''): boolean {
  if (!PILL.test(cls) && !(TAG.test(cls) && SNUG.test(cls))) return false;
  if (/\bwidth:/.test(style) && /\bheight:/.test(style)) return false; // a dot sized in its style
  const w = cls.match(/(?:^|\s)w-([\d.]+)(?=\s|$)/)?.[1];
  const h = cls.match(/(?:^|\s)h-([\d.]+|full)(?=\s|$)/)?.[1];
  if (w && h && w === h) return false; // a dot or an icon disc
  if (h === 'full') return false; // a progress bar's fill
  return true;
}

interface Site {
  file: string;
  line: number;
  detail: string;
}

interface Found {
  pills: Site[];
  drawingPills: Site[];
  statusPills: number;
  oldMaps: Site[];
}

const classesOf = (opening: ts.JsxOpeningLikeElement) => {
  const attr = opening.attributes.properties.filter(ts.isJsxAttribute).find((a) => a.name.getText() === 'className');
  return attr?.initializer ? alternatives(attr.initializer) : [''];
};
const styleOf = (opening: ts.JsxOpeningLikeElement) =>
  opening.attributes.properties.filter(ts.isJsxAttribute).find((a) => a.name.getText() === 'style')?.getText() ?? '';

function inspect(code: string, file: string): Found {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, kind);
  const found: Found = { pills: [], drawingPills: [], statusPills: 0, oldMaps: [] };
  const at = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;

  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) && OLD_MAPS.includes(node.text)) {
      found.oldMaps.push({ file, line: at(node), detail: `${node.text} is an old tone map; use StatusPill's` });
    }
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const tag = opening.tagName.getText();
      const variants = classesOf(opening);
      const style = styleOf(opening);

      if (tag === 'StatusPill') {
        found.statusPills++;
        const drawn = variants.flatMap((v) => v.split(/\s+/)).find((c) => DRAWS.test(bare(c))) ?? style.match(STYLE_DRAWS)?.[0];
        if (drawn) found.drawingPills.push({ file, line: at(node), detail: `a StatusPill that draws its own ${drawn}` });
      } else if (BOXES.has(tag)) {
        const pill = variants.find((cls) => isPill(cls, style));
        if (pill !== undefined) {
          const classes = variants.flatMap((v) => v.split(/\s+/)).map(bare);
          const fill = classes.some((c) => FILL.test(c)) || STYLE_FILL.test(style);
          const edge = classes.some((c) => EDGE.test(c)) || STYLE_EDGE.test(style);
          // The words: a Text directly inside the pill, in a status colour.
          const words =
            ts.isJsxElement(node) &&
            node.children.some((child) => {
              if (!ts.isJsxElement(child) && !ts.isJsxSelfClosingElement(child)) return false;
              const inner = ts.isJsxElement(child) ? child.openingElement : child;
              if (inner.tagName.getText() !== 'Text') return false;
              const innerClasses = classesOf(inner).flatMap((v) => v.split(/\s+/)).map(bare);
              return innerClasses.some((c) => TEXT.test(c)) || STYLE_TEXT.test(styleOf(inner));
            });
          if (fill || edge || words) {
            const how = [fill && 'fill', edge && 'edge', words && 'words'].filter(Boolean).join(' and ');
            found.pills.push({ file, line: at(node), detail: `<${tag}> draws a status pill (its ${how}); use StatusPill` });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const pills: Site[] = [];
const drawingPills: Site[] = [];
const oldMaps: Site[] = [];
const pillCounts = new Map<string, number>();
let statusPillCount = 0;

for (const full of sourceFiles(SRC)) {
  const file = path.relative(SRC, full).split(path.sep).join('/');
  if (file === PRIMITIVE) continue;
  const code = fs.readFileSync(full, 'utf8');
  const found = inspect(code, file);
  statusPillCount += found.statusPills;
  drawingPills.push(...found.drawingPills);
  oldMaps.push(...found.oldMaps);
  if (found.pills.length) pillCounts.set(file, found.pills.length);
  const allowed = ALLOWED[file]?.pills ?? 0;
  if (found.pills.length > allowed) {
    pills.push(...found.pills.map((s) => (allowed ? { ...s, detail: `${s.detail} (${allowed} allowed here)` } : s)));
  }
}

const list = (sites: Site[]) => sites.map((s) => `${s.file}:${s.line} ${s.detail}`);

/** WCAG 2 contrast between two `#RRGGBB` colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(bl);
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The scheme role a `text-…` class reads: `text-success-default` reads `success`. */
const roleOf = (cls: string) => cls.replace(/^text-/, '').replace(/-default$/, '');

describe('status pills', () => {
  it('finds the pills it guards', () => {
    // A sweep that finds nothing passes for the wrong reason.
    expect(statusPillCount).toBeGreaterThan(70);
  });

  it('draws a status pill only in StatusPill', () => {
    expect(list(pills)).toEqual([]);
  });

  it('keeps no stale allowance', () => {
    const stale = Object.entries(ALLOWED).flatMap(([file, { pills: allowed }]) => {
      const found = pillCounts.get(file) ?? 0;
      if (found === 0) return [`${file} draws no status pill now: delete its entry`];
      return found < allowed ? [`${file} draws ${found}: lower its entry from ${allowed}`] : [];
    });
    expect(stale).toEqual([]);
  });

  it('maps a tone to colour in one place', () => {
    expect(list(oldMaps)).toEqual([]);
  });

  it('speaks one vocabulary', () => {
    const drifted = VOCABULARIES.filter(({ file, reads }) => !reads.test(fs.readFileSync(path.join(SRC, file), 'utf8'))).map(
      ({ file }) => `${file} names its tones in its own words again`,
    );
    expect(drifted).toEqual([]);
  });

  it('lets a StatusPill place itself, never draw', () => {
    expect(list(drawingPills)).toEqual([]);
  });

  it.each(['light', 'dark'] as const)('reads every tone at 4.5:1 or more on the pill in %s', (scheme) => {
    const colours = schemeColours[scheme] as Record<string, string>;
    const weak = STATUS_TONES.map((tone) => {
      const role = roleOf(STATUS_TEXT[tone]);
      return { tone, role, ratio: Number(contrast(colours[role], colours['surface-muted']).toFixed(2)) };
    }).filter(({ ratio }) => !(ratio >= 4.5));

    expect(weak).toEqual([]);
  });

  it('reads a pill the way it is meant to', () => {
    const one = (jsx: string) => inspect(`const A = () => ${jsx};`, 'a.tsx');
    expect(one('<View className="rounded-full px-2 py-0.5" style={{ backgroundColor: tokens.color.success.surface }}><Text>Done</Text></View>').pills).toHaveLength(1);
    expect(one('<View className="rounded-full px-2.5 py-1 bg-surface-muted"><Text className="text-error-default">Failed</Text></View>').pills).toHaveLength(1);
    expect(one('<View className="px-1.5 py-0.5 rounded" style={{ backgroundColor: palette.bg }}><Text>Estimate</Text></View>').pills).toHaveLength(1);
    expect(one('<View style={{ backgroundColor: `${tone}1A`, borderColor: `${tone}44` }} className="rounded-full border px-2.5 py-1" />').pills).toHaveLength(1);
    expect(one('<View className={`flex-row rounded-full ${small ? "px-2 py-0.5" : "px-2.5 py-1"}`} style={{ backgroundColor: colours.bg }} />').pills).toHaveLength(1);
    // Not pills: a dot, an icon disc, a progress bar, a pressable chip, a neutral tag with neutral words.
    expect(one('<View className="w-1.5 h-1.5 bg-success-default rounded-full" />').pills).toHaveLength(0);
    expect(one('<View className="w-10 h-10 rounded-full" style={{ backgroundColor: tokens.color.info.surface }} />').pills).toHaveLength(0);
    expect(one('<View className="h-full bg-info-default rounded-full" />').pills).toHaveLength(0);
    expect(one('<View style={{ backgroundColor: tokens.color.success.default, width: 9, height: 9 }} className="rounded-full mr-3" />').pills).toHaveLength(0);
    expect(one('<View style={{ backgroundColor: surface }} className="rounded-full px-2 py-0.5"><Text style={{ color: colour }}>Stale</Text></View>').pills).toHaveLength(1);
    expect(one('<Pressable className="rounded-full border px-3 py-1 border-success-default" />').pills).toHaveLength(0);
    expect(one('<View className="rounded-full px-2 py-0.5 bg-surface-muted"><Text className="text-content-secondary">Draft</Text></View>').pills).toHaveLength(0);
    expect(one('<StatusPill label="Live" className="mt-1" />').drawingPills).toHaveLength(0);
    expect(one('<StatusPill label="Live" className="mt-1 px-3" />').drawingPills).toHaveLength(1);
    expect(one('function f() { return useToneColours("positive"); }').oldMaps).toHaveLength(1);
  });
});
