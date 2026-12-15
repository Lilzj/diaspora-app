/**
 * The colour each React Native `Text` draws in, and on what, read from source (visual audit RC-7, Wave 4e).
 *
 * React Native passes no text colour down from a View, so a `Text` with no
 * colour of its own draws the platform default, black: invisible in dark mode.
 * A nested `Text` does inherit from the `Text` around it, and `Text` from
 * `@/components/Text` always draws a tone. This reader finds, for every React
 * Native `Text`:
 *
 * - the colour classes it can draw, literal or looked up: `${STATUS_TEXT[tone]}`
 *   reads `STATUS_TEXT` where the file declares or imports it, and a function's
 *   body is read for what it returns;
 * - its style and `color` prop values, with the same names written out;
 * - whether a coloured `Text` around it lends it one;
 * - whether its words are an emoji or a flag, which draws in its own colours;
 * - whether a class or style comes from a prop, which only the caller colours;
 * - the nearest fill around it in the file (a background, a photo, a gradient),
 *   and whether that fill is fixed: a fixed colour on a fixed fill reads the same
 *   in both schemes, so only a fixed colour on the scheme's surfaces fails.
 */
import type { Node, SourceFile, JsxOpeningLikeElement } from 'typescript';

// `@types/node` is not a dependency of this app, so this comes through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const ts = require('typescript') as typeof import('typescript');

export interface TextSite {
  /** 1-based line of the element's start. */
  line: number;
  tag: string;
  /** Colour classes it can draw, literal or looked up. */
  classes: string[];
  /** Style and `color` prop values, the names in them written out. */
  colours: string[];
  /** Inside a `Text` with a colour, which React Native passes down. */
  inherited: boolean;
  /** Its words are an emoji or a flag. */
  emoji: boolean;
  /** A class or style that comes from a prop, for the caller to colour. */
  forwarded: boolean;
  /** The nearest fill around it in the file, as written, or '' for none. */
  fill: string;
  /** That fill is one colour in both schemes: a palette step, a solid, a hex, a photo. */
  fillFixed: boolean;
  /** The opening tag's attributes, as written. */
  attributes: string;
}

/** Where to find an imported module's source: its text, or null when it cannot be read. */
export type ModuleReader = (specifier: string, fromFile: string) => string | null;

/** An emoji or a regional-indicator flag, or an expression that names one (`{countryFlagEmoji(code)}`): not plain words. */
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\{[^}]*(?:flag|emoji)[^}]*\}/iu;

/** A fill that does not change with the scheme. */
const FIXED_FILL_CLASS =
  /(?<![\w-])bg-(?:(?:primary|secondary|accent|neutral|neutralDark)-\d+|(?:success|warning|error|info)-solid|black|white|\[#[0-9A-Fa-f]+\]|(?:slate|gray|zinc|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)/;
const FIXED_FILL_VALUE =
  /\bpalettes\.|\bstatusColours\b|\bfixedColours\.|#[0-9A-Fa-f]{3,8}\b|\brgba?\(|['"](?:white|black)['"]|\btokens\.color\.(?:primary|secondary|accent)\b|\.solid\b/;
/** Elements that are a fill in themselves: a photo, a gradient. */
const PICTURE = /^(?:Image|ImageBackground|Animated\.Image|LinearGradient|BlurView|ExpoImage)$/;

export function readTextColours(
  source: string,
  file: string,
  isColourKey: (key: string) => boolean,
  readModule?: ModuleReader
): TextSite[] {
  const sf: SourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  // Where `Text` comes from, the file's declarations by name, and what it imports.
  let textFrom = '';
  const declared = new Map<string, string[]>();
  const imported = new Map<string, { specifier: string; name: string }>();
  const remember = (map: Map<string, string[]>, name: string, text: string) =>
    map.set(name, [...(map.get(name) ?? []), text]);
  const declarationsOf = (unit: SourceFile, into: Map<string, string[]>) => {
    const walk = (node: Node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        remember(into, node.name.text, node.initializer.getText(unit));
      }
      if (ts.isFunctionDeclaration(node) && node.name && node.body) remember(into, node.name.text, node.body.getText(unit));
      ts.forEachChild(node, walk);
    };
    walk(unit);
  };
  declarationsOf(sf, declared);
  for (const statement of sf.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      const name = (element.propertyName ?? element.name).text;
      if (element.name.text === 'Text') textFrom = statement.moduleSpecifier.text;
      imported.set(element.name.text, { specifier: statement.moduleSpecifier.text, name });
    }
  }

  // An imported module's declarations, read once.
  const modules = new Map<string, Map<string, string[]> | null>();
  const fromModule = (local: string): string | null => {
    const link = imported.get(local);
    if (!link || !readModule) return null;
    if (!modules.has(link.specifier)) {
      const text = readModule(link.specifier, file);
      const map = text === null ? null : new Map<string, string[]>();
      if (text !== null && map) declarationsOf(ts.createSourceFile(link.specifier, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), map);
      modules.set(link.specifier, map);
    }
    return modules.get(link.specifier)?.get(link.name)?.join(' ') ?? null;
  };

  /** Every value the file gives a property name: `badge.textColor` can be any `textColor:` it writes. */
  const propertyValues = (name: string) =>
    [...source.matchAll(new RegExp(`\\b${name}\\s*:\\s*([^,\\n}]+)`, 'g'))].map((match) => match[1]).join(' ');

  /** The text, with each name the file declares or imports written out, three deep. */
  const resolve = (text: string, depth = 3): string => {
    if (depth === 0 || !text) return text;
    // Only a chain's root is a name the file declares: `color` in `tokens.color.text` is not `const color`.
    const names = [...new Set(text.match(/(?<![.\w$])[A-Za-z_$][\w$]*/g) ?? [])];
    const written = names.map((name) => {
      if (declared.has(name)) return resolve(declared.get(name)!.join(' '), depth - 1);
      const outside = fromModule(name);
      return outside ? resolve(outside, depth - 1) : '';
    });
    return [text, ...written.filter(Boolean)].join(' ');
  };

  /** A class interpolated from an object's property, `${badge.textColor}`: every value the file gives it. */
  const interpolatedProperties = (className: string) =>
    [...className.matchAll(/\$\{\s*[A-Za-z_$][\w$]*\.([A-Za-z_$][\w$]*)\s*\}/g)].map((match) => propertyValues(match[1])).join(' ');

  const colourClasses = (text: string) =>
    (text.match(/(?<![\w-])text-[\w/[\]#%.-]+/g) ?? []).filter((cls) => {
      const rest = cls.slice(5);
      return /^\[(?:#|rgb|hsl)/.test(rest) || isColourKey(rest.split(/[-/]/)[0]);
    });

  const attribute = (element: JsxOpeningLikeElement, name: string) => {
    const found = element.attributes.properties.find(
      (property) => ts.isJsxAttribute(property) && property.name.getText(sf) === name
    );
    return found && ts.isJsxAttribute(found) && found.initializer ? found.initializer.getText(sf) : '';
  };

  /** Names in an attribute that are neither declared nor imported: a component's props. */
  const fromProps = (text: string) =>
    (text.match(/\$\{\s*([A-Za-z_$][\w$]*)\s*\}|^\{\s*([A-Za-z_$][\w$]*)\s*\}$/g) ?? [])
      .map((match) => match.replace(/[${}\s]/g, ''))
      .some((name) => !declared.has(name) && !imported.has(name));

  /**
   * `key: value` in a style. A value's own commas stay in it: `rgba(245,147,0,0.08)`
   * cut at its first comma would lose the alpha that makes it translucent.
   */
  const keyValue = (key: string) => new RegExp(`(?<![A-Za-z])${key}\\s*:\\s*((?:[^,}\\n(]|\\([^)\\n]*\\))+)`, 'g');

  /** Each value a style gives `key`, resolved on its own: `CATEGORY_COLOR[category]` becomes its hexes. */
  const styleValues = (style: string, key: string) => {
    const direct = [...style.matchAll(keyValue(key))].map((match) => match[1]);
    // A style from a call or a name (`style={chipText(on)}`) is read where it is written.
    const values = direct.length > 0 || !style ? direct : [...resolve(style).matchAll(keyValue(key))].map((match) => match[1]);
    return values.map((value) => `${key}: ${resolve(value)}`);
  };

  /**
   * A translucent fill shows what is under it, so it is as fixed as that: a class with
   * an opacity, an eight-digit hex, a hex with an alpha added, or an `rgba()` below 1.
   * An 8 % amber tint over the page is nearly as dark as the page in dark mode. A black or
   * white scrim is the exception: it is drawn over a photo, usually its sibling.
   */
  const TRANSLUCENT =
    /(?<![\w-])bg-(?!black\/|white\/)[\w-]+\/\d+|#[0-9A-Fa-f]{8}\b|\+\s*['"][0-9A-Fa-f]{2}['"]|\brgba\(\s*(?!0\s*,\s*0\s*,\s*0\s*,|255\s*,\s*255\s*,\s*255\s*,)[^)]*,\s*0?\.\d+\s*\)/;

  const fillOf = (
    element: JsxOpeningLikeElement,
    under: { fill: string; fixed: boolean }
  ): { fill: string; fixed: boolean } | null => {
    const tag = element.tagName.getText(sf);
    if (PICTURE.test(tag)) return { fill: tag, fixed: true };
    const classes = resolve(attribute(element, 'className')).match(/(?<![\w-])bg-[\w/[\]#%.-]+/g) ?? [];
    const values = styleValues(attribute(element, 'style'), 'backgroundColor');
    if (classes.length === 0 && values.length === 0) return null;
    const fill = [...classes, ...values].join(' ');
    if (TRANSLUCENT.test(fill)) return { fill, fixed: under.fixed };
    return { fill, fixed: FIXED_FILL_CLASS.test(classes.join(' ')) || values.some((value) => FIXED_FILL_VALUE.test(value)) };
  };

  const sites: TextSite[] = [];
  const visit = (node: Node, inherited: boolean, fill: { fill: string; fixed: boolean }) => {
    const element = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
    let colouredBelow = inherited;
    let fillBelow = fill;
    if (element) {
      fillBelow = fillOf(element, fill) ?? fill;
      const tag = element.tagName.getText(sf);
      const designText = /Text$/.test(tag) && tag !== 'Text' && imported.get(tag)?.specifier.startsWith('@/components/');
      if ((tag === 'Text' && textFrom && textFrom !== 'react-native') || designText) {
        // `Text` from the design system always draws a tone, and lends it to what it holds.
        colouredBelow = true;
      } else if ((tag === 'Text' && textFrom === 'react-native') || tag === 'Animated.Text') {
        const className = attribute(element, 'className');
        const style = attribute(element, 'style');
        const prop = attribute(element, 'color');
        const classes = colourClasses(`${resolve(className)} ${interpolatedProperties(className)}`);
        const colours = [
          ...styleValues(style, 'color'),
          // `style={{ color }}`: a value named `color`, written out.
          ...(/[{,]\s*color\s*[,}]/.test(style) ? [`color: ${resolve('color')}`] : []),
          ...(prop ? [resolve(prop)] : []),
        ];
        const content = ts.isJsxElement(node) ? node.children.map((child) => child.getText(sf)).join('') : '';
        sites.push({
          line: sf.getLineAndCharacterOfPosition(element.getStart(sf)).line + 1,
          tag,
          classes,
          colours,
          inherited,
          emoji: EMOJI.test(content),
          forwarded: fromProps(className) || fromProps(style),
          fill: fillBelow.fill,
          fillFixed: fillBelow.fixed,
          attributes: element.attributes.getText(sf),
        });
        colouredBelow = inherited || classes.length > 0 || colours.length > 0;
      }
    }
    ts.forEachChild(node, (child) => visit(child, colouredBelow, fillBelow));
  };
  visit(sf, false, { fill: '', fixed: false });
  return sites;
}
