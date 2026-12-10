/**
 * Icons are drawn by `Icon`, not by emoji or text glyphs — visual audit, Wave 2c.
 *
 * The audit counted 819 emoji standing in for icons beside 652 Ionicons
 * (VI-010), emoji used as controls — a ⬜ checkbox, a 🎛 filter button, 📎 and
 * 🎤 in the composer (VI-084) — and text glyphs such as ✓ that took the
 * platform's default black and vanished in dark mode (VI-092). An emoji draws in
 * the font's own colours, so it cannot take a tone, cannot follow the colour
 * scheme, changes between Android versions and grows with the text beside it.
 * At the start of Wave 2c there were 921 emoji and 126 glyph icons in 205 files,
 * a fifth of them in data: category, badge and reaction maps that the screens
 * printed inside a `Text`.
 *
 * Every one now draws through `Icon`, or is gone where it only decorated a
 * sentence. This fails on an emoji or a glyph icon anywhere in `src/` outside
 * tests, except:
 *   - country flags (two regional-indicator letters): no icon set has them, and
 *     a flag is the country's own mark rather than a picture of an idea;
 *   - ©, ® and ™, which are text;
 *   - the files in `ALLOWED`, each with its reason.
 *
 * Wave 2d moved the 595 raw `<Ionicons>` left after 2c onto `Icon` as well. They
 * came in 24 sizes from 6 to 48 px (VI-027) and in colours taken from palettes
 * that do not follow dark mode; 58 were amber, which is reserved (OD-2). So,
 * further:
 *   - nothing but `Icon` imports `@expo/vector-icons`, which leaves `Icon`'s five
 *     sizes and its tones as the only way to draw one;
 *   - an icon is never amber, outside the brand moments in `AMBER_ICONS`;
 *   - something pressable whose only content is an icon says what it does,
 *     because `Icon` is hidden from screen readers unless it is labelled.
 */
import { blankComments } from '@/lib/__tests__/support/source-text';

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

/**
 * One emoji or glyph icon: a flag (two regional indicators, let through below), a
 * pictograph with any variation selector, keycap, skin tone or ZWJ sequence, or
 * one of the text glyphs that stood in for icons.
 */
const ICON_CHARACTER =
  /\p{RI}\p{RI}|\p{Extended_Pictographic}(?:️|⃣|\p{EMod}|‍\p{Extended_Pictographic}️?)*|[✓✔✕✖✗✘★☆▼▲▾▴▸◂↗]/gu;

const FLAG = /^\p{RI}\p{RI}$/u;
const TEXT_SYMBOLS = new Set(['©', '®', '™']);

/** Files that may hold emoji, and why. Each must still hold some, or the entry is stale. */
const ALLOWED: Record<string, string> = {
  'lib/platform/served-icon.ts':
    'Older catalogue rows still carry an emoji where newer ones name an icon; the map from those emoji to icon names has to spell them.',
  'store/location.ts': 'The 🌍 that fills the flag slot for a place with no country flag, beside the flags themselves.',
};

interface Source {
  name: string;
  code: string;
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks', '__mocks__'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.(tsx?|jsx?)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name) ? [full] : [];
  });
}

const FILES: Source[] = sourceFiles(SRC).map((file) => ({
  name: path.relative(SRC, file).split(path.sep).join('/'),
  code: blankComments(fs.readFileSync(file, 'utf8')),
}));

/** `file:line character` for every emoji or glyph icon in code, flags and text symbols aside. */
function iconCharacters(files: Source[]): string[] {
  return files.flatMap(({ name, code }) =>
    code.split('\n').flatMap((line, index) =>
      [...line.matchAll(ICON_CHARACTER)]
        .map((match) => match[0])
        .filter((found) => !FLAG.test(found) && !TEXT_SYMBOLS.has(found.replace(/️/g, '')))
        .map((found) => `${name}:${index + 1} ${found}`),
    ),
  );
}

/** A Text whose whole content is one arrow or menu glyph, written plainly or as a `{'…'}` string. */
const GLYPH_ONLY_TEXT = /<Text\b[^>]*>\s*(?:\{\s*['"])?([›‹←→↑↓⋮⋯])(?:['"]\s*\})?\s*<\/Text>/g;

function glyphOnlyTexts(files: Source[]): string[] {
  return files.flatMap(({ name, code }) =>
    [...code.matchAll(GLYPH_ONLY_TEXT)].map(
      (match) => `${name}:${code.slice(0, match.index).split('\n').length} ${match[1]}`,
    ),
  );
}

const lineAt = (code: string, index: number) => code.slice(0, index).split('\n').length;

/** The one file that may draw Ionicons: everything else goes through it. */
const DRAWS_IONICONS = 'components/Icon.tsx';
const VECTOR_ICONS = /(?:\bfrom|\brequire\(|\bimport\()\s*['"]@expo\/vector-icons[/'"]/g;

function vectorIconImports(files: Source[]): string[] {
  return files.flatMap(({ name, code }) =>
    name === DRAWS_IONICONS ? [] : [...code.matchAll(VECTOR_ICONS)].map((match) => `${name}:${lineAt(code, match.index)}`),
  );
}

/**
 * Amber icons that are one of amber's reserved uses (OD-2): the one primary
 * action, the active navigation item, a brand moment or progress. Each must
 * still hold an amber icon, or the entry is stale.
 */
const AMBER_ICONS: Record<string, string> = {};

/** Each `<Icon …>` opening tag, read to the `>` that closes it, past `=>` and strings. */
function iconTags(code: string): { line: number; tag: string }[] {
  return [...code.matchAll(/<Icon\b/g)].map((match) => {
    let depth = 0;
    let quote = '';
    let end = match.index + 5;
    for (; end < code.length; end++) {
      const c = code[end];
      if (quote) {
        if (c === quote && code[end - 1] !== '\\') quote = '';
      } else if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    return { line: lineAt(code, match.index), tag: code.slice(match.index, end + 1) };
  });
}

const AMBER_TONE = /\btone=(?:["']brand["']|\{[^}]*["']brand["'])/;
const AMBER_COLOUR = /\bcolor=\{[^}]*(?:\bprimary(?:Palette)?\s*\[|\btext\.brand\b|#F59300)/i;

function amberIcons(files: Source[]): string[] {
  return files.flatMap(({ name, code }) =>
    iconTags(code)
      .filter(({ tag }) => AMBER_TONE.test(tag) || AMBER_COLOUR.test(tag))
      .map(({ line }) => `${name}:${line}`),
  );
}

const PRESSABLES = new Set(['TouchableOpacity', 'Pressable', 'TouchableHighlight', 'TouchableWithoutFeedback']);

/** `file:line` of each pressable whose only content is an `Icon` (or a choice of two) and that has no label. */
function unlabelledIconControls(files: Source[]): string[] {
  return files.flatMap(({ name, code }) => {
    if (!name.endsWith('.tsx') || !code.includes('<Icon')) return [];
    const sf = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const isIcon = (node: import('typescript').Node): boolean => {
      if (ts.isParenthesizedExpression(node)) return isIcon(node.expression);
      if (ts.isJsxExpression(node)) return node.expression ? isIcon(node.expression) : false;
      if (ts.isConditionalExpression(node)) return isIcon(node.whenTrue) && isIcon(node.whenFalse);
      return ts.isJsxSelfClosingElement(node) && node.tagName.getText(sf) === 'Icon';
    };
    const found: string[] = [];
    const visit = (node: import('typescript').Node) => {
      if (ts.isJsxElement(node) && PRESSABLES.has(node.openingElement.tagName.getText(sf))) {
        const labelled = node.openingElement.attributes.properties.some(
          (prop) => ts.isJsxSpreadAttribute(prop) || ['accessibilityLabel', 'aria-label'].includes(prop.name.getText(sf)),
        );
        const content = node.children.filter((child) => !(ts.isJsxText(child) && !child.text.trim()));
        if (!labelled && content.length === 1 && isIcon(content[0])) found.push(`${name}:${lineAt(code, node.getStart(sf))}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
    return found;
  });
}

describe('icons', () => {
  it('are drawn by Icon: no emoji or glyph icon in the app, outside the allowed files', () => {
    const offenders = iconCharacters(FILES.filter(({ name }) => !(name in ALLOWED)));
    expect(offenders).toEqual([]);
  });

  it('read the whole app, and each allowed file still needs its exception', () => {
    expect(FILES.length).toBeGreaterThan(900);
    const stale = Object.keys(ALLOWED).filter((name) => {
      const file = FILES.find((source) => source.name === name);
      return !file || iconCharacters([file]).length === 0;
    });
    expect(stale).toEqual([]);
  });

  // A guard that finds nothing passes. These show what it catches and what it lets through.
  it('catches emoji and glyph icons in each form, and lets flags and text through', () => {
    const caught = (code: string) => iconCharacters([{ name: 'sample.tsx', code }]);

    expect(caught("<Text>📍 Port Louis</Text>")).toEqual(['sample.tsx:1 📍']);
    expect(caught("const done = '✅';")).toEqual(['sample.tsx:1 ✅']);
    expect(caught("title: '⚠️ Check this'")).toEqual(['sample.tsx:1 ⚠️']);
    expect(caught("<Text>👨‍👩‍👧</Text>")).toEqual(['sample.tsx:1 👨‍👩‍👧']);
    expect(caught("{open ? '▲' : '▼'}")).toEqual(['sample.tsx:1 ▲', 'sample.tsx:1 ▼']);
    expect(caught("<Text>✓ Verified</Text>\n<Text>✕</Text>\n'★★★☆☆'")).toHaveLength(7);

    expect(caught("label: 'Mauritius 🇲🇺'")).toEqual([]);
    expect(caught("attribution: 'Map data © Google'")).toEqual([]);
    expect(caught("`${town} · ${distance}`\n'• Bullet'\n'Open →'")).toEqual([]);
  });

  // Arrows and ellipses are text inside a sentence ("Open →", "View profile ›"),
  // so the character alone cannot be the rule. A Text that holds nothing else is
  // an icon: a row's ›, a back ←, a ⋮ menu. 37 of them became Icons in Wave 2c.
  it('has no Text that holds only an arrow or a menu glyph', () => {
    expect(glyphOnlyTexts(FILES)).toEqual([]);
  });

  it('tells a glyph-only Text from an arrow in a sentence', () => {
    const found = (code: string) => glyphOnlyTexts([{ name: 'sample.tsx', code }]);
    expect(found('<Text className="text-content-faint">›</Text>')).toEqual(['sample.tsx:1 ›']);
    expect(found('<Text className="text-xl">\n  {"←"}\n</Text>')).toEqual(['sample.tsx:1 ←']);
    expect(found("<Text>{'⋮'}</Text>")).toEqual(['sample.tsx:1 ⋮']);
    expect(found('<Text className="font-bold">How it is doing ›</Text>')).toEqual([]);
    expect(found('<Text>Open →</Text>')).toEqual([]);
  });

  it('ignores emoji in comments, which nobody sees', () => {
    const code = blankComments("// 📍 was the old pin\nconst pin = 'location-outline'; /* ✅ */");
    expect(iconCharacters([{ name: 'sample.tsx', code }])).toEqual([]);
  });
});

describe('Ionicons', () => {
  it('are drawn only by Icon, so every icon takes one of its five sizes and a tone', () => {
    expect(vectorIconImports(FILES)).toEqual([]);
    expect(FILES.some(({ name, code }) => name === DRAWS_IONICONS && vectorIconImports([{ name: 'other.tsx', code }]).length === 1)).toBe(true);
  });

  it('catches the vector-icons package however it is reached', () => {
    const found = (code: string) => vectorIconImports([{ name: 'sample.tsx', code }]);
    expect(found("import { Ionicons } from '@expo/vector-icons';")).toEqual(['sample.tsx:1']);
    expect(found("import Ionicons from '@expo/vector-icons/Ionicons';")).toEqual(['sample.tsx:1']);
    expect(found("\nconst { MaterialIcons } = require('@expo/vector-icons');")).toEqual(['sample.tsx:2']);
    expect(found("import type { ComponentProps } from 'react';\nimport { Icon } from '@/components/Icon';")).toEqual([]);
  });

  it('are never amber outside a brand moment, and each allowed file still needs its exception', () => {
    expect(amberIcons(FILES.filter(({ name }) => !(name in AMBER_ICONS)))).toEqual([]);
    const stale = Object.keys(AMBER_ICONS).filter((name) => {
      const file = FILES.find((source) => source.name === name);
      return !file || amberIcons([file]).length === 0;
    });
    expect(stale).toEqual([]);
  });

  it('tells an amber icon from a neutral one, across lines and arrow functions', () => {
    const found = (code: string) => amberIcons([{ name: 'sample.tsx', code }]);
    expect(found('<Icon name="star" size="xs" tone="brand" />')).toEqual(['sample.tsx:1']);
    expect(found("<Icon\n  name={open ? 'a' : 'b'}\n  tone={active ? 'brand' : 'muted'}\n/>")).toEqual(['sample.tsx:1']);
    expect(found('<Icon name="flash" color={tokens.color.primary[500]} />')).toEqual(['sample.tsx:1']);
    expect(found("<Icon name=\"x\" style={{ opacity: f(() => 1) }} color={palettes.primary[600]} />")).toEqual(['sample.tsx:1']);
    expect(found('<Icon name="star" size="xs" tone="primary" />\n<IconButton icon="add" variant="primary" label="Add" />')).toEqual([]);
    expect(found('<Icon name="cash" tone="money" />\n<Icon name="pin" color={fixedColours.white} />')).toEqual([]);
  });

  it('say what they do when they are the whole of something pressable', () => {
    expect(unlabelledIconControls(FILES)).toEqual([]);
  });

  it('tells an unlabelled icon-only control from a labelled one or one with words', () => {
    const found = (code: string) => unlabelledIconControls([{ name: 'sample.tsx', code }]);
    expect(found('<Pressable onPress={close}>\n  <Icon name="close" size="md" />\n</Pressable>')).toEqual(['sample.tsx:1']);
    expect(found("<TouchableOpacity onPress={toggle}>{saved ? <Icon name=\"heart\" /> : <Icon name=\"heart-outline\" />}</TouchableOpacity>")).toEqual(['sample.tsx:1']);
    expect(found('<Pressable onPress={close} accessibilityLabel="Close"><Icon name="close" /></Pressable>')).toEqual([]);
    expect(found('<Pressable onPress={open}><Icon name="add" /><Text>Add</Text></Pressable>')).toEqual([]);
    expect(found('<Pressable {...rest}><Icon name="close" /></Pressable>')).toEqual([]);
  });
});
