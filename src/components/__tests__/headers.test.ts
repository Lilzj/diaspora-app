/**
 * One screen header, and it owns the top inset — visual audit, Wave 2f.
 *
 * The audit found six header patterns (VI-009): the shared centred bar, a large
 * title in the content, three module headers with a subtitle, a left title
 * beside a back chevron, an uppercase title between outlined circles, and a back
 * button floating over a photo. Two of them could meet inside one flow, and a
 * screen could show a bar title and a large title at once (VI-041). Headers
 * relied on their screen's `SafeAreaView` for the status bar's inset, so one
 * without it drew its back arrow over the clock (VI-055), and screens drew their
 * first frame with no inset at all and then jumped down (VI-062).
 *
 * `ScreenHeader` is now the one header, in three variants, and it pads the
 * status bar itself. So this fails on:
 *   - a back button drawn anywhere but `ScreenHeader`, outside the files in
 *     `ALLOWED`, each with its reason, which must still draw one;
 *   - a `ScreenHeader`, or one of the headers drawn from it that a screen lays
 *     out itself (`HEADERS`), inside a `SafeAreaView` that pads the top as well,
 *     which would put the inset in twice. Its `edges` must be written in place,
 *     without `'top'`;
 *   - a safe-area provider that starts with no insets.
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
const PRIMITIVE = 'components/ScreenHeader.tsx';
const HEADERS = new Set(['ScreenHeader', 'WizardHeader', 'GroupScopeHeader']);
const HEADER_TAG = /<(?:ScreenHeader|WizardHeader|GroupScopeHeader)\b/g;

/** Files that may draw a back arrow of their own, and why. Each must still draw one, or the entry is stale. */
const ALLOWED: Record<string, string> = {
  'components/DatePickerInput.tsx':
    "The calendar's previous-month arrow. It pages the calendar; it does not leave the screen.",
  'components/screens/housing-create/AvailabilityPicker.tsx':
    "The calendar's previous-month arrow. It pages the calendar; it does not leave the screen.",
  'components/conversation/ConversationHeader.tsx':
    "The chat header. The other person's avatar, name and presence are its title, so it is a bar of its own, drawn from the same IconButton and inset as ScreenHeader.",
  'app/guide/[id].tsx':
    "The guide reader's bar. In reading mode it takes the reading theme's colours (sepia, light or dark) rather than the app's scheme, which IconButton and ScreenHeader always follow (VI-085). It owns the top inset the way ScreenHeader does.",
  'app/marketplace/create.tsx':
    "The photo gallery's move-earlier arrow. It reorders the photos; it does not leave the screen.",
};

/** A back arrow or chevron, by name, wherever an icon name is given. */
const BACK = /['"](?:arrow-back|chevron-back)[a-z-]*['"]/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks', '__mocks__'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.tsx$/.test(entry.name) ? [full] : [];
  });
}

interface Site {
  file: string;
  line: number;
  detail: string;
}

const tagOf = (node: import('typescript').Node): string | null =>
  ts.isJsxElement(node)
    ? node.openingElement.tagName.getText()
    : ts.isJsxSelfClosingElement(node)
      ? node.tagName.getText()
      : null;

/** What a `SafeAreaView`'s `edges` say about the top: absent, a literal list, or unreadable. */
function padsTop(safeArea: import('typescript').JsxElement): string | null {
  const edges = safeArea.openingElement.attributes.properties.find(
    (a): a is import('typescript').JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === 'edges',
  );
  if (!edges) return 'pads every edge, the top among them';
  const value = edges.initializer && ts.isJsxExpression(edges.initializer) ? edges.initializer.expression : undefined;
  if (!value || !ts.isArrayLiteralExpression(value) || !value.elements.every(ts.isStringLiteral)) {
    return `has edges this guard cannot read (${edges.initializer?.getText() ?? 'none'}): write them in place`;
  }
  return value.elements.some((e) => (e as import('typescript').StringLiteral).text === 'top') ? "pads the top ('top' in its edges)" : null;
}

/** Every header in `code` that sits inside a `SafeAreaView` padding the top as well. */
function insetViolations(code: string, file: string): Site[] {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: Site[] = [];
  const visit = (node: import('typescript').Node) => {
    const tag = tagOf(node);
    if (tag && HEADERS.has(tag)) {
      for (let up = node.parent; up; up = up.parent) {
        if (ts.isJsxElement(up) && tagOf(up) === 'SafeAreaView') {
          const why = padsTop(up);
          if (why) {
            found.push({
              file,
              line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
              detail: `<${tag}> inside a SafeAreaView that ${why}`,
            });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const backButtons = new Map<string, number[]>();
const insets: Site[] = [];
let headerCount = 0;

for (const full of sourceFiles(SRC)) {
  const file = path.relative(SRC, full).split(path.sep).join('/');
  const code = fs.readFileSync(full, 'utf8');
  const headers = (code.match(HEADER_TAG) ?? []).length;
  headerCount += headers;
  if (headers > 0) insets.push(...insetViolations(code, file));
  if (!BACK.test(code)) continue;

  const source = ts.createSourceFile(full, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const visit = (node: import('typescript').Node) => {
    if (ts.isJsxAttribute(node) && ['name', 'icon'].includes(node.name.getText()) && node.initializer && BACK.test(node.initializer.getText())) {
      const lines = backButtons.get(file) ?? [];
      lines.push(source.getLineAndCharacterOfPosition(node.getStart()).line + 1);
      backButtons.set(file, lines);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

describe('screen headers', () => {
  it('finds the headers it guards', () => {
    // A sweep that finds nothing passes for the wrong reason.
    expect(headerCount).toBeGreaterThan(150);
    expect(backButtons.has(PRIMITIVE)).toBe(true);
  });

  it('draws a back button only in ScreenHeader', () => {
    const strays = [...backButtons.entries()]
      .filter(([file]) => file !== PRIMITIVE && !(file in ALLOWED))
      .map(([file, lines]) => `${file}:${lines.join(',')} draws its own back arrow; use ScreenHeader`);
    expect(strays).toEqual([]);
  });

  it('keeps no stale allowance', () => {
    const stale = Object.keys(ALLOWED).filter((file) => !backButtons.has(file));
    expect(stale).toEqual([]);
  });

  it('lets the header pad the status bar, and nothing else above it', () => {
    expect(insets.map((s) => `${s.file}:${s.line} ${s.detail}`)).toEqual([]);
  });

  it('reads a SafeAreaView the way it is meant to', () => {
    const header = '<ScreenHeader title="Wallet" />';
    expect(insetViolations(`const A = () => <SafeAreaView>${header}</SafeAreaView>;`, 'a.tsx')).toHaveLength(1);
    expect(insetViolations(`const B = () => <SafeAreaView edges={['top']}>${header}</SafeAreaView>;`, 'b.tsx')).toHaveLength(1);
    expect(insetViolations(`const C = () => <SafeAreaView edges={EDGES}>${header}</SafeAreaView>;`, 'c.tsx')).toHaveLength(1);
    expect(insetViolations(`const D = () => <SafeAreaView edges={['left', 'right']}>${header}</SafeAreaView>;`, 'd.tsx')).toHaveLength(0);
    expect(insetViolations(`const E = () => <View>${header}</View>;`, 'e.tsx')).toHaveLength(0);
    expect(
      insetViolations(`const F = () => <SafeAreaView><View>{ready ? ${header} : null}</View></SafeAreaView>;`, 'f.tsx'),
    ).toHaveLength(1);
  });

  it('starts the safe-area provider with the window insets', () => {
    // Without them a screen's first frame has no top inset, then jumps (VI-062).
    const provider = fs.readFileSync(path.join(SRC, 'providers', 'app-provider.tsx'), 'utf8');
    expect(provider).toMatch(/<SafeAreaProvider\s+initialMetrics=\{initialWindowMetrics\}>/);
  });
});
