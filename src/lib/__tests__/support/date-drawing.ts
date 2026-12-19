/**
 * Where a file draws a date itself, rather than through `lib/domain/date-words.ts`
 * (owner, 18 Dec 2026). Read from the syntax tree, so it runs over every file in a
 * second:
 *
 * - `toLocaleDateString(` and `toLocaleTimeString(`, which only ever draw a date;
 * - `new Date(…).toLocaleString(`, a Date drawn whole. A Date held in a variable
 *   reads like a number to the syntax, so the type-checked sweep found those;
 * - an `Intl.DateTimeFormat` that draws: in the phone's locale (`undefined`, or
 *   none), or with a weekday, a month in words, or a date or time style. Reading a
 *   zone's parts with a fixed locale and numbers is arithmetic, and is left alone,
 *   as is reading the phone's zone from `resolvedOptions()`;
 * - a table of month or weekday names written out by hand. A table of the
 *   platform's own keys is not one: `OperatingDay` carries `PublicHoliday`;
 * - a relative time written out by hand: a template that counts and then says
 *   "ago" (`${hours}h ago`, `${days} ${countNoun(days, 'day')} ago`). Eight such
 *   helpers outlived the first sweep, which looked only for the platform drawing.
 */
import * as ts from 'typescript';

export interface DateDrawing {
  line: number;
  what: string;
}

const DRAWING_OPTION = /^(?:dateStyle|timeStyle|weekday|era|dayPeriod|timeZoneName)$/;
const MONTH_IN_WORDS = /^['"](?:short|long|narrow)['"]$/;
const MONTHS = /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/;
const WEEKDAYS = /^(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)/;
/** What follows a count in a hand-written relative time: "h ago", " months ago", " ago". */
const COUNTED_AGO = /^\s*[a-z]{0,7}\s*ago\b/i;

function isNewDate(node: ts.Expression): boolean {
  let at = node;
  while (ts.isParenthesizedExpression(at)) at = at.expression;
  return ts.isNewExpression(at) && ts.isIdentifier(at.expression) && at.expression.text === 'Date';
}

function intlDraws(node: ts.NewExpression | ts.CallExpression, sf: ts.SourceFile): boolean {
  const { parent } = node;
  if (ts.isPropertyAccessExpression(parent) && parent.name.text === 'resolvedOptions') return false;
  const [locale, options] = node.arguments ?? [];
  if (!locale || !ts.isStringLiteral(locale)) return true;
  if (!options || !ts.isObjectLiteralExpression(options)) return false;
  return options.properties.some((property) => {
    if (!ts.isPropertyAssignment(property)) return false;
    const key = property.name.getText(sf);
    return DRAWING_OPTION.test(key) || (key === 'month' && MONTH_IN_WORDS.test(property.initializer.getText(sf)));
  });
}

function isNameTable(node: ts.ArrayLiteralExpression): boolean {
  if (node.elements.length < 7 || !node.elements.every(ts.isStringLiteral)) return false;
  const words = node.elements.map((element) => (element as ts.StringLiteral).text);
  const allOf = (pattern: RegExp, count: number) =>
    words.every((word) => pattern.test(word)) && new Set(words.map((word) => word.slice(0, 3))).size === count;
  return allOf(MONTHS, 12) || allOf(WEEKDAYS, 7);
}

export function dateDrawingIn(source: string, fileName = 'file.tsx'): DateDrawing[] {
  const kind = fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, kind);
  const found: DateDrawing[] = [];
  const add = (node: ts.Node, what: string) =>
    found.push({ line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, what });

  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const method = node.expression.name.text;
      if (method === 'toLocaleDateString' || method === 'toLocaleTimeString') add(node, method);
      else if (method === 'toLocaleString' && isNewDate(node.expression.expression)) add(node, 'new Date(…).toLocaleString');
    }
    if (
      (ts.isNewExpression(node) || ts.isCallExpression(node)) &&
      node.expression.getText(sf) === 'Intl.DateTimeFormat' &&
      intlDraws(node, sf)
    ) {
      add(node, 'Intl.DateTimeFormat');
    }
    if (ts.isArrayLiteralExpression(node) && isNameTable(node)) add(node, 'a table of month or weekday names');
    if (ts.isTemplateExpression(node) && node.templateSpans.some((span) => COUNTED_AGO.test(span.literal.text))) {
      add(node, 'a relative time written by hand');
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}
