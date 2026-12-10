/**
 * Text fields are drawn by `Input` — visual audit, Wave 2e.
 *
 * The audit counted 171 raw `TextInput`s in 97 files beside 108 uses of the
 * shared `Input` in 22 (VI-024). They came as a pill with an icon and a border,
 * a pill with neither, a 20 px filled box and a borderless one, with their
 * placeholders in four greys, two of them under 3:1. Only the shared field
 * drew a focus state, a 1 px amber edge at 1.98:1 (VI-082); the sign-in fields
 * drew none (VI-007), and no field looked disabled when it was.
 *
 * Every field now draws through `Input` (`SearchBar` is its search variant),
 * which decides focus, error, disabled, shape and type once. So this fails on:
 *   - a `TextInput` drawn anywhere but `components/Input.tsx`, outside the files
 *     in `ALLOWED`, each with its reason, which must still draw one;
 *   - an `Input` whose `className` does more than place it. A colour, an edge,
 *     a radius, a height, padding or type there would redraw the field screen
 *     by screen again;
 *   - a focus edge under 3:1, in either scheme, against the edge it replaces
 *     or a surface a field sits on.
 */
import { schemeColours } from '@/design-system/tokens';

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
const PRIMITIVE = 'components/Input.tsx';

/** Files that may draw a `TextInput` of their own, and why. Each must still draw one, or the entry is stale. */
const ALLOWED: Record<string, string> = {
  'app/(auth)/otp.tsx':
    'One box per digit of the code, each its own field so a digit can be typed, deleted and pasted where it belongs: a code entry, not a text field. Its boxes take `focus` and `line` like every field.',
};

/** What `className` on an `Input` may say: where the field sits, never how it looks. */
const LAYOUT = /^-?(?:m[trblxyse]?-|flex-1$|flex-none$|flex-\[|grow|shrink|basis-|self-|order-|w-|min-w-|max-w-|absolute$|relative$|(?:top|left|right|bottom|inset|start|end)-|z-)/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks', '__mocks__'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.d\.ts$/.test(entry.name) ? [full] : [];
  });
}

interface Site {
  file: string;
  line: number;
  detail: string;
}

const textInputs: Site[] = [];
const inputClasses: Site[] = [];

for (const full of sourceFiles(SRC)) {
  const file = path.relative(SRC, full).split(path.sep).join('/');
  const code = fs.readFileSync(full, 'utf8');
  if (!/\bTextInput\b|<Input\b/.test(code)) continue;
  const source = ts.createSourceFile(full, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  // The names this file binds to react-native's TextInput and to the shared Input.
  const textInputNames = new Set<string>();
  const inputNames = new Set<string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const from = statement.moduleSpecifier.text;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      const imported = (element.propertyName ?? element.name).text;
      if (from === 'react-native' && imported === 'TextInput') textInputNames.add(element.name.text);
      if (/(^|\/)Input$/.test(from) && imported === 'Input') inputNames.add(element.name.text);
    }
  }

  const lineOf = (node: import('typescript').Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const visit = (node: import('typescript').Node) => {
    const opening = ts.isJsxSelfClosingElement(node) ? node : ts.isJsxElement(node) ? node.openingElement : null;
    if (opening) {
      const tag = opening.tagName.getText();
      if (textInputNames.has(tag)) textInputs.push({ file, line: lineOf(opening), detail: tag });
      if (inputNames.has(tag)) {
        for (const attribute of opening.attributes.properties) {
          if (!ts.isJsxAttribute(attribute) || attribute.name.getText() !== 'className' || !attribute.initializer) continue;
          // Every literal the value can produce, conditional or not.
          const words: string[] = [];
          const collect = (part: import('typescript').Node) => {
            if (ts.isStringLiteral(part) || ts.isNoSubstitutionTemplateLiteral(part)) words.push(...part.text.split(/\s+/));
            else if (ts.isTemplateExpression(part)) {
              words.push(...part.head.text.split(/\s+/));
              part.templateSpans.forEach((span) => {
                collect(span.expression);
                words.push(...span.literal.text.split(/\s+/));
              });
              return;
            }
            ts.forEachChild(part, collect);
          };
          collect(attribute.initializer);
          for (const word of words.filter(Boolean)) {
            if (!LAYOUT.test(word)) inputClasses.push({ file, line: lineOf(attribute), detail: word });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

const describeSites = (sites: Site[]) => sites.map((site) => `${site.file}:${site.line} ${site.detail}`);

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

describe('text fields are drawn by Input', () => {
  it('no file but Input draws a TextInput', () => {
    const outside = textInputs.filter((site) => site.file !== PRIMITIVE && !(site.file in ALLOWED));

    expect(describeSites(outside)).toEqual([]);
  });

  it('every allowance still has a TextInput to allow', () => {
    const stale = Object.keys(ALLOWED).filter((file) => !textInputs.some((site) => site.file === file));

    expect(stale).toEqual([]);
  });

  it('Input draws the text field itself', () => {
    // A guard that finds nothing passes; this one has to find the field it guards.
    expect(textInputs.filter((site) => site.file === PRIMITIVE)).toHaveLength(1);
  });

  it('an Input’s className only places it', () => {
    expect(describeSites(inputClasses)).toEqual([]);
  });

  it.each(['light', 'dark'] as const)('the %s focus edge reads at 3:1 or more', (scheme) => {
    const colours = schemeColours[scheme];
    const against = {
      'the resting edge': colours.line,
      'the page': colours['surface-background'],
      'a card': colours['surface-card'],
      'a muted surface': colours['surface-muted'],
    };

    const weak = Object.entries(against)
      .map(([where, colour]) => ({ where, ratio: Number(contrast(colours.focus, colour).toFixed(2)) }))
      .filter(({ ratio }) => ratio < 3);

    expect(weak).toEqual([]);
  });
});
