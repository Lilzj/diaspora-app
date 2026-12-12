/**
 * Every screen's content sits on one gutter — visual audit, Wave 2l (OD-8, VI-087).
 *
 * The audit measured three gutters, 16, 20 and 24 dp, and the owner chose 20.
 * `Gutter` and `useScreenGutter()` (`components/layout/gutter.tsx`) apply it, and
 * on a wide window they keep content to 640 dp, centred.
 *
 * This guard reads each screen the way it renders. It starts at the screen's
 * default export and follows every component it draws, imported or its own,
 * through barrels and render functions, to where it is drawn. A component's
 * `children` are read where it draws them. It stops only at the design-system
 * parts that keep their own insets (`OPAQUE`), and reports a finding in the file
 * where the padding is written. It holds four things:
 *
 * 1. Nothing pads itself from the screen's edge. The outermost horizontal
 *    padding on every branch comes from `Gutter` or `useScreenGutter()`: not a
 *    `px-4`, a `p-6` or a `paddingHorizontal: 16`, and not a scroll container's
 *    `contentContainerStyle={{ padding: 24 }}`.
 * 2. A `Gutter` is the gutter: it never pads itself, and it is never inside
 *    padding, where it would double the edge (and, on a tablet, pad a column).
 * 3. Content is on the gutter. A `Card`, `ListGroup`, `Notice`, `Input` or
 *    `Button` with nothing padding it runs edge to edge, as Settings' groups did.
 * 4. Overlays keep their own insets. What a `Sheet`, `Dialog`, `ModalScreen` or
 *    `Modal` holds, and anything placed `absolute`, is not a screen's content.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { withoutComments } from '@/lib/__tests__/support/source-text';

const SRC = path.resolve(__dirname, '../..');
const PRIMITIVE = 'components/layout/gutter.tsx';

/** Sites that keep their own edge, counted per file. Lower or delete an entry as they go. */
const ALLOWED: Record<string, { sites: number; why: string }> = {};

const SCROLLERS = new Set([
  'ScrollView',
  'KeyboardAwareScrollView',
  'ScreenScrollView',
  'ScrollEndScrollView',
  'ScrollEndFlashList',
  'ScrollEndFlatList',
  'FlashList',
  'FlatList',
  'SectionList',
  'Animated.ScrollView',
  'Animated.FlatList',
]);
const OVERLAYS = new Set(['Sheet', 'Dialog', 'ModalScreen', 'Modal']);
const CONTENT = new Set(['Card', 'ListGroup', 'Notice', 'Input', 'Button']);
/** Design-system parts that keep their own insets: judged where they are used, never read inside. */
const OPAQUE = new Set([
  ...SCROLLERS,
  ...OVERLAYS,
  ...CONTENT,
  'Gutter',
  'BleedScrollView',
  'ScreenHeader',
  'EmptyState',
  'ListState',
  'ListEmpty',
  'ListError',
  'ListLoading',
  'ListRow',
  'Icon',
  'IconButton',
  'Chip',
  'StatusPill',
  'Avatar',
  'Skeleton',
  'Toggle',
  'ChoiceCard',
  'SearchableSelect',
  'FocusedStatusBar',
]);
const PADDING_CLASS = /^(?:px|p|pl|pr|ps|pe)-([0-9.]+|\[[^\]]+\])$/;

/** A side-padding class other than `px-0`/`p-0`. */
function isPaddingClass(word: string): boolean {
  const match = PADDING_CLASS.exec(word);
  return Boolean(match && match[1] !== '0');
}
const PADDING_KEY = /^padding(Horizontal|Left|Right|Start|End)?$/;

type Padding = 'none' | 'gutter' | 'own';
type Fn = ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration;
type Load = (file: string) => string | undefined;

interface Finding {
  line: number;
  rule:
    | 'own edge'
    | 'gutter pads itself'
    | 'gutter inside padding'
    | 'content edge to edge'
    | 'scroller stops at the gutter'
    | 'bleed off the gutter';
  what: string;
  /** For a finding inside a shared component: the screens' call sites that draw it so. */
  via?: string[];
}

interface Module {
  file: string;
  source: ts.SourceFile;
  sheet: Map<string, ts.ObjectLiteralExpression>;
  named: Map<string, ts.Node[]>;
  imports: Map<string, { spec: string; name: string }>;
}

/** A prop as the use site wrote it, read where the component draws it. */
interface PropValue {
  module: Module;
  /** Undefined when written with no value, which is `true`. */
  node: ts.Expression | undefined;
  context: Context;
  used: boolean;
}

interface Props {
  /** The component's own names for its props: `{ footer: bar }` maps bar to footer. */
  locals: Map<string, string>;
  /** A whole `props` parameter, read as `props.footer`. */
  whole?: string;
  /** Defaults written in the parameter, such as `compact = false`. */
  defaults: Map<string, ts.Expression>;
  values: Map<string, PropValue>;
  /** A spread at the use site: any prop may be set. */
  open: boolean;
}

interface Context {
  padded: boolean;
  /**
   * The nearest padding is the page's gutter: a Gutter, or a container padded by
   * it, with no card or padded element since. A horizontal scroller here stops at
   * the gutter instead of running to the window's edges.
   */
  onGutter?: boolean;
  /**
   * Inside an overlay, or something absolutely placed, which keeps its own insets.
   * Only a bleeding row is checked there: it cancels a gutter whatever the overlay pads.
   */
  overlay?: boolean;
  reading: string[];
  slot?: { module: Module; nodes: readonly ts.Node[]; context: Context };
  props?: Props;
  /** Where the reading left the screen's own file: `app/x.tsx:12`. */
  origin?: string;
}

// ── Reading JSX ──────────────────────────────────────────────────────────────

/** Every string a className expression can produce: "a b", `a ${x}`, cn('a', on && 'b'). */
function strings(node: ts.Node | undefined, acc: string[] = []): string[] {
  if (!node) return acc;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) acc.push(node.text);
  else if (ts.isTemplateExpression(node)) {
    acc.push(node.head.text);
    node.templateSpans.forEach((span) => {
      strings(span.expression, acc);
      acc.push(span.literal.text);
    });
  } else node.forEachChild((child) => void strings(child, acc));
  return acc;
}

function attribute(element: ts.JsxOpeningLikeElement, name: string): ts.Expression | undefined {
  const found = element.attributes.properties.find(
    (property): property is ts.JsxAttribute => ts.isJsxAttribute(property) && property.name.getText() === name
  );
  if (!found?.initializer) return undefined;
  if (ts.isJsxExpression(found.initializer)) return found.initializer.expression;
  return found.initializer;
}

function classes(element: ts.JsxOpeningLikeElement, name = 'className'): string[] {
  return strings(attribute(element, name)).join(' ').split(/\s+/).filter(Boolean);
}

function mentionsGutter(node: ts.Node): boolean {
  if (ts.isIdentifier(node) && /gutter/i.test(node.text)) return true;
  return node.forEachChild(mentionsGutter) === true;
}

type Evaluate = (condition: ts.Expression) => boolean | undefined;

/** The horizontal padding a style expression sets: from the gutter, of its own, or none. */
function stylePadding(
  expression: ts.Expression | undefined,
  sheet: Map<string, ts.ObjectLiteralExpression>,
  evaluate: Evaluate = () => undefined
): Padding {
  let found: Padding = 'none';
  const objects: ts.ObjectLiteralExpression[] = [];
  const collect = (node: ts.Node) => {
    if (ts.isObjectLiteralExpression(node)) objects.push(node);
    else if (ts.isPropertyAccessExpression(node) && sheet.has(node.getText())) objects.push(sheet.get(node.getText())!);
    else node.forEachChild(collect);
  };
  if (expression) collect(expression);
  for (const object of objects) {
    for (const property of object.properties) {
      if (!ts.isPropertyAssignment(property)) continue;
      if (!PADDING_KEY.test(property.name.getText().replace(/['"]/g, ''))) continue;
      let value = property.initializer;
      // `spansScreen ? gutter : 20`, settled where this use settles it.
      while (ts.isConditionalExpression(value)) {
        const known = evaluate(value.condition);
        if (known === undefined) break;
        value = known ? value.whenTrue : value.whenFalse;
      }
      if (ts.isNumericLiteral(value) && Number(value.text) === 0) continue;
      found = mentionsGutter(value) ? (found === 'own' ? 'own' : 'gutter') : 'own';
    }
  }
  return found;
}

function classPadding(words: string[]): Padding {
  return words.some((word) => isPaddingClass(word)) ? 'own' : 'none';
}

function merge(...paddings: Padding[]): Padding {
  if (paddings.includes('own')) return 'own';
  return paddings.includes('gutter') ? 'gutter' : 'none';
}

/** `horizontal`, or `horizontal={…}` with anything but `false`. */
function isHorizontal(element: ts.JsxOpeningLikeElement): boolean {
  return element.attributes.properties.some(
    (property) =>
      ts.isJsxAttribute(property) &&
      property.name.getText() === 'horizontal' &&
      !(
        property.initializer &&
        ts.isJsxExpression(property.initializer) &&
        property.initializer.expression?.kind === ts.SyntaxKind.FalseKeyword
      )
  );
}

function containsJsx(node: ts.Node): boolean {
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) return true;
  return node.forEachChild(containsJsx) === true;
}

/** useCallback(fn), useMemo(() => jsx), memo(fn), forwardRef(fn), `on ? <A /> : null`: what a declaration draws. */
function unwrap(node: ts.Expression): ts.Node | undefined {
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return node;
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) return node;
  if (ts.isConditionalExpression(node) && (containsJsx(node.whenTrue) || containsJsx(node.whenFalse))) return node;
  if (
    ts.isBinaryExpression(node) &&
    [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind) &&
    containsJsx(node.right)
  ) {
    return node;
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return unwrap(node.expression);
  if (ts.isCallExpression(node) && node.arguments[0]) return unwrap(node.arguments[0]);
  return undefined;
}

function bodyOf(node: ts.Node): ts.Node {
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node)) {
    return node.body ?? node;
  }
  return node;
}

/** A function a file names, read where it is used rather than where it is written. */
function isDeclaredFunction(node: ts.Node): boolean {
  if (ts.isFunctionDeclaration(node)) return true;
  if (!(ts.isArrowFunction(node) || ts.isFunctionExpression(node))) return false;
  let parent = node.parent;
  while (parent && (ts.isParenthesizedExpression(parent) || ts.isCallExpression(parent) || ts.isAsExpression(parent))) {
    // Passed to useCallback or memo, it is the declaration; passed to .map(), it is drawn in place.
    if (ts.isCallExpression(parent) && !/^(React\.)?(useCallback|useMemo|memo|forwardRef)$/.test(parent.expression.getText())) {
      return false;
    }
    parent = parent.parent;
  }
  return Boolean(parent && ts.isVariableDeclaration(parent));
}

function isFunctionLike(node: ts.Node): boolean {
  return ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node);
}

/** How a component names its props: a destructured first parameter, or a whole `props`. */
function bindingsOf(node: ts.Node): Pick<Props, 'locals' | 'whole' | 'defaults'> {
  const locals = new Map<string, string>();
  const defaults = new Map<string, ts.Expression>();
  const parameter = isFunctionLike(node) ? (node as Fn).parameters[0] : undefined;
  if (parameter && ts.isObjectBindingPattern(parameter.name)) {
    for (const element of parameter.name.elements) {
      if (!ts.isIdentifier(element.name)) continue;
      const prop = element.propertyName ? element.propertyName.getText() : element.name.text;
      locals.set(element.name.text, prop);
      if (element.initializer) defaults.set(prop, element.initializer);
    }
  }
  const whole = parameter && ts.isIdentifier(parameter.name) ? parameter.name.text : undefined;
  return { locals, whole, defaults };
}

/** Whether an expression is drawn where it stands: a JSX child, a returned value, a value handed on. */
function isRenderPosition(node: ts.Node): boolean {
  let current = node;
  let parent = node.parent;
  while (parent) {
    if (ts.isParenthesizedExpression(parent) || ts.isAsExpression(parent) || ts.isNonNullExpression(parent)) {
      current = parent;
      parent = parent.parent;
      continue;
    }
    if (ts.isConditionalExpression(parent)) {
      if (parent.condition === current) return false;
      current = parent;
      parent = parent.parent;
      continue;
    }
    if (ts.isBinaryExpression(parent)) {
      const operator = parent.operatorToken.kind;
      if (operator === ts.SyntaxKind.AmpersandAmpersandToken && parent.right === current) {
        current = parent;
        parent = parent.parent;
        continue;
      }
      if (operator === ts.SyntaxKind.BarBarToken || operator === ts.SyntaxKind.QuestionQuestionToken) {
        current = parent;
        parent = parent.parent;
        continue;
      }
      return false;
    }
    return (
      ts.isJsxExpression(parent) ||
      ts.isReturnStatement(parent) ||
      (ts.isArrowFunction(parent) && parent.body === current) ||
      (ts.isPropertyAssignment(parent) && parent.initializer === current) ||
      ts.isShorthandPropertyAssignment(parent) ||
      ts.isArrayLiteralExpression(parent) ||
      (ts.isCallExpression(parent) && parent.arguments.includes(current as ts.Expression))
    );
  }
  return false;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === kind);
}

function parse(file: string, code: string): Module {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const sheet = new Map<string, ts.ObjectLiteralExpression>();
  const named = new Map<string, ts.Node[]>();
  const imports = new Map<string, { spec: string; name: string }>();
  const add = (name: string, node: ts.Node) => named.set(name, [...(named.get(name) ?? []), node]);
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name) add(node.name.text, node);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const init = node.initializer;
      if (
        ts.isCallExpression(init) &&
        init.expression.getText() === 'StyleSheet.create' &&
        init.arguments[0] &&
        ts.isObjectLiteralExpression(init.arguments[0])
      ) {
        for (const property of init.arguments[0].properties) {
          if (ts.isPropertyAssignment(property) && ts.isObjectLiteralExpression(property.initializer)) {
            sheet.set(`${node.name.text}.${property.name.getText()}`, property.initializer);
          }
        }
      }
      const target = unwrap(init);
      if (target) add(node.name.text, target);
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text;
      const clause = node.importClause;
      if (clause?.name) imports.set(clause.name.text, { spec, name: 'default' });
      if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const element of clause.namedBindings.elements) {
          imports.set(element.name.text, { spec, name: (element.propertyName ?? element.name).text });
        }
      }
    }
    node.forEachChild(visit);
  };
  visit(source);
  return { file, source, sheet, named, imports };
}

// ── The reader ───────────────────────────────────────────────────────────────

class Reader {
  readonly findings = new Map<string, Finding[]>();
  private readonly modules = new Map<string, Module | null>();
  private readonly seen = new Set<string>();
  private readonly done = new Set<string>();

  constructor(private readonly load: Load) {}

  get loaded(): string[] {
    return [...this.modules.entries()].filter(([, module]) => module).map(([file]) => file);
  }

  module(file: string): Module | null {
    if (!this.modules.has(file)) {
      const code = this.load(file);
      this.modules.set(file, code === undefined ? null : parse(file, code));
    }
    return this.modules.get(file)!;
  }

  /** `@/x` and `./x` to a file in `src`, as Metro finds it. Packages are not followed. */
  resolve(from: Module, spec: string): string | undefined {
    let base: string;
    if (spec.startsWith('@/')) base = spec.slice(2);
    else if (spec.startsWith('.')) base = path.posix.normalize(path.posix.join(path.posix.dirname(from.file), spec));
    else return undefined;
    return [base, `${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`].find(
      (file) => /\.tsx?$/.test(file) && this.module(file) !== null
    );
  }

  /** What a file exports under `name`, through `export { a as b } from` and `export * from`. */
  exported(file: string, name: string, depth = 0): { module: Module; node: ts.Node } | undefined {
    const module = depth < 8 ? this.module(file) : null;
    if (!module) return undefined;
    for (const statement of module.source.statements) {
      const isExported = hasModifier(statement, ts.SyntaxKind.ExportKeyword);
      if (name === 'default') {
        if (ts.isFunctionDeclaration(statement) && isExported && hasModifier(statement, ts.SyntaxKind.DefaultKeyword)) {
          return { module, node: statement };
        }
        if (ts.isExportAssignment(statement) && ts.isIdentifier(statement.expression)) {
          const node = module.named.get(statement.expression.text)?.[0];
          if (node) return { module, node };
        }
        continue;
      }
      if (ts.isFunctionDeclaration(statement) && isExported && statement.name?.text === name) return { module, node: statement };
      if (ts.isVariableStatement(statement) && isExported) {
        for (const declaration of statement.declarationList.declarations) {
          if (ts.isIdentifier(declaration.name) && declaration.name.text === name && declaration.initializer) {
            const node = unwrap(declaration.initializer);
            if (node) return { module, node };
          }
        }
      }
      if (ts.isExportDeclaration(statement)) {
        const spec = statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : undefined;
        const clause = statement.exportClause;
        if (clause && ts.isNamedExports(clause)) {
          for (const element of clause.elements) {
            if (element.name.text !== name) continue;
            const original = (element.propertyName ?? element.name).text;
            if (spec) {
              const target = this.resolve(module, spec);
              return target ? this.exported(target, original, depth + 1) : undefined;
            }
            const local = module.named.get(original)?.[0];
            if (local) return { module, node: local };
            const imported = module.imports.get(original);
            const target = imported && this.resolve(module, imported.spec);
            return target ? this.exported(target, imported.name, depth + 1) : undefined;
          }
        } else if (!clause && spec) {
          const target = this.resolve(module, spec);
          const found = target && this.exported(target, name, depth + 1);
          if (found) return found;
        }
      }
    }
    return undefined;
  }

  /** The component a tag draws, if it is one to read inside: this file's own, or one imported from `src`. */
  component(module: Module, tag: string): { module: Module; node: ts.Node } | undefined {
    if (OPAQUE.has(tag) || !/^[A-Z]/.test(tag) || tag.includes('.')) return undefined;
    const local = module.named.get(tag)?.[0];
    if (local) return { module, node: local };
    const imported = module.imports.get(tag);
    const file = imported && this.resolve(module, imported.spec);
    return file ? this.exported(file, imported.name) : undefined;
  }

  report(module: Module, node: ts.Node, rule: Finding['rule'], what: string, context?: Context) {
    if (context?.overlay && rule !== 'bleed off the gutter') return;
    const line = module.source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    const key = `${module.file}:${line}:${rule}`;
    const via = context?.origin && !context.origin.startsWith(`${module.file}:`) ? context.origin : undefined;
    const existing = this.findings.get(module.file)?.find((f) => f.line === line && f.rule === rule);
    if (existing) {
      if (via && !existing.via?.includes(via)) existing.via = [...(existing.via ?? []), via];
      return;
    }
    this.seen.add(key);
    this.findings.set(module.file, [...(this.findings.get(module.file) ?? []), { line, rule, what, ...(via ? { via: [via] } : {}) }]);
  }

  /** A screen, from its default export. */
  screen(file: string) {
    const root = this.exported(file, 'default');
    if (root) this.read(root.module, root.node, { padded: false, reading: [] });
  }

  read(module: Module, node: ts.Node, context: Context) {
    const key = `${module.file}#${node.pos}`;
    if (context.reading.includes(key)) return;
    const once = `${key}#${context.padded}`;
    if (!context.slot && !context.props?.values.size) {
      if (this.done.has(once)) return;
      this.done.add(once);
    }
    this.visit(module, bodyOf(node), { ...context, reading: [...context.reading, key] });
  }

  follow(module: Module, name: string, context: Context) {
    const local = module.named.get(name);
    if (local?.length) {
      local.forEach((node) => this.read(module, node, context));
      return;
    }
    const imported = module.imports.get(name);
    const file = imported && this.resolve(module, imported.spec);
    const target = file ? this.exported(file, imported.name) : undefined;
    if (target) this.read(target.module, target.node, context);
  }

  /** A prop, read where the component draws it, with the use site's own context for what is inside it. */
  renderProp(name: string, context: Context) {
    const value = context.props?.values.get(name);
    if (!value) return;
    value.used = true;
    if (value.node) {
      this.visit(value.module, value.node, {
        ...value.context,
        padded: context.padded,
        onGutter: context.onGutter,
        overlay: context.overlay,
        reading: context.reading,
      });
    }
  }

  /** What a condition on a prop comes to at this use: true, false, or not known. */
  evaluate(expression: ts.Expression, context: Context): boolean | undefined {
    const props = context.props;
    if (!props || props.open) return undefined;
    let node = expression;
    let negate = false;
    for (;;) {
      if (ts.isParenthesizedExpression(node)) node = node.expression;
      else if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
        negate = !negate;
        node = node.operand;
      } else break;
    }
    let name: string | undefined;
    if (ts.isIdentifier(node)) name = props.locals.get(node.text);
    else if (ts.isPropertyAccessExpression(node) && props.whole && node.expression.getText() === props.whole) name = node.name.text;
    if (!name) return undefined;
    const settle = (written: ts.Expression | undefined, where: Context): boolean | undefined => {
      if (!written || written.kind === ts.SyntaxKind.TrueKeyword) return true;
      if (written.kind === ts.SyntaxKind.FalseKeyword) return false;
      // A prop handed on, `spansScreen={spansScreen}`: settled where it was written.
      return this.evaluate(written, where);
    };
    let value: boolean | undefined;
    if (props.values.has(name)) {
      const written = props.values.get(name)!;
      value = settle(written.node, written.context);
    } else value = props.defaults.has(name) ? settle(props.defaults.get(name), { padded: false, reading: [] }) : false;
    return value === undefined ? undefined : negate ? !value : value;
  }

  fill(context: Context) {
    if (!context.slot) return;
    const { module, nodes, context: outer } = context.slot;
    nodes.forEach((node) =>
      this.visit(module, node, {
        ...outer,
        padded: outer.padded || context.padded,
        onGutter: context.onGutter ?? outer.onGutter,
        overlay: context.overlay || outer.overlay,
      })
    );
  }

  element(module: Module, node: ts.JsxElement | ts.JsxSelfClosingElement, context: Context) {
    const opening = ts.isJsxElement(node) ? node.openingElement : node;
    const tag = opening.tagName.getText();
    const words = classes(opening);
    if ((OVERLAYS.has(tag) || words.includes('absolute')) && !context.overlay) {
      this.element(module, node, { ...context, padded: true, onGutter: false, overlay: true });
      return;
    }

    const evaluate: Evaluate = (condition) => this.evaluate(condition, context);
    const own = merge(classPadding(words), stylePadding(attribute(opening, 'style'), module.sheet, evaluate));
    let inner = context.padded;
    let onGutter = context.onGutter ?? false;
    if (tag === 'Gutter') {
      if (own !== 'none') this.report(module, opening, 'gutter pads itself', `Gutter ${words.join(' ')}`.trim(), context);
      if (context.padded) this.report(module, opening, 'gutter inside padding', 'Gutter', context);
      inner = true;
      onGutter = true;
    } else if (tag === 'BleedScrollView') {
      // Its negative margin cancels a gutter: anywhere else it overhangs.
      if (!context.onGutter) this.report(module, opening, 'bleed off the gutter', tag, context);
      inner = true;
      onGutter = true;
    } else {
      if (SCROLLERS.has(tag)) {
        if (isHorizontal(opening) && context.onGutter) {
          this.report(module, opening, 'scroller stops at the gutter', tag, context);
        }
        const content = merge(
          stylePadding(attribute(opening, 'contentContainerStyle'), module.sheet, evaluate),
          classPadding(classes(opening, 'contentContainerClassName'))
        );
        if (content === 'own' && !context.padded) this.report(module, opening, 'own edge', `${tag} contentContainerStyle`, context);
        if (content === 'gutter' && context.padded) this.report(module, opening, 'gutter inside padding', `${tag} contentContainerStyle`, context);
        if (content !== 'none') inner = true;
        if (content !== 'none') onGutter = content === 'gutter';
      }
      if (own === 'own' && !context.padded) {
        this.report(module, opening, 'own edge', `${tag} ${words.filter((w) => isPaddingClass(w)).join(' ') || 'style'}`, context);
      }
      if (own === 'gutter' && context.padded) this.report(module, opening, 'gutter inside padding', `${tag} style`, context);
      if (own !== 'none') inner = true;
      if (own !== 'none') onGutter = own === 'gutter';
      if (CONTENT.has(tag) && !context.padded && own === 'none') this.report(module, opening, 'content edge to edge', tag, context);
      // A card's own padding is inside it: a row drawn in a card is the card's.
      if (CONTENT.has(tag)) onGutter = false;
    }

    const innerContext: Context = { ...context, padded: inner, onGutter };
    const valueOf = (property: ts.JsxAttribute) =>
      !property.initializer
        ? undefined
        : ts.isJsxExpression(property.initializer)
          ? property.initializer.expression
          : (property.initializer as ts.Expression);
    const children = ts.isJsxElement(node) ? node.children : ts.factory.createNodeArray<ts.JsxChild>();
    const target = this.component(module, tag);

    if (!target) {
      for (const property of opening.attributes.properties) {
        const value = ts.isJsxAttribute(property) ? valueOf(property) : undefined;
        if (value) this.visit(module, value, innerContext);
      }
      children.forEach((child) => this.visit(module, child, innerContext));
      return;
    }

    // A component to read inside: its props are read where it draws them, its children too.
    const values = new Map<string, PropValue>();
    let open = false;
    for (const property of opening.attributes.properties) {
      if (ts.isJsxSpreadAttribute(property)) open = true;
      else values.set(property.name.getText(), { module, node: valueOf(property), context: innerContext, used: false });
    }
    const slot = children.length ? { module, nodes: children, context: innerContext } : undefined;
    const origin = context.origin ?? `${module.file}:${module.source.getLineAndCharacterOfPosition(opening.getStart()).line + 1}`;
    this.read(target.module, target.node, { ...context, slot, origin, props: { ...bindingsOf(target.node), values, open } });
    // A prop it never draws is read where it was written, as it would be for a part not read inside.
    for (const value of values.values()) {
      if (!value.used && value.node) this.visit(module, value.node, innerContext);
    }
  }

  visit(module: Module, node: ts.Node | undefined, context: Context): void {
    if (!node) return;
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) return this.element(module, node, context);
    if (isDeclaredFunction(node)) return;
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      // A JSX value is read where it is drawn, not where it is written.
      const first = module.named.get(node.name.text)?.[0];
      if (first && !isFunctionLike(first)) return;
    }
    // A condition on a prop this use settles: only the branch it takes is drawn.
    if (ts.isConditionalExpression(node)) {
      const known = this.evaluate(node.condition, context);
      if (known !== undefined) return this.visit(module, known ? node.whenTrue : node.whenFalse, context);
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      const known = this.evaluate(node.left, context);
      if (known === false) return;
      if (known === true) return this.visit(module, node.right, context);
    }
    if (ts.isIfStatement(node)) {
      const known = this.evaluate(node.expression, context);
      if (known !== undefined) return this.visit(module, known ? node.thenStatement : node.elseStatement, context);
    }
    if (ts.isIdentifier(node)) {
      if (node.text === 'children' && context.slot) return this.fill(context);
      if (isRenderPosition(node)) {
        // One of the component's props, drawn here.
        const prop = context.props?.locals.get(node.text);
        if (prop && prop !== 'children') return this.renderProp(prop, context);
        // Something the file defines or imports, drawn here: {header}, items.map(renderRow),
        // list={{ renderItem: renderRow }}, { renderItem }, or an imported render function.
        if (module.named.has(node.text) || module.imports.has(node.text)) return this.follow(module, node.text, context);
      }
    }
    if (ts.isPropertyAccessExpression(node) && context.props?.whole && node.expression.getText() === context.props.whole) {
      if (node.name.text === 'children' && context.slot) return this.fill(context);
      if (isRenderPosition(node)) return this.renderProp(node.name.text, context);
    }
    if (ts.isPropertyAccessExpression(node) && node.getText() === 'props.children' && context.slot) return this.fill(context);
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && module.named.has(node.expression.text)) {
      this.follow(module, node.expression.text, context);
      node.arguments.forEach((argument) => this.visit(module, argument, context));
      return;
    }
    node.forEachChild((child) => this.visit(module, child, context));
  }
}

// ── The app ──────────────────────────────────────────────────────────────────

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return entry.name.endsWith('.tsx') && entry.name !== '_layout.tsx' ? [full] : [];
  });
}

const fromDisk: Load = (file) => {
  const full = path.join(SRC, file);
  return fs.existsSync(full) && fs.statSync(full).isFile() ? fs.readFileSync(full, 'utf8') : undefined;
};

const SCREENS = sourceFiles(path.join(SRC, 'app')).map((file) => path.relative(SRC, file).split(path.sep).join('/'));

let app: Reader | undefined;
function readApp(): Reader {
  if (!app) {
    app = new Reader(fromDisk);
    SCREENS.forEach((file) => app!.screen(file));
  }
  return app;
}

/** `<Gutter` and `useScreenGutter()` in code, not in comments. */
function gutterUses(): number {
  let uses = 0;
  const visit = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '__tests__') visit(full);
      } else if (/\.tsx?$/.test(entry.name) && path.relative(SRC, full).split(path.sep).join('/') !== PRIMITIVE) {
        const code = withoutComments(fs.readFileSync(full, 'utf8'));
        uses += (code.match(/<Gutter\b/g) ?? []).length + (code.match(/\buseScreenGutter\(\)/g) ?? []).length;
      }
    }
  };
  visit(SRC);
  return uses;
}

describe('the screen gutter', () => {
  it('reads every screen, and what the screens draw', () => {
    expect(SCREENS.length).toBeGreaterThan(250);
    const loaded = readApp().loaded;
    expect(loaded).toEqual(expect.arrayContaining([
      'components/creator-economy/CreatorScreen.tsx',
      'components/community/CommunityScreen.tsx',
      'components/analytics/AnalyticsScreen.tsx',
      'components/forms/WizardHeader.tsx',
    ]));
  });

  it('puts every screen on the gutter', () => {
    const { findings } = readApp();
    const over = [...findings.entries()].flatMap(([file, found]) =>
      found.length > (ALLOWED[file]?.sites ?? 0)
        ? [`${file}: ${found.map((f) => `L${f.line} ${f.rule} (${f.what})${f.via ? ` via ${f.via.join(', ')}` : ''}`).join('; ')}`]
        : []
    );
    expect(over).toEqual([]);
  });

  it('keeps no stale allowance', () => {
    const { findings } = readApp();
    const stale = Object.entries(ALLOWED).flatMap(([file, { sites }]) => {
      const found = findings.get(file)?.length ?? 0;
      return found < sites ? [`${file}: allows ${sites}, has ${found}`] : [];
    });
    expect(stale).toEqual([]);
  });

  it('is used, not just defined', () => {
    // 645 when the sweep landed (Wave 2l, 12 Dec 2026). A fall means screens stopped using it.
    expect(gutterUses()).toBeGreaterThan(600);
  });

  describe('reads a screen the way it renders', () => {
    const SCREEN = 'app/sample.tsx';
    const screen = (body: string, extra = '') =>
      `${extra}\nexport default function Screen() {\n  const gutter = useScreenGutter();\n  return (${body});\n}\n`;
    const rules = (code: string, files: Record<string, string> = {}) => {
      const reader = new Reader((file) => (file === SCREEN ? code : files[file]));
      reader.screen(SCREEN);
      return [...reader.findings.entries()].flatMap(([file, found]) =>
        found.map((f) => (file === SCREEN ? f.rule : `${file}: ${f.rule}`))
      );
    };

    it('flags a screen that pads itself', () => {
      expect(rules(screen('<ScrollView><View className="px-6 pt-4"><Text>Hi</Text></View></ScrollView>'))).toEqual(['own edge']);
      expect(rules(screen('<ScrollView contentContainerStyle={{ padding: 16 }}><Card /></ScrollView>'))).toEqual(['own edge']);
      expect(rules(screen('<View style={{ paddingHorizontal: 24 }} />'))).toEqual(['own edge']);
      expect(rules(screen('<View style={styles.page} />', 'const styles = StyleSheet.create({ page: { flex: 1, padding: 20 } });'))).toEqual(['own edge']);
    });

    it('lets the gutter pad, and what is inside it pad itself', () => {
      expect(rules(screen('<ScrollView><Gutter className="pt-4"><Card className="p-4"><View className="px-3" /></Card></Gutter></ScrollView>'))).toEqual([]);
      expect(rules(screen('<FlashList contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 40 }} renderItem={() => <Card />} />'))).toEqual([]);
      expect(rules(screen('<View style={{ paddingLeft: gutter, paddingRight: gutter - 8 }}><Button label="Go" /></View>'))).toEqual([]);
      expect(rules(screen('<View className="px-0"><Gutter><Notice /></Gutter></View>'))).toEqual([]);
    });

    it('flags a horizontal row that stops at the gutter, and lets it run to the edge', () => {
      expect(rules(screen('<ScrollView><Gutter><ScrollView horizontal><Chip /></ScrollView></Gutter></ScrollView>'))).toEqual([
        'scroller stops at the gutter',
      ]);
      expect(rules(screen('<ScrollView><Gutter><BleedScrollView><Chip /></BleedScrollView></Gutter></ScrollView>'))).toEqual([]);
      // A page-level rail is edge to edge already; a row in a card is the card's.
      expect(rules(screen('<ScrollView><ScrollView horizontal contentContainerStyle={{ paddingHorizontal: gutter }} /></ScrollView>'))).toEqual([]);
      expect(rules(screen('<ScrollView><Gutter><Card><ScrollView horizontal /></Card></Gutter></ScrollView>'))).toEqual([]);
      expect(rules(screen('<ScrollView><Gutter><View className="px-2"><FlatList horizontal /></View></Gutter></ScrollView>'))).toEqual([]);
      expect(rules(screen('<ScrollView><Gutter><ScrollView horizontal={false} /></Gutter></ScrollView>'))).toEqual([]);
      // Found where it is drawn, through the component that draws it.
      const chips = 'function Chips() {\n  return <ScrollView horizontal />;\n}\n';
      expect(rules(screen('<ScrollView><Gutter><Chips /></Gutter></ScrollView>', chips))).toEqual(['scroller stops at the gutter']);
      expect(rules(screen('<FlashList contentContainerStyle={{ paddingHorizontal: gutter }} renderItem={() => <FlatList horizontal />} />'))).toEqual([
        'scroller stops at the gutter',
      ]);
    });

    it('flags a bleeding row with no gutter to cancel', () => {
      expect(rules(screen('<ScrollView><BleedScrollView /></ScrollView>'))).toEqual(['bleed off the gutter']);
      expect(rules(screen('<ScrollView><Gutter><Card><BleedScrollView /></Card></Gutter></ScrollView>'))).toEqual(['bleed off the gutter']);
    });

    it('flags a Gutter that pads itself', () => {
      expect(rules(screen('<Gutter className="px-4" />'))).toEqual(['gutter pads itself']);
    });

    it('flags content with nothing padding it', () => {
      expect(rules(screen('<ScrollView><ListGroup /></ScrollView>'))).toEqual(['content edge to edge']);
      expect(rules(screen('<ScrollView>{ready ? <Card /> : null}</ScrollView>'))).toEqual(['content edge to edge']);
    });

    it('follows what the file defines to where it is used', () => {
      const helper = 'function Row() {\n  return <View className="px-4 py-3" />;\n}\n';
      expect(rules(screen('<ScrollView><Row /></ScrollView>', helper))).toEqual(['own edge']);
      expect(rules(screen('<ScrollView><Gutter><Row /></Gutter></ScrollView>', helper))).toEqual([]);
      const render = 'const renderRow = () => <Card />;\n';
      expect(rules(screen('<FlashList renderItem={renderRow} />', render))).toEqual(['content edge to edge']);
      expect(rules(screen('<FlashList contentContainerStyle={{ paddingHorizontal: gutter }} renderItem={renderRow} />', render))).toEqual([]);
      expect(rules(screen('<ScrollView>{items.map(renderRow)}</ScrollView>', render))).toEqual(['content edge to edge']);
      expect(rules(screen('<CommunityScreen list={{ data, renderItem: renderRow }} />', render))).toEqual(['content edge to edge']);
    });

    it("reads a component's children where it draws them", () => {
      const frame = 'function Frame({ children }) {\n  return <ScrollView><Gutter>{children}</Gutter></ScrollView>;\n}\n';
      expect(rules(screen('<Frame><Card /></Frame>', frame))).toEqual([]);
      const bare = 'function Bare({ children }) {\n  return <ScrollView>{children}</ScrollView>;\n}\n';
      expect(rules(screen('<Bare><Card /></Bare>', bare))).toEqual(['content edge to edge']);
    });

    it('follows imports through barrels, and reports where the padding is written', () => {
      const files = {
        'components/kit/index.ts': "export * from './Frame';\nexport { Band as Strip } from './Band';\n",
        'components/kit/Frame.tsx': 'export function Frame({ children }) {\n  return <ScrollView><Gutter>{children}</Gutter></ScrollView>;\n}\n',
        'components/kit/Band.tsx': 'export function Band() {\n  return <View className="px-6 py-4" />;\n}\n',
      };
      const imports = "import { Frame, Strip } from '@/components/kit';";
      expect(rules(screen('<Frame><Card /><Strip /></Frame>', imports), files)).toEqual([]);
      expect(rules(screen('<View><Strip /></View>', imports), files)).toEqual(['components/kit/Band.tsx: own edge']);
    });

    it('flags a gutter inside padding', () => {
      expect(rules(screen('<ScrollView><Gutter><Gutter /></Gutter></ScrollView>'))).toEqual(['gutter inside padding']);
      expect(rules(screen('<FlashList contentContainerStyle={{ paddingHorizontal: gutter }} renderItem={() => <Gutter />} />'))).toEqual(['gutter inside padding']);
      expect(rules(screen('<View className="px-4"><View style={{ paddingHorizontal: gutter }} /></View>'))).toEqual(['own edge', 'gutter inside padding']);
    });

    it('reads a prop where the component draws it', () => {
      const shell = 'function Shell({ footer, children }) {\n  return <View><ScrollView>{children}</ScrollView>{footer ? <Gutter>{footer}</Gutter> : null}</View>;\n}\n';
      expect(rules(screen('<Shell footer={<Button label="Save" />}><Gutter><Card /></Gutter></Shell>', shell))).toEqual([]);
      const bare = 'function Bare({ footer }) {\n  return <View>{footer}</View>;\n}\n';
      expect(rules(screen('<Bare footer={<Button label="Save" />} />', bare))).toEqual(['content edge to edge']);
    });

    it('reads only the branch a use takes', () => {
      const gate = 'function Gate({ compact = false }) {\n  if (compact) {\n    return <Notice />;\n  }\n  return <EmptyState />;\n}\n';
      expect(rules(screen('<View><Gate /></View>', gate))).toEqual([]);
      expect(rules(screen('<View><Gate compact /></View>', gate))).toEqual(['content edge to edge']);
      const inline = 'function Tip({ boxed }) {\n  return boxed ? <Card /> : <Text>Tip</Text>;\n}\n';
      expect(rules(screen('<View><Tip /></View>', inline))).toEqual([]);
      const row =
        'function Row({ spans = false }) {\n  const gutter = useScreenGutter();\n  return <View style={{ paddingHorizontal: spans ? gutter : 20 }} />;\n}\n' +
        'function Rows({ spans = false }) {\n  return <Row spans={spans} />;\n}\n';
      expect(rules(screen('<View><Gutter><Card padding="none"><Rows /></Card></Gutter><Rows spans /></View>', row))).toEqual([]);
      expect(rules(screen('<View><Gutter><Rows spans /></Gutter></View>', row))).toEqual(['gutter inside padding']);
    });

    it('reads a JSX value where it is drawn', () => {
      const code =
        'export default function Screen() {\n  const note = ready ? <Card /> : null;\n  return (<ScrollView><Gutter>{note}</Gutter></ScrollView>);\n}\n';
      expect(rules(code)).toEqual([]);
    });

    it('follows an imported render function', () => {
      const files = { 'components/rows.tsx': 'export const renderRow = () => <Card />;\n' };
      const imports = "import { renderRow } from '@/components/rows';";
      expect(rules(screen('<FlashList renderItem={renderRow} />', imports), files)).toEqual(['components/rows.tsx: content edge to edge']);
    });

    it('leaves overlays and absolutely placed things their own insets', () => {
      expect(rules(screen('<View><Sheet><View className="px-4"><Button label="Done" /></View></Sheet></View>'))).toEqual([]);
      expect(rules(screen('<View><View className="absolute bottom-6 right-6 px-4" /></View>'))).toEqual([]);
      expect(rules(screen('<View><Sheet><ScrollView horizontal /><Gutter><Card /></Gutter></Sheet></View>'))).toEqual([]);
    });

    it('flags a bleeding row in an overlay, which has no gutter to cancel', () => {
      expect(rules(screen('<View><Gutter><Sheet><BleedScrollView /></Sheet></Gutter></View>'))).toEqual(['bleed off the gutter']);
      expect(rules(screen('<View><View className="absolute inset-x-0 bottom-0"><BleedScrollView /></View></View>'))).toEqual([
        'bleed off the gutter',
      ]);
      // Found through the component that draws it, as FilterChips draws its row.
      const chips = 'function Chips() {\n  return <BleedScrollView />;\n}\n';
      expect(rules(screen('<View><Sheet><Chips /></Sheet></View>', chips))).toEqual(['bleed off the gutter']);
    });
  });
});
