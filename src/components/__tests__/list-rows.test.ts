/**
 * Every menu row is drawn by ListRow — visual audit, Wave 2j (VI-038).
 *
 * My Profile drew one action, "open this section", in four colours: an
 * "OPEN →" in grey, teal, amber or muted on each of fifteen cards. Settings, the
 * Wallet and Analytics hubs, a community's pages and the Grow dashboard each
 * drew their menu rows their own way. This guard holds three things:
 *
 * 1. A menu row is a `ListRow`. A menu row is a pressable that starts with an
 *    icon, holds a title and at most a subtitle and a value, and ends in a
 *    chevron or an arrow: the shape, whatever the component is called. A card
 *    with a picture or a body is content, not a menu row.
 * 2. Nothing says "OPEN →": a row says that it opens with its chevron, in the
 *    same grey everywhere.
 * 3. A `ListRow` or `ListGroup` is placed by its `className`, never drawn by it.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const SRC = path.resolve(__dirname, '../..');
const PRIMITIVE = 'components/ListRow.tsx';

/** Rows that keep their own shape for a reason, counted per file. Lower or delete an entry as its rows go. */
const ALLOWED: Record<string, { rows: number; why: string }> = {
  'app/(tabs)/index.tsx': {
    rows: 2,
    why: "Two Home prompts with a body of their own, not menu rows: the invitation to choose communities, whose second sentence says it can be skipped, and the notice that the feed's picks are popular, not yours yet.",
  },
  'components/screens/community-life-events/SavedTab.tsx': {
    rows: 2,
    why: "A saved event's compact card, as the Events and Directory tabs draw it: a picture slot, the category, the title, and the date and place with an icon of its own. Content, not a menu row.",
  },
};

const PRESS = new Set(['TouchableOpacity', 'Pressable', 'TouchableHighlight', 'Card']);
const CHEVRON = /^(?:chevron-forward|chevron-forward-outline|arrow-forward|arrow-forward-outline|chevron-right)$/;
const PICTURE = new Set(['Image', 'ExpoImage', 'ImageBackground', 'Avatar', 'MapView']);
const ARROW_TEXT = /(?:^|[\s>])(?:OPEN|Open)\s*→/;
/** A class a ListRow or ListGroup may not carry: they draw their own fill, edge, corners, padding and type. */
const DRAWS = /^(?:bg-|border|rounded|shadow|p[xytblr]?-|min-h-|h-|text-|font-)/;
const bare = (cls: string) => cls.slice(cls.lastIndexOf(':') + 1);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks', '__mocks__'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.tsx$/.test(entry.name) ? [full] : [];
  });
}

const tagOf = (node: ts.JsxElement | ts.JsxSelfClosingElement) =>
  (ts.isJsxElement(node) ? node.openingElement : node).tagName.getText();
const attrOf = (node: ts.JsxElement | ts.JsxSelfClosingElement, name: string) =>
  (ts.isJsxElement(node) ? node.openingElement : node).attributes.properties
    .filter(ts.isJsxAttribute)
    .find((a) => a.name.getText() === name);
const literal = (attr: ts.JsxAttribute | undefined) => {
  const init = attr?.initializer;
  if (!init) return '';
  if (ts.isStringLiteral(init)) return init.text;
  if (ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression)) return init.expression.text;
  return init.getText();
};

/** The JSX elements inside a node, in source order, outermost first. */
function descendants(node: ts.Node): (ts.JsxElement | ts.JsxSelfClosingElement)[] {
  const out: (ts.JsxElement | ts.JsxSelfClosingElement)[] = [];
  const walk = (n: ts.Node) => {
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) out.push(n);
    ts.forEachChild(n, walk);
  };
  ts.forEachChild(node, walk);
  return out;
}

interface Site {
  file: string;
  line: number;
  detail: string;
}

interface Found {
  rows: Site[];
  arrows: Site[];
  drawing: Site[];
  listRows: number;
}

/** Is this pressable a menu row: an icon first, a chevron or arrow last, a few words between, no picture? */
function isMenuRow(node: ts.JsxElement): boolean {
  const inner = descendants(node);
  if (inner.some((d) => PRESS.has(tagOf(d)) && (tagOf(d) !== 'Card' || attrOf(d, 'onPress')))) return false;
  if (inner.some((d) => PICTURE.has(tagOf(d)))) return false;
  const icons = inner.filter((d) => tagOf(d) === 'Icon');
  const texts = inner.filter((d) => tagOf(d) === 'Text');
  if (icons.length === 0 || texts.length === 0 || texts.length > 3) return false;
  const first = inner.find((d) => tagOf(d) === 'Icon' || tagOf(d) === 'Text');
  if (!first || tagOf(first) !== 'Icon') return false;
  const last = inner[inner.length - 1];
  const endsInChevron = tagOf(last) === 'Icon' && CHEVRON.test(literal(attrOf(last, 'name')));
  const endsInArrow = tagOf(last) === 'Text' && ARROW_TEXT.test(last.getText());
  return endsInChevron || endsInArrow;
}

function inspect(code: string, file: string): Found {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: Found = { rows: [], arrows: [], drawing: [], listRows: 0 };
  const at = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;

  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = tagOf(node);
      if (tag === 'ListRow' || tag === 'ListGroup') {
        if (tag === 'ListRow') found.listRows++;
        const cls = literal(attrOf(node, 'className'));
        const drawn = cls.split(/\s+/).find((c) => DRAWS.test(bare(c)));
        if (drawn) found.drawing.push({ file, line: at(node), detail: `a ${tag} that draws its own ${drawn}` });
      } else if (ts.isJsxElement(node) && PRESS.has(tag) && (tag !== 'Card' || attrOf(node, 'onPress'))) {
        if (isMenuRow(node)) found.rows.push({ file, line: at(node), detail: `<${tag}> draws a menu row; use ListRow` });
      }
    }
    if (ts.isJsxText(node) && ARROW_TEXT.test(node.getText())) {
      found.arrows.push({ file, line: at(node), detail: '"OPEN →": a row opens with its chevron' });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const rows: Site[] = [];
const arrows: Site[] = [];
const drawing: Site[] = [];
const rowCounts = new Map<string, number>();
let listRowCount = 0;

for (const full of sourceFiles(SRC)) {
  const file = path.relative(SRC, full).split(path.sep).join('/');
  if (file === PRIMITIVE) continue;
  const found = inspect(fs.readFileSync(full, 'utf8'), file);
  listRowCount += found.listRows;
  arrows.push(...found.arrows);
  drawing.push(...found.drawing);
  if (found.rows.length) rowCounts.set(file, found.rows.length);
  const allowed = ALLOWED[file]?.rows ?? 0;
  if (found.rows.length > allowed) {
    rows.push(...found.rows.map((s) => (allowed ? { ...s, detail: `${s.detail} (${allowed} allowed here)` } : s)));
  }
}

const list = (sites: Site[]) => sites.map((s) => `${s.file}:${s.line} ${s.detail}`);

describe('list rows', () => {
  it('finds the rows it guards', () => {
    // A sweep that finds nothing passes for the wrong reason.
    expect(listRowCount).toBeGreaterThan(55);
  });

  it('draws a menu row only in ListRow', () => {
    expect(list(rows)).toEqual([]);
  });

  it('keeps no stale allowance', () => {
    const stale = Object.entries(ALLOWED).flatMap(([file, { rows: allowed }]) => {
      const found = rowCounts.get(file) ?? 0;
      if (found === 0) return [`${file} draws no menu row now: delete its entry`];
      return found < allowed ? [`${file} draws ${found}: lower its entry from ${allowed}`] : [];
    });
    expect(stale).toEqual([]);
  });

  it('says that a row opens with its chevron, not "OPEN →"', () => {
    expect(list(arrows)).toEqual([]);
  });

  it('lets a ListRow and a ListGroup place themselves, never draw', () => {
    expect(list(drawing)).toEqual([]);
  });

  it('reads a menu row the way it is meant to', () => {
    const one = (jsx: string) => inspect(`const A = () => ${jsx};`, 'a.tsx');
    expect(one('<TouchableOpacity onPress={go}><Icon name="wallet-outline" /><View><Text>Wallet</Text><Text>Balance</Text></View><Icon name="chevron-forward" /></TouchableOpacity>').rows).toHaveLength(1);
    expect(one('<Card onPress={go}><View><Icon name="person-outline" /></View><Text>Profile</Text><Text>OPEN →</Text></Card>').rows).toHaveLength(1);
    expect(one('<Card onPress={go}><Icon name="person-outline" /><Text>Profile</Text><Text>OPEN →</Text></Card>').arrows).toHaveLength(1);
    // Not menu rows: a card with a picture, a card with a body, a row with no leading icon, a card that does not open.
    expect(one('<Card onPress={go}><Image source={a} /><Text>Flat in Rose Hill</Text><Icon name="chevron-forward" /></Card>').rows).toHaveLength(0);
    expect(one('<Card onPress={go}><Icon name="a" /><Text>T</Text><Text>S</Text><Text>B</Text><Text>C</Text><Icon name="chevron-forward" /></Card>').rows).toHaveLength(0);
    expect(one('<TouchableOpacity onPress={go}><Text>See all</Text><Icon name="chevron-forward" /></TouchableOpacity>').rows).toHaveLength(0);
    expect(one('<Card><Icon name="a" /><Text>T</Text><Icon name="chevron-forward" /></Card>').rows).toHaveLength(0);
    expect(one('<ListRow title="Wallet" className="mt-2" />').drawing).toHaveLength(0);
    expect(one('<ListRow title="Wallet" className="px-6" />').drawing).toHaveLength(1);
    expect(one('<ListGroup className="mb-6 rounded-2xl" />').drawing).toHaveLength(1);
  });
});
