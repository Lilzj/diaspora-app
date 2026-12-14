/**
 * What colours each JSX element draws, read from source (visual audit, Wave 4).
 *
 * For every element: its `text-…` classes, its style's `color` values and its
 * `color`/`tintColor` props (what it draws words or marks in), and its `bg-…`
 * classes and style `backgroundColor` values (what it fills). A value a file names
 * by a constant (`const textColor = mine ? onPrimary : ink`) is written out, two
 * constants deep, so a colour cannot hide behind a name.
 *
 * Style values are read across a call's commas and an index's brackets:
 * `mine ? 'rgba(255,255,255,0.7)' : grey` keeps its commas and `primary[500]` its
 * `]`. Stopping at either is how `amber-fills` once missed an amber play button.
 */
import type { Node, SourceFile, JsxOpeningLikeElement } from 'typescript';

// `@types/node` is not a dependency of this app, so this comes through `require`,
// as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const ts = require('typescript') as typeof import('typescript');

/** A bracket that opens, and the one that closes it. */
const CLOSES = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
]);

/**
 * Each value `style` gives `key`: what follows `key:` up to the next `,` or `}`
 * that is not inside a string, a call's `(…)`, an index's `[…]` or an object.
 * `color:` is not the end of a longer name, so `textColor:` is not read as it.
 */
function styleValues(style: string, key: string): string[] {
  const values: string[] = [];
  for (let at = style.indexOf(`${key}:`); at !== -1; at = style.indexOf(`${key}:`, at + 1)) {
    if (at > 0 && /[\w$]/.test(style[at - 1])) continue;
    const start = at + key.length + 1;
    const closers: string[] = [];
    let end = start;
    for (; end < style.length; end++) {
      const ch = style[end];
      const close = CLOSES.get(ch);
      if (ch === "'" || ch === '"' || ch === '`') {
        const quote = style.indexOf(ch, end + 1);
        end = quote === -1 ? style.length : quote;
      } else if (close) {
        closers.push(close);
      } else if (closers.length > 0 && ch === closers[closers.length - 1]) {
        closers.pop();
      } else if (closers.length === 0 && /[,})\]]/.test(ch)) {
        break;
      }
    }
    values.push(style.slice(start, end).trim());
  }
  return values;
}

export interface JsxColours {
  /** 1-based line of the element's start. */
  line: number;
  /** The tag as written: `Text`, `Animated.Text`, `View`. */
  tag: string;
  /** What it draws words or marks in, constants written out. */
  colour: string;
  /** The same, as the file writes it. */
  written: string;
  /** What it fills, constants written out. */
  background: string;
  /** The opening tag's own attributes, as written. */
  attributes: string;
  /** What it holds, as written: its children, or '' for a self-closing tag. */
  content: string;
}

/** Every JSX element in `source` with the colours it draws. */
export function readJsxColours(source: string, file: string): JsxColours[] {
  const sf: SourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  // What each constant is set to, by name. Two functions in one file may share a
  // name; either value counts, which can only make a check stricter.
  const constants = new Map<string, string[]>();
  const collect = (node: Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      constants.set(node.name.text, [...(constants.get(node.name.text) ?? []), node.initializer.getText(sf)]);
    }
    ts.forEachChild(node, collect);
  };
  collect(sf);

  const resolve = (text: string, depth = 2): string => {
    if (depth === 0 || !text) return text;
    const named = [...new Set(text.match(/[A-Za-z_$][\w$]*/g) ?? [])].filter((word) => constants.has(word));
    return [text, ...named.map((word) => resolve(constants.get(word)!.join(' '), depth - 1))].join(' ');
  };

  const attribute = (element: JsxOpeningLikeElement, name: string) => {
    const found = element.attributes.properties.find(
      (property) => ts.isJsxAttribute(property) && property.name.getText(sf) === name
    );
    return found && ts.isJsxAttribute(found) && found.initializer ? found.initializer.getText(sf) : '';
  };

  const sites: JsxColours[] = [];
  const visit = (node: Node) => {
    const element = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
    if (element) {
      const className = attribute(element, 'className');
      const style = attribute(element, 'style');
      const words = [
        (className.match(/\btext-[\w/-]+/g) ?? []).join(' '),
        ...styleValues(style, 'color'),
        attribute(element, 'color'),
        attribute(element, 'tintColor'),
      ].filter(Boolean);
      const fills = [
        (className.match(/\bbg-[\w/-]+/g) ?? []).join(' '),
        ...styleValues(style, 'backgroundColor'),
      ].filter(Boolean);
      sites.push({
        line: sf.getLineAndCharacterOfPosition(element.getStart(sf)).line + 1,
        tag: element.tagName.getText(sf),
        written: words.join(' '),
        colour: words.map((word) => resolve(word)).join(' '),
        background: fills.map((fill) => resolve(fill)).join(' '),
        attributes: element.attributes.getText(sf),
        content: ts.isJsxElement(node) ? node.children.map((child) => child.getText(sf)).join('').trim() : '',
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return sites;
}
