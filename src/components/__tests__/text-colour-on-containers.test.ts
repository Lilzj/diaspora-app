/**
 * A text colour on a View paints nothing (visual audit VI-077, 8 Dec 2026).
 *
 * React Native does not cascade text styles: a Text takes its colour from its
 * own style and never from the View around it. NativeWind turns
 * `text-success-default` on a View into a `color` the View ignores, so the
 * words inside fall back to the platform default, black. In light mode that
 * passes for a plain chip; in dark mode it is black on a near-black card. The
 * Trust & Safety Center's status chip and account-health row, the distance
 * badge, creator timeline badges and tutorial difficulty badges all shipped
 * like that, and nothing in tsc, the linter or the suite could see it.
 *
 * None of them wrote the class on the element. Each built it somewhere else —
 * a helper function, a lookup table, a field of a returned object, a
 * conditional tone — so this guard reads each container's `className` and
 * follows what it names within the same file, then fails on any text-colour
 * class it reaches. A field access is followed only into fields of that name,
 * so `tone.box` on the View and `tone.text` on the Text is the shape it
 * accepts. It does not follow imports: a class string from another module is
 * out of its sight.
 */

// Node's globals declared locally, as props-width-ceiling does: adding "node"
// to the tsconfig `types` field breaks `__DEV__` in other suites.
declare const __dirname: string;
declare const require: (id: string) => unknown;

const fs = require('fs') as {
  readdirSync: (p: string, options: { withFileTypes: true }) => { name: string; isDirectory: () => boolean }[];
  readFileSync: (p: string, enc: string) => string;
};
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};
const ts = require('typescript') as typeof import('typescript');
type Node = import('typescript').Node;
type SourceFile = import('typescript').SourceFile;

/** `src/`, from `src/components/__tests__`. */
const SOURCE_ROOT = path.join(__dirname, '..', '..');

/** Elements that never render text themselves. */
const CONTAINERS = new Set([
  'View', 'Animated.View', 'SafeAreaView', 'ScrollView', 'KeyboardAvoidingView', 'ImageBackground',
  'Pressable', 'TouchableOpacity', 'TouchableHighlight', 'TouchableWithoutFeedback', 'LinearGradient',
]);

/** `text-` values that are sizes, alignment or wrapping rather than colours. */
const NOT_COLOUR = /^(?:xs|sm|base|lg|[2-9]?xl|left|center|right|justify|start|end|ellipsis|clip|wrap|nowrap|balance|pretty)$/;
const TEXT_CLASS = /(?<![\w-])text-(\[[^\]]+\]|[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:\/\d+)?)/g;

function textColourClasses(value: string): string[] {
  const found: string[] = [];
  for (const match of value.matchAll(TEXT_CLASS)) {
    const v = match[1];
    if (v.startsWith('[')) {
      if (/^\[(?:#|rgb|hsl)/.test(v)) found.push(`text-${v}`);
      continue;
    }
    if (!NOT_COLOUR.test(v)) found.push(`text-${v}`);
  }
  return found;
}

/** Every declaration in the file by name: variables, functions. */
function declarations(sf: SourceFile): Map<string, Node[]> {
  const byName = new Map<string, Node[]>();
  const add = (name: string, node: Node) => byName.set(name, [...(byName.get(name) ?? []), node]);
  const visit = (node: Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) add(node.name.text, node.initializer);
    if (ts.isFunctionDeclaration(node) && node.name && node.body) add(node.name.text, node.body);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return byName;
}

/** The values assigned to fields called `name` anywhere under `root`. */
function fieldValues(root: Node, name: string): Node[] {
  const found: Node[] = [];
  const visit = (node: Node): void => {
    if (ts.isPropertyAssignment(node)) {
      const key = node.name;
      const keyText = ts.isIdentifier(key) || ts.isStringLiteral(key) ? key.text : null;
      if (keyText === name) found.push(node.initializer);
    }
    if (ts.isShorthandPropertyAssignment(node) && node.name.text === name) found.push(node.name);
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

/** Every string an expression can produce, as far as the same file says. */
function reachableStrings(expr: Node, decls: Map<string, Node[]>, seen = new Set<Node>()): string[] {
  if (seen.has(expr)) return [];
  seen.add(expr);
  const go = (n: Node) => reachableStrings(n, decls, seen);

  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return [expr.text];
  if (ts.isTemplateExpression(expr)) {
    return [expr.head.text, ...expr.templateSpans.flatMap((s) => [s.literal.text, ...go(s.expression)])];
  }
  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr)) return go(expr.expression);
  if (ts.isConditionalExpression(expr)) return [...go(expr.whenTrue), ...go(expr.whenFalse)];
  if (ts.isBinaryExpression(expr)) return [...go(expr.left), ...go(expr.right)];
  if (ts.isArrayLiteralExpression(expr)) return expr.elements.flatMap(go);
  if (ts.isIdentifier(expr)) return (decls.get(expr.text) ?? []).flatMap(go);
  if (ts.isElementAccessExpression(expr)) return go(expr.expression);
  if (ts.isPropertyAccessExpression(expr)) {
    // `tone.box`, `meta.badgeText`, `getTone(x).box`, `table[key].box`: follow only that field.
    const roots = resolveObject(expr.expression, decls);
    return roots.flatMap((root) => fieldValues(root, expr.name.text)).flatMap(go);
  }
  if (ts.isCallExpression(expr)) {
    const callee = expr.expression;
    if (ts.isIdentifier(callee) && decls.has(callee.text)) return go(callee);
    // `clsx(...)`, `cn(...)` and the like: whatever the arguments produce.
    return expr.arguments.flatMap(go);
  }
  if (ts.isBlock(expr) || ts.isArrowFunction(expr) || ts.isFunctionExpression(expr) || ts.isObjectLiteralExpression(expr)) {
    const found: string[] = [];
    const visit = (n: Node): void => {
      if (ts.isReturnStatement(n) && n.expression) found.push(...go(n.expression));
      else if (ts.isPropertyAssignment(n)) found.push(...go(n.initializer));
      else ts.forEachChild(n, visit);
    };
    if (ts.isArrowFunction(expr) && !ts.isBlock(expr.body)) return go(expr.body);
    visit(expr);
    return found;
  }
  return [];
}

/** The object-producing nodes an expression refers to, for following a field access. */
function resolveObject(expr: Node, decls: Map<string, Node[]>, depth = 0): Node[] {
  if (depth > 6) return [];
  const go = (n: Node) => resolveObject(n, decls, depth + 1);
  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr)) return go(expr.expression);
  // A declaration is followed too: `const meta = getEventMeta()` resolves through the call to the function.
  if (ts.isIdentifier(expr)) return (decls.get(expr.text) ?? []).flatMap(go);
  if (ts.isElementAccessExpression(expr)) return go(expr.expression);
  if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) return go(expr.expression);
  if (ts.isPropertyAccessExpression(expr)) return go(expr.expression);
  return [expr];
}

interface Violation {
  readonly where: string;
  readonly element: string;
  readonly classes: string[];
}

function violationsIn(fileName: string, source: string): Violation[] {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const decls = declarations(sf);
  const found: Violation[] = [];
  const visit = (node: Node): void => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(sf);
      if (CONTAINERS.has(tag)) {
        for (const attr of node.attributes.properties) {
          if (!ts.isJsxAttribute(attr) || attr.name.getText(sf) !== 'className' || !attr.initializer) continue;
          const init = attr.initializer;
          const strings = ts.isStringLiteral(init)
            ? [init.text]
            : ts.isJsxExpression(init) && init.expression
              ? reachableStrings(init.expression, decls)
              : [];
          const classes = [...new Set(strings.flatMap(textColourClasses))];
          if (classes.length > 0) {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
            found.push({ where: `${fileName}:${line + 1}`, element: tag, classes });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

function* sourceFiles(directory: string): Generator<string> {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__' && entry.name !== 'mocks') yield* sourceFiles(full);
    } else if (/\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)) {
      yield full;
    }
  }
}

describe('the guard sees each shape that shipped', () => {
  const flagged = (source: string) => violationsIn('fixture.tsx', source).flatMap((v) => v.classes);

  it('a class written on the element', () => {
    expect(flagged(`const A = () => <View className="px-2 text-success-default"><Text>x</Text></View>;`))
      .toEqual(['text-success-default']);
  });

  it('a helper function returning the classes (Trust Center)', () => {
    expect(flagged(`
      const getHealthColor = (h: string) => { switch (h) { case 'Good': return 'text-success-default bg-surface-muted'; default: return 'bg-surface-muted'; } };
      const A = () => <View className={\`border \${getHealthColor(h)}\`}><Text>x</Text></View>;`))
      .toEqual(['text-success-default']);
  });

  it('a variable holding a helper result (distance badge)', () => {
    expect(flagged(`
      const A = () => { const getBadgeColor = () => 'bg-surface-muted text-primary-600'; const badgeStyles = getBadgeColor();
        return <View className={\`rounded \${badgeStyles}\`}><Text>x</Text></View>; };`))
      .toEqual(['text-primary-600']);
  });

  it('a field of an object a function returns (creator timeline)', () => {
    expect(flagged(`
      const A = () => { const getEventMeta = () => ({ dotColor: 'bg-emerald-500', badgeColor: 'bg-surface-muted text-info-default' });
        const meta = getEventMeta(); return <View className={\`px-2 \${meta.badgeColor}\`}><Text>x</Text></View>; };`))
      .toEqual(['text-info-default']);
  });

  it('a lookup table (tutorial difficulty, donation urgency)', () => {
    expect(flagged(`
      const difficultyColors = { Beginner: 'text-success-default bg-surface-muted', Advanced: 'text-info-default bg-surface-muted' };
      const A = () => <View className={\`rounded \${difficultyColors[t.difficulty]}\`}><Text>x</Text></View>;`))
      .toEqual(['text-success-default', 'text-info-default']);
  });

  it('accepts the fixed shape: the box on the View, the words on the Text', () => {
    expect(flagged(`
      const tone = ok ? { box: 'bg-surface-muted border-subtle', text: 'text-success-default' } : { box: 'bg-surface-background', text: 'text-content-muted' };
      const A = () => <View className={\`rounded \${tone.box}\`}><Text className={tone.text}>x</Text></View>;`))
      .toEqual([]);
  });

  it('does not take sizes or alignment for colours', () => {
    expect(flagged(`const A = () => <View className="text-xs text-center text-[10px] text-2xl"><Text>x</Text></View>;`)).toEqual([]);
  });
});

describe('text colour on containers', () => {
  const violations: Violation[] = [];
  let scanned = 0;

  beforeAll(() => {
    for (const file of sourceFiles(SOURCE_ROOT)) {
      scanned += 1;
      const rel = path.relative(SOURCE_ROOT, file).replace(/\\/g, '/');
      violations.push(...violationsIn(rel, fs.readFileSync(file, 'utf8')));
    }
  });

  it('read the screens and components it guards', () => {
    // A sweep that finds nothing because it read nothing would pass.
    expect(scanned).toBeGreaterThan(300);
  });

  it('puts no text colour on a View, Pressable or other container', () => {
    expect(violations.map((v) => `${v.where} <${v.element}> ${v.classes.join(' ')}`)).toEqual([]);
  });
});
