/**
 * The words a member reads, taken from the syntax tree rather than with a regex.
 *
 * The regex readers in `sentence-case.ts` stop at the first `{` in a tag's text,
 * so the device pass of 18 Dec 2026 read what none of them could: a choice
 * between two literals (`{isMapView ? 'List View' : 'Map View'}`), words after a
 * value (`{bedrooms} Bed`), a template (`` `(… Guides Completed)` ``) and a
 * fallback (`{c.endYear || 'Present'}`). Here each text is drawn in every way its
 * code can draw it:
 *
 * - a literal is itself; `a ? b : c` is b or c; `a || b` and `a ?? b` are a or b;
 *   `a && b` is b or nothing; a template joins its parts; `countNoun(n, 'day')`
 *   is "day" or "days";
 * - any other value stands in as a word: `nnn` for a count, `kkk` for a named
 *   constant (`MIN_PASSWORD_LENGTH`, which is never 1) and `xxx` for the rest.
 *
 * Read are the children of every element (a `Text` with an `uppercase` class is
 * drawn in capitals whatever its source says, so it is left out), the word props
 * of every element, and the word keys of every object (`{ title: … }`). A field's
 * `placeholder` is left out, and so is a wizard's `hint` key, which is passed as
 * one: an example value full of names ("The Adeyemi family").
 *
 * What a screen reader says is read as well: `accessibilityLabel`,
 * `accessibilityHint` and `aria-label`, as props and as keys. They were left out
 * until the device check of 18 Dec 2026 read them too. A toggle drawn as "Show
 * expired alerts" was announced as "Show Expired Alerts", and 20 other labels
 * were in Title Case.
 */
import type { Expression, Node, SourceFile } from 'typescript';

/* eslint-disable @typescript-eslint/no-require-imports */
const ts = require('typescript') as typeof import('typescript');
/* eslint-enable @typescript-eslint/no-require-imports */

export interface DrawnText {
  /** 1-based line of the element, prop or key. */
  line: number;
  /** Every way the code can draw it. */
  texts: string[];
  where: string;
}

/** A value that counts something: "{n} days" is wrong when n is 1. Not "country" or "account". */
const COUNT = /(?<!ac)count(?!ry)|total|length|\bnum|size|qty|quantity|\bn\b|minutes|mins|hours|days|views|members|supporters|followers|points|score|remaining|\bleft\b|years|stops|reviews|responses|lessons|entries|words|figures|delta/i;
/** A named limit, which is never 1: `MIN_PASSWORD_LENGTH`, `JOB_EDIT_LIMITS.minTitle`, `cfg.MIN_RESIDENCE_YEARS`. */
const CONSTANT = /^[A-Z][A-Z0-9_]*$|^[A-Z][A-Z0-9_]*\.[\w.]+$|\.[A-Z][A-Z0-9_]+$/;
const CAP = 32;

function product(lists: string[][]): string[] {
  let out = [''];
  for (const list of lists) {
    const next: string[] = [];
    for (const a of out) for (const b of list) if (next.length < CAP) next.push(a + b);
    out = next;
  }
  return out;
}

/** Every string `node` can be, with stand-ins for the values a reader cannot know. */
export function variantsOf(node: Expression | undefined, sf: SourceFile): string[] {
  if (!node) return [''];
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isNumericLiteral(node)) return [node.text];
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node)) {
    return variantsOf(node.expression, sf);
  }
  if (ts.isConditionalExpression(node)) {
    return [...variantsOf(node.whenTrue, sf), ...variantsOf(node.whenFalse, sf)].slice(0, CAP);
  }
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
      return [...variantsOf(node.left, sf), ...variantsOf(node.right, sf)].slice(0, CAP);
    }
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return [...variantsOf(node.right, sf), ''].slice(0, CAP);
    if (op === ts.SyntaxKind.PlusToken) return product([variantsOf(node.left, sf), variantsOf(node.right, sf)]);
  }
  if (ts.isTemplateExpression(node)) {
    const parts: string[][] = [[node.head.text]];
    for (const span of node.templateSpans) parts.push(variantsOf(span.expression, sf), [span.literal.text]);
    return product(parts);
  }
  if (ts.isCallExpression(node) && node.expression.getText(sf) === 'countNoun') {
    const [, singular, plural] = node.arguments;
    if (singular && ts.isStringLiteral(singular)) {
      return [singular.text, plural && ts.isStringLiteral(plural) ? plural.text : `${singular.text}s`];
    }
  }
  const text = node.getText(sf);
  if (CONSTANT.test(text)) return ['kkk'];
  return [COUNT.test(text) ? 'nnn' : 'xxx'];
}

/** JSX text as React draws it: a line break and the spaces around it go; spaces on one line stay. */
function jsxText(raw: string): string {
  if (!/[\r\n]/.test(raw)) return raw;
  const lines = raw.split(/\r?\n/);
  return lines
    .map((line, i) => {
      let kept = line;
      if (i > 0) kept = kept.replace(/^\s+/, '');
      if (i < lines.length - 1) kept = kept.replace(/\s+$/, '');
      return kept;
    })
    .filter((line) => line.length > 0)
    .join(' ');
}

/** Props whose value is words: a title, a label, a message, a description, and the like. */
const WORD_PROP = /^(?:title|label|subtitle|message|description|hint|heading|caption|text|eyebrow|badge|helperText|errorText)$|(?:Title|Label|Subtitle|Message|Description|Heading|Caption|Text)$/;
const NOT_WORDS = /^(?:accessibility|aria|testID|placeholder|nativeID|textContentType|textBreakStrategy|textAlign|className|style)/;
/** Components whose `name` is words, not an icon's: a wizard names itself. */
const NAMED = new Set(['WizardHeader']);
/** Keys whose value is words. Not `hint`: the wizards pass it as a placeholder. */
const WORD_KEY = /^(?:label|title|text|subtitle|heading|description|message|caption|eyebrow)$/;
/** Props and keys a screen reader says. They are words a member hears, so the same rules hold. */
const SPOKEN = /^(?:accessibilityLabel|accessibilityHint|aria-label)$/;

/** True when `where`, as `drawnTextsIn` writes it, names what a screen reader says. */
export function isSpoken(where: string): boolean {
  return SPOKEN.test((where.split(' ').pop() ?? '').replace(/['":]/g, ''));
}

/** Every text a file draws, with the ways it can be drawn. */
export function drawnTextsIn(source: string, fileName = 'file.tsx'): DrawnText[] {
  const sf = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
  const found: DrawnText[] = [];
  const add = (node: Node, texts: string[], where: string) => {
    const clean = [...new Set(texts.map((text) => text.replace(/\n/g, ' · ').replace(/\s+/g, ' ').trim()))].filter((text) =>
      /[A-Za-z]{2}/.test(text)
    );
    if (clean.length) found.push({ line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, texts: clean, where });
  };
  const visit = (node: Node) => {
    if (ts.isJsxElement(node)) {
      const className = node.openingElement.attributes.properties.find(
        (prop) => ts.isJsxAttribute(prop) && prop.name.getText(sf) === 'className'
      );
      const capitals = className !== undefined && /\buppercase\b/.test(className.getText(sf));
      const parts: string[][] = [];
      let words = false;
      for (const child of node.children) {
        if (ts.isJsxText(child)) {
          const text = jsxText(child.text);
          if (/[A-Za-z]/.test(text)) words = true;
          parts.push([text]);
        } else if (ts.isJsxExpression(child)) {
          const options = child.expression ? variantsOf(child.expression, sf) : [''];
          if (options.some((option) => /[A-Za-z]{2}/.test(option) && !/^(?:xxx|nnn|kkk)$/.test(option))) words = true;
          parts.push(options);
        } else {
          parts.push([' xxx ']);
        }
      }
      if (words && !capitals) add(node, product(parts), `<${node.openingElement.tagName.getText(sf)}>`);
    }
    if (ts.isJsxAttribute(node) && node.initializer) {
      const prop = node.name.getText(sf);
      const tag = node.parent.parent.tagName.getText(sf);
      const words = (WORD_PROP.test(prop) && !NOT_WORDS.test(prop)) || SPOKEN.test(prop) || (prop === 'name' && NAMED.has(tag));
      if (words) {
        const init = node.initializer;
        const texts = ts.isStringLiteral(init)
          ? [init.text]
          : ts.isJsxExpression(init) && init.expression
            ? variantsOf(init.expression, sf)
            : [];
        add(node, texts, `${tag} ${prop}`);
      }
    }
    const key = ts.isPropertyAssignment(node) ? node.name.getText(sf).replace(/['"]/g, '') : '';
    if (ts.isPropertyAssignment(node) && (WORD_KEY.test(key) || SPOKEN.test(key))) {
      add(node, variantsOf(node.initializer, sf), `${node.name.getText(sf)}:`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/**
 * "nnn days" drawn where "nnn day" never is: a count with a plural and no singular.
 *
 * One word may stand between them: "nnn upcoming events" is "1 upcoming events".
 * The singular may be spelled out ("One more automation is available"), and the
 * word after a counted noun may be a verb that agrees with it: "nnn place stays"
 * beside "nnn places stay" is a pair, not a plural.
 */
export function pluralsWithoutSingular(texts: string[]): string[] {
  const found: string[] = [];
  const drawn = (words: string) => texts.some((other) => new RegExp(`\\b${words}\\b`).test(other));
  const pluralsOf = (word: string) => (/y$/.test(word) ? [word.replace(/y$/, 'ies')] : [`${word}s`, `${word}es`]);
  for (const text of texts) {
    // Two flat patterns, not one with an optional word: the security lint reads a nested quantifier as unsafe.
    const counted = [
      ...[...text.matchAll(/\bnnn ([a-z]{2,}s)\b/g)].map((match) => ['', match[1]]),
      ...[...text.matchAll(/\bnnn ([a-z]+) ([a-z]{2,}s)\b/g)].map((match) => [match[1], match[2]]),
    ];
    for (const [between, plural] of counted) {
      if (/(?:ss|us|is|ous)$/.test(plural) || ['this', 'has', 'was', 'its', 'yes', 'plus', 'less', 'news', 'status'].includes(plural)) {
        continue;
      }
      const singular = plural.replace(/ies$/, 'y').replace(/(ch|sh|x)es$/, '$1').replace(/s$/, '');
      const lead = between ? `${between} ` : '';
      if (drawn(`(?:nnn|[Oo]ne) ${lead}${singular}`)) continue;
      if (between && pluralsOf(between).some((form) => drawn(`nnn ${form}`))) continue;
      found.push(lead + plural);
    }
  }
  return [...new Set(found)];
}

/** Where a place is written as parts joined by hand: `${a.areaName}, ${a.cityName}` reads ", , Rose Hill". */
export function placeJoinsIn(source: string, fileName = 'file.tsx'): number[] {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const PLACE = /(?:address\w*|area\w*|city\w*|region\w*|neighbo\w*|country\w*|town\w*|street\w*|postcode|district\w*|locality)$/i;
  const lines: number[] = [];
  const visit = (node: Node) => {
    if (ts.isTemplateExpression(node)) {
      const spans = node.templateSpans;
      for (let i = 0; i + 1 < spans.length; i++) {
        if (
          /^\s*[,·]\s*$/.test(spans[i].literal.text) &&
          PLACE.test(spans[i].expression.getText(sf)) &&
          PLACE.test(spans[i + 1].expression.getText(sf))
        ) {
          lines.push(sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1);
          break;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return lines;
}
