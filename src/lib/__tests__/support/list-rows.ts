/**
 * What a list draws once per row, read with the TypeScript parser (OD-2,
 * VI-060; 14 Dec 2026).
 *
 * A row is what a `.map(…)` or `.flatMap(…)` callback draws, what a list's
 * `renderItem` draws (written inline, or a function it names), and everything
 * inside a component or `render…` function a row draws, followed into the file
 * that declares it, through any `index.ts` that re-exports it. A list is handed
 * its `renderItem` as an attribute, or inside an object a screen shell spreads
 * onto its list (`list={{ renderItem: renderMember }}`, `{ renderItem }`); the
 * second was unread at first, and 20 lists with it. A `Modal`,
 * `Sheet`, `Dialog`, `Overlay`, `Popover` or `Drawer` a row holds is a screen of
 * its own, so what it holds is not in the row.
 *
 * `readPrimaries` returns the primary actions it finds: a `Button` with no
 * `variant` or "primary", an `IconButton` with "primary", a `PrimaryButton` (the
 * community and map wrappers) unless its `tone` says otherwise, and any of them
 * whose variant a condition chooses and can choose "primary". Each comes with
 * the chain that put it in a row, if one did, and the conditions it is drawn
 * under inside that row, so a guard can allow one by what keeps it to one row
 * at a time, and fail when that goes.
 */
import { filesUnder } from './screen-files';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const ts = require('typescript') as typeof import('typescript');
const fs = require('fs') as {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: string): string;
};
const path = require('path') as {
  join(...parts: string[]): string;
  relative(from: string, to: string): string;
  posix: { join(...parts: string[]): string; dirname(path: string): string };
};

type Node = import('typescript').Node;
type SourceFile = import('typescript').SourceFile;
type Expression = import('typescript').Expression;
type JsxAttribute = import('typescript').JsxAttribute;

/** Where the reader gets its files: paths under `src`, written 'app/map/alerts.tsx'. */
export interface SourceHost {
  /** The files to read from the top. */
  files: string[];
  /** A file's text, or null when there is no such file. */
  read(file: string): string | null;
}

export interface Primary {
  file: string;
  line: number;
  tag: string;
  /** The `label` attribute as written: '"Read"', '{submitLabel}'. */
  label: string;
  /** How a row reached it ('app/map/alerts.tsx:339 .map > …'), or null when no row does. */
  row: string | null;
  /** Each condition it is drawn under inside its row, then a variant a condition chooses. */
  when: string[];
}

/** An element a row draws, and the names of the attributes it is given. */
export interface RowElement {
  file: string;
  line: number;
  tag: string;
  attributes: string[];
}

export interface RowReading {
  /** Every primary action, one per place, in a row when any row reaches it. */
  primaries: Primary[];
  /** The components and functions a row reached, written 'components/HousingCard.tsx#HousingCard'. */
  reached: string[];
  /** Every element a row draws. */
  elements: RowElement[];
  /** Every `renderItem` or `renderRow` handed to a list, written 'app/community-life/attendees.tsx:227 renderItem'. */
  renderers: string[];
}

interface Declaration {
  file: string;
  name: string;
  node: Node;
}

const OWN_SCREEN = /(Modal|Sheet|Dialog|Overlay|Popover|Drawer)$/;
const PRIMARY_TAGS = new Set(['Button', 'IconButton', 'PrimaryButton']);
const ROW_RENDERERS = /^render(Item|Row)$/;

/**
 * The function a list draws its rows with, if `node` hands one over: an
 * attribute (`renderItem={…}`), or a property of an object (`renderItem: f`,
 * `{ renderItem }`, `renderItem() {…}`). `drawn` is what to read as the row,
 * `named` the function it names.
 */
function rowFunction(sf: SourceFile, node: Node): { name: string; drawn?: Node; named?: string } | null {
  if (ts.isJsxAttribute(node)) {
    const name = node.name.getText(sf);
    const drawn = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
    if (!ROW_RENDERERS.test(name) || !drawn) return null;
    return { name, drawn, named: ts.isIdentifier(drawn) ? drawn.text : undefined };
  }
  if (!node.parent || !ts.isObjectLiteralExpression(node.parent)) return null;
  if (ts.isShorthandPropertyAssignment(node)) {
    return ROW_RENDERERS.test(node.name.text) ? { name: node.name.text, named: node.name.text } : null;
  }
  if (!(ts.isPropertyAssignment(node) || ts.isMethodDeclaration(node))) return null;
  if (!(ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) || !ROW_RENDERERS.test(node.name.text)) return null;
  if (ts.isMethodDeclaration(node)) return { name: node.name.text, drawn: node.body };
  return { name: node.name.text, drawn: node.initializer, named: ts.isIdentifier(node.initializer) ? node.initializer.text : undefined };
}

export function readPrimaries(host: SourceHost): RowReading {
  const parsed = new Map<string, SourceFile | null>();
  const parse = (file: string): SourceFile | null => {
    if (!parsed.has(file)) {
      const text = host.read(file);
      const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      parsed.set(file, text === null ? null : ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind));
    }
    return parsed.get(file) ?? null;
  };

  const resolveModule = (from: string, specifier: string): string | null => {
    let base: string;
    if (specifier.startsWith('@/')) base = specifier.slice(2);
    else if (specifier.startsWith('.')) base = path.posix.join(path.posix.dirname(from), specifier);
    else return null;
    return [`${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`].find((file) => parse(file) !== null) ?? null;
  };

  // A component is a function: declared, or an arrow or function expression,
  // bare or inside memo, forwardRef, useCallback or useMemo.
  const unwrap = (sf: SourceFile, expression: Expression | undefined): Node | null => {
    if (!expression) return null;
    if (ts.isArrowFunction(expression) || ts.isFunctionExpression(expression)) return expression;
    if (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression)) return unwrap(sf, expression.expression);
    if (ts.isCallExpression(expression) && /(^|\.)(memo|forwardRef|useCallback|useMemo)$/.test(expression.expression.getText(sf))) {
      return unwrap(sf, expression.arguments[0]);
    }
    return null;
  };

  const declaration = (file: string, wanted: string, seen = new Set<string>()): Declaration | null => {
    const sf = parse(file);
    if (!sf || seen.has(`${file}#${wanted}`)) return null;
    seen.add(`${file}#${wanted}`);
    for (const statement of sf.statements) {
      if (ts.isFunctionDeclaration(statement) && statement.body) {
        const isDefault = statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword) ?? false;
        if (statement.name?.text === wanted || (wanted === 'default' && isDefault)) {
          return { file, name: statement.name?.text ?? 'default', node: statement };
        }
      }
      if (ts.isVariableStatement(statement)) {
        for (const variable of statement.declarationList.declarations) {
          if (!ts.isIdentifier(variable.name) || variable.name.text !== wanted) continue;
          const fn = unwrap(sf, variable.initializer);
          if (fn) return { file, name: wanted, node: fn };
        }
      }
      if (wanted === 'default' && ts.isExportAssignment(statement)) {
        if (ts.isIdentifier(statement.expression)) return declaration(file, statement.expression.text, seen);
        const fn = unwrap(sf, statement.expression);
        if (fn) return { file, name: 'default', node: fn };
      }
      if (ts.isExportDeclaration(statement)) {
        const target =
          statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
            ? resolveModule(file, statement.moduleSpecifier.text)
            : null;
        if (statement.exportClause && ts.isNamedExports(statement.exportClause)) {
          const element = statement.exportClause.elements.find((candidate) => candidate.name.text === wanted);
          if (!element) continue;
          const original = (element.propertyName ?? element.name).text;
          if (target) return declaration(target, original, seen);
          if (!statement.moduleSpecifier && original !== wanted) return declaration(file, original, seen);
        } else if (!statement.exportClause && target) {
          const found = declaration(target, wanted, seen);
          if (found) return found;
        }
      }
    }
    return null;
  };

  /** What a name used in `file` refers to: an import followed to its declaration, or the file's own. */
  const resolveName = (file: string, name: string): Declaration | null => {
    const sf = parse(file);
    if (!sf) return null;
    for (const statement of sf.statements) {
      if (!ts.isImportDeclaration(statement) || !statement.importClause || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      const clause = statement.importClause;
      let wanted: string | null = null;
      if (clause.name?.text === name) wanted = 'default';
      else if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        const element = clause.namedBindings.elements.find((candidate) => candidate.name.text === name);
        if (element) wanted = (element.propertyName ?? element.name).text;
      }
      if (wanted) {
        const target = resolveModule(file, statement.moduleSpecifier.text);
        return target ? declaration(target, wanted) : null;
      }
    }
    return declaration(file, name);
  };

  /**
   * A function `name` declared in a block around `at`, nearest first: the
   * `renderItem` a component makes with useCallback, a `renderRow` beside it.
   */
  const local = (file: string, sf: SourceFile, at: Node, name: string): Declaration | null => {
    for (let scope: Node | undefined = at.parent; scope; scope = scope.parent) {
      if (!ts.isBlock(scope)) continue;
      for (const statement of scope.statements) {
        if (ts.isFunctionDeclaration(statement) && statement.body && statement.name?.text === name) {
          return { file, name, node: statement };
        }
        if (!ts.isVariableStatement(statement)) continue;
        for (const variable of statement.declarationList.declarations) {
          if (!ts.isIdentifier(variable.name) || variable.name.text !== name) continue;
          const fn = unwrap(sf, variable.initializer);
          if (fn) return { file, name, node: fn };
        }
      }
    }
    return null;
  };

  const primaries = new Map<string, Primary>();
  const elements: RowElement[] = [];
  const renderers = new Set<string>();
  const reached = new Map<string, string>();
  const queue: { found: Declaration; row: string; when: string[] }[] = [];

  const enqueue = (found: Declaration | null, row: string, when: string[]) => {
    if (!found) return;
    const key = `${found.file}#${found.node.pos}`;
    if (reached.has(key)) return;
    reached.set(key, `${found.file}#${found.name}`);
    queue.push({ found, row, when });
  };

  const record = (primary: Primary) => {
    const key = `${primary.file}:${primary.line}`;
    const before = primaries.get(key);
    if (!before || (!before.row && primary.row)) primaries.set(key, primary);
  };

  const scan = (file: string, root: Node, startRow: string | null, startWhen: string[]) => {
    const sf = parse(file);
    if (!sf) return;
    const lineOf = (node: Node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    const text = (node: Node) => node.getText(sf).replace(/\s+/g, ' ');
    /** What a name used at `at` refers to: a function in a block around it, an import, or the file's own. */
    const refer = (at: Node, name: string) => local(file, sf, at, name) ?? resolveName(file, name);

    const visit = (node: Node, row: string | null, when: string[]): void => {
      // What `.map` and `.flatMap` draw, they draw once per row.
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        /^(map|flatMap)$/.test(node.expression.name.text)
      ) {
        visit(node.expression, row, when);
        const inner = row ?? `${file}:${lineOf(node)} .${node.expression.name.text}`;
        const innerWhen = row ? when : [];
        for (const argument of node.arguments) {
          if (ts.isIdentifier(argument)) enqueue(refer(argument, argument.text), inner, innerWhen);
          visit(argument, inner, innerWhen);
        }
        return;
      }

      // And so does what a list's `renderItem` draws, however it is handed over.
      const handed = rowFunction(sf, node);
      if (handed) {
        const site = `${file}:${lineOf(node)} ${handed.name}`;
        renderers.add(site);
        const inner = row ?? site;
        const innerWhen = row ? when : [];
        if (handed.named) enqueue(refer(node, handed.named), inner, innerWhen);
        if (handed.drawn) visit(handed.drawn, inner, innerWhen);
        return;
      }

      // A row that calls a function to draw part of itself: renderRow(item), Row(props).
      if (row && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^(render[A-Z]|[A-Z])/.test(node.expression.text)) {
        enqueue(refer(node, node.expression.text), `${row} > ${file}:${lineOf(node)} ${node.expression.text}()`, when);
      }

      // The conditions a row draws something under.
      if (ts.isConditionalExpression(node)) {
        visit(node.condition, row, when);
        visit(node.whenTrue, row, [...when, text(node.condition)]);
        visit(node.whenFalse, row, [...when, `!(${text(node.condition)})`]);
        return;
      }
      if (
        ts.isBinaryExpression(node) &&
        (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
          node.operatorToken.kind === ts.SyntaxKind.BarBarToken)
      ) {
        visit(node.left, row, when);
        const both = node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken;
        visit(node.right, row, [...when, both ? text(node.left) : `!(${text(node.left)})`]);
        return;
      }
      if (ts.isIfStatement(node)) {
        visit(node.expression, row, when);
        visit(node.thenStatement, row, [...when, text(node.expression)]);
        if (node.elseStatement) visit(node.elseStatement, row, [...when, `!(${text(node.expression)})`]);
        return;
      }

      // A modal or sheet a row holds is a screen of its own.
      if (ts.isJsxElement(node) && OWN_SCREEN.test(node.openingElement.tagName.getText(sf))) {
        visit(node.openingElement, row, when);
        node.children.forEach((child) => visit(child, null, []));
        return;
      }

      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const tag = node.tagName.getText(sf);
        const attributes = node.attributes.properties.filter((property): property is JsxAttribute => ts.isJsxAttribute(property));
        const attribute = (wanted: string) => attributes.find((property) => property.name.getText(sf) === wanted);
        if (row) elements.push({ file, line: lineOf(node), tag, attributes: attributes.map((property) => property.name.getText(sf)) });

        if (PRIMARY_TAGS.has(tag)) {
          const variant = attribute('variant') ?? (tag === 'PrimaryButton' ? attribute('tone') : undefined);
          const initializer = variant?.initializer;
          const value = initializer && ts.isJsxExpression(initializer) ? initializer.expression : initializer;
          const literal = value && ts.isStringLiteral(value) ? value.text : null;
          const chosen = value && literal === null && /['"]primary['"]/.test(text(value)) ? text(value) : null;
          const primary = tag === 'IconButton' ? literal === 'primary' : !variant || literal === 'primary';
          if (primary || chosen) {
            const named = attribute('label') ?? attribute('accessibilityLabel');
            record({
              file,
              line: lineOf(node),
              tag,
              label: named?.initializer ? text(named.initializer) : '',
              row,
              when: chosen ? [...when, chosen] : when,
            });
          }
        } else if (row && !OWN_SCREEN.test(tag) && /^[A-Z]/.test(tag) && !tag.includes('.')) {
          enqueue(refer(node, tag), `${row} > ${file}:${lineOf(node)} <${tag}>`, when);
        }
      }

      ts.forEachChild(node, (child) => visit(child, row, when));
    };

    visit(root, startRow, startWhen);
  };

  // Every file from the top, outside any row; then each declaration a row
  // reached, inside it, until no row reaches anything new.
  for (const file of host.files) {
    const sf = parse(file);
    if (sf) scan(file, sf, null, []);
  }
  for (let next = queue.shift(); next; next = queue.shift()) {
    scan(next.found.file, next.found.node, next.row, next.when);
  }

  const order = (a: { file: string; line: number }, b: { file: string; line: number }) =>
    a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file);
  return {
    primaries: [...primaries.values()].sort(order),
    reached: [...new Set(reached.values())].sort(),
    elements: elements.sort(order),
    renderers: [...renderers].sort(),
  };
}

/** The app's own files: every production `.tsx` under `src`, read from disk. */
export function srcHost(): SourceHost {
  const root = path.join(process.cwd(), 'src');
  return {
    files: filesUnder(root)
      .filter((file) => file.endsWith('.tsx'))
      .map((file) => path.relative(root, file).replace(/\\/g, '/')),
    read: (file) => {
      if (file.startsWith('..')) return null;
      const full = path.join(root, file);
      return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
    },
  };
}
