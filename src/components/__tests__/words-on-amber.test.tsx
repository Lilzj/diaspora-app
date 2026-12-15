/**
 * Words on amber are near-black (visual audit, Wave 4a: VI-004, VI-079; OD-1).
 *
 * White on brand amber is 2.32:1, under the 4.5:1 any words need. Every label on
 * an amber fill is near-black, `on-primary`, 8.14:1 (OD-1). Wave 2a moved every
 * button there. What was left drew white or grey on amber by hand:
 *
 * - the member's own chat bubble: its message, its time, "edited", a voice note's
 *   length, a file's size and "This message was deleted", in white at 60–100 %;
 * - the read ticks on it, teal on amber (2.2:1), told from "delivered" by colour
 *   alone;
 * - the quote above an own reply, translucent white words on the page itself,
 *   unreadable in light mode;
 * - the appeals timeline's step numbers (faint grey on amber, white on light
 *   amber) and Promote's numbered steps (white on amber).
 *
 * This reads every element the app fills with opaque amber, however a file writes
 * the fill, and fails on white words or marks inside it, following a colour
 * through the constants a file names it by.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemeProvider, palettes, schemeColours } from '@/design-system';
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { withoutComments } from '@/lib/__tests__/support/source-text';
import { contrast, over } from '@/lib/__tests__/support/contrast';
import type { Message } from '@/types/conversation';

import { MessageBubble } from '../conversation/MessageBubble';
import { ReadReceipt } from '../conversation/ReadReceipt';
import { ReplyBubble } from '../conversation/ReplyBubble';
import { OWN_BUBBLE_ALPHA, ownBubbleInk } from '../conversation/own-bubble-ink';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const ts = require('typescript') as typeof import('typescript');
const fs = require('fs') as { readFileSync: (p: string, enc: string) => string };
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

const SRC = path.join(process.cwd(), 'src');
const AMBER = palettes.primary[500];

// ─────────────────────────────────────────────────────────────────────────────
// The reader
// ─────────────────────────────────────────────────────────────────────────────

/** An opaque amber fill's colour, as a class or a palette or token step. A tint (`/40`) is not a fill. */
const AMBER_CLASS = /\bbg-primary-(?:300|400|500|600|700)\b(?!\/)/;
const AMBER_VALUE = /\bprimary\[(?:300|400|500|600|700)\]/;

/**
 * A style value, read across a call's commas and brackets: `primary[500]` keeps its
 * `]`, and `mine ? 'rgba(255,255,255,0.7)' : grey` its commas. Stopping at either was
 * how `amber-fills` missed the received voice note's amber play button.
 */
const VALUE = String.raw`(?:[^,}(\[]|\([^)]*\)|\[[^\]]*\])+`;

/** White, however a file writes it. */
const WHITE = /\btext-white\b|fixedColours\.white|#fff(?:fff)?\b|['"]white['"]|rgba\(\s*255\s*,\s*255\s*,\s*255/i;

interface Finding {
  /** `file:line Tag` of the white words or mark. */
  site: string;
  /** The attribute text that coloured it, for the exceptions below. */
  colour: string;
}

/**
 * Every amber fill in one file, and the white inside each.
 *
 * A fill is a JSX element whose `className` names an amber `bg-…` class, or whose
 * `style` sets `backgroundColor` to an amber step, directly or through a constant
 * the file declares (`const bgColor = isCurrentUser ? palettes.primary[500] : …`).
 * Inside it, an element's colour is its `text-…` classes, its style's `color`, its
 * `color` and `tintColor` props, followed through constants the same way.
 */
function whiteOnAmber(source: string, file: string): { fills: number; findings: Finding[] } {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  // What each constant is set to, by name. Two functions in one file may share a
  // name; either value counts, which can only make the check stricter.
  const constants = new Map<string, string[]>();
  const collect = (node: import('typescript').Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      constants.set(node.name.text, [...(constants.get(node.name.text) ?? []), node.initializer.getText(sf)]);
    }
    ts.forEachChild(node, collect);
  };
  collect(sf);

  /** `text` with every constant it names written out, two levels deep. */
  const resolve = (text: string, depth = 2): string => {
    if (depth === 0) return text;
    const named = (text.match(/[A-Za-z_$][\w$]*/g) ?? []).filter((word) => constants.has(word));
    return [text, ...new Set(named)].map((word, index) => (index === 0 ? word : resolve(constants.get(word)!.join(' '), depth - 1))).join(' ');
  };

  const attribute = (element: import('typescript').JsxOpeningLikeElement, name: string) => {
    const found = element.attributes.properties.find(
      (property) => ts.isJsxAttribute(property) && property.name.getText(sf) === name
    ) as import('typescript').JsxAttribute | undefined;
    return found?.initializer ? found.initializer.getText(sf) : '';
  };

  const isAmberFill = (element: import('typescript').JsxOpeningLikeElement) => {
    if (AMBER_CLASS.test(attribute(element, 'className'))) return true;
    const style = attribute(element, 'style');
    const backgrounds = [...style.matchAll(new RegExp(`backgroundColor:\\s*(${VALUE})`, 'g'))].map((match) => resolve(match[1]));
    return backgrounds.some((background) => AMBER_VALUE.test(background) || /palettes\.primary\b/.test(background));
  };

  const colourOf = (element: import('typescript').JsxOpeningLikeElement) => {
    const style = attribute(element, 'style');
    const colours = [...style.matchAll(new RegExp(`(?<![A-Za-z])color:\\s*(${VALUE})`, 'g'))].map((match) => match[1]);
    const classes = (attribute(element, 'className').match(/\btext-[\w-]+/g) ?? []).join(' ');
    return [classes, ...colours, attribute(element, 'color'), attribute(element, 'tintColor')].filter(Boolean).join(' ');
  };

  const opening = (node: import('typescript').Node) =>
    ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;

  let fills = 0;
  const findings: Finding[] = [];
  const inside = (node: import('typescript').Node, onEach: (element: import('typescript').JsxOpeningLikeElement) => void) => {
    ts.forEachChild(node, (child) => {
      const element = opening(child);
      if (element) onEach(element);
      inside(child, onEach);
    });
  };
  const visit = (node: import('typescript').Node) => {
    const element = opening(node);
    if (element && isAmberFill(element)) {
      fills += 1;
      if (ts.isJsxElement(node)) {
        inside(node, (child) => {
          const colour = colourOf(child);
          if (colour && WHITE.test(resolve(colour))) {
            const line = sf.getLineAndCharacterOfPosition(child.getStart(sf)).line + 1;
            findings.push({ site: `${file}:${line} ${child.tagName.getText(sf)}`, colour });
          }
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return { fills, findings };
}

/** White on an amber element that is not on the amber, and why. Each must still be found. */
const EXCEPTIONS: { file: string; colour: string; reason: string }[] = [
  {
    file: 'components/financial/PaymentReview.tsx',
    colour: 'foreground',
    reason: "the pay button's white is for its destructive red fill; on amber its words are on-primary",
  },
];

const FILES = filesUnder(SRC)
  .filter((file) => file.endsWith('.tsx'))
  .map((file) => ({ file: path.relative(SRC, file).replace(/\\/g, '/'), text: fs.readFileSync(file, 'utf8') }));

const READ = FILES.map(({ file, text }) => ({ file, ...whiteOnAmber(withoutComments(text), file) }));
const excepted = (file: string, finding: Finding) =>
  EXCEPTIONS.some((entry) => entry.file === file && finding.colour.includes(entry.colour));

// ─────────────────────────────────────────────────────────────────────────────

describe('the colours', () => {
  it.each(['light', 'dark'] as const)('make near-black readable on amber in the %s scheme', (scheme) => {
    const onPrimary = schemeColours[scheme]['on-primary'];
    expect(contrast(onPrimary, AMBER)).toBeGreaterThanOrEqual(4.5);
    // The appeals timeline's finished steps are light amber.
    expect(contrast(onPrimary, palettes.primary[300])).toBeGreaterThanOrEqual(4.5);

    const ink = ownBubbleInk(onPrimary);
    // The bubble's quieter words, and its marks, which need 3:1.
    expect(contrast(over(ink.quiet, AMBER), AMBER)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(over(ink.mark, AMBER), AMBER)).toBeGreaterThanOrEqual(3);
    expect(OWN_BUBBLE_ALPHA.quiet).toBeLessThan(1);
  });

  it('say why white is out', () => {
    expect(contrast('#FFFFFF', AMBER)).toBeLessThan(2.5);
    // The own bubble's quiet words were white at 70 %: under 2:1.
    expect(contrast(over('#FFFFFFB3', AMBER), AMBER)).toBeLessThan(2);
  });

  it('are what the shared buttons draw on amber', () => {
    expect(withoutComments(fs.readFileSync(path.join(SRC, 'components/Button.tsx'), 'utf8'))).toContain("primary: 'text-on-primary',");
    expect(withoutComments(fs.readFileSync(path.join(SRC, 'components/IconButton.tsx'), 'utf8'))).toMatch(
      /variant === 'primary'\s*\?\s*colours\['on-primary'\]/
    );
  });
});

describe('white on an amber fill', () => {
  it('is found however a file writes it', () => {
    const cases: [string, number][] = [
      ['<View className="bg-primary-500"><Text className="text-white">Go</Text></View>', 1],
      ['<View style={{ backgroundColor: palettes.primary[500] }}><Text style={{ color: fixedColours.white }}>1</Text></View>', 1],
      [
        "const bg = mine ? palettes.primary[500] : x; const fg = mine ? 'rgba(255,255,255,0.7)' : y; " +
          'const A = () => <View style={[{ backgroundColor: bg }, r]}><Icon color={fg} /></View>;',
        1,
      ],
      ['<View className={`h-6 ${on ? "bg-primary-500" : "bg-subtle"}`}><Text className="text-white">2</Text></View>', 1],
      ['<View style={{ backgroundColor: tokens.color.primary[500] }}><Text style={{ color: fixedColours.white }}>1</Text></View>', 1],
      ["<View style={{ backgroundColor: palettes.primary[500] }}><Text style={{ color: mine ? 'rgba(255,255,255,0.7)' : grey, fontSize: 11 }}>9:41</Text></View>", 1],
      // Near-black passes; a tint is not a fill; white elsewhere is not on amber.
      ['<View className="bg-primary-500"><Text className="text-on-primary">Go</Text></View>', 0],
      ['<View className="bg-primary-500/40"><Text className="text-white">x</Text></View>', 0],
      ['<View className="bg-black/60"><Text className="text-white">Cover</Text></View>', 0],
    ];
    for (const [source, count] of cases) {
      expect(whiteOnAmber(source, 'case.tsx').findings).toHaveLength(count);
    }
  });

  it('reads the app’s amber fills', () => {
    // A reader that found no fills would pass the next check.
    expect(FILES.length).toBeGreaterThan(500);
    // 17 on 14 Dec: progress bars and dots, the steps here, the bubble, the pay button.
    expect(READ.reduce((sum, file) => sum + file.fills, 0)).toBeGreaterThanOrEqual(15);
    const files = READ.filter((file) => file.fills > 0).map((file) => file.file);
    expect(files).toEqual(
      expect.arrayContaining([
        'components/conversation/MessageBubble.tsx',
        'app/profile/appeals.tsx',
        'app/monetization/promote.tsx',
        'components/financial/PaymentReview.tsx',
      ])
    );
  });

  it('is nowhere', () => {
    const found = READ.flatMap(({ file, findings }) =>
      findings.filter((finding) => !excepted(file, finding)).map((finding) => `${finding.site}: ${finding.colour}`)
    );
    expect(found).toEqual([]);
  });

  it.each(EXCEPTIONS.map((entry) => [entry.reason, entry] as const))('still has its exception: %s', (_reason, entry) => {
    const file = READ.find((read) => read.file === entry.file);
    expect(file?.findings.some((finding) => finding.colour.includes(entry.colour))).toBe(true);
  });
});

describe('the own chat bubble', () => {
  const ME = 'user-me';
  const message = (extra: Partial<Message> = {}): Message => ({
    messageId: 'm1',
    conversationId: 'c1',
    senderId: ME,
    senderName: 'Me',
    type: 'text',
    text: 'On my way',
    delivery: { status: 'read' },
    createdAt: '2026-12-14T10:00:00.000Z',
    isEdited: true,
    ...extra,
  });

  const onPrimary = schemeColours.light['on-primary'];
  const ink = ownBubbleInk(onPrimary);
  const textColours = () =>
    screen.UNSAFE_queryAllByType(require('react-native').Text).map((node) => StyleSheet.flatten(node.props.style)?.color);

  it('draws its words near-black, its quieter words near-black at 75 %, and nothing white', () => {
    render(
      <ThemeProvider>
        <MessageBubble message={message()} isCurrentUser />
      </ThemeProvider>
    );

    expect(StyleSheet.flatten(screen.getByText('On my way').props.style)?.color).toBe(onPrimary);
    expect(StyleSheet.flatten(screen.getByText('edited').props.style)?.color).toBe(ink.quiet);
    const colours = textColours().filter(Boolean) as string[];
    expect(colours.filter((colour) => WHITE.test(colour))).toEqual([]);
    expect(colours.every((colour) => colour === onPrimary || colour === ink.quiet)).toBe(true);
  });

  it('marks a read message in its own ink, with a glyph of its own', () => {
    render(<ReadReceipt status="read" color={onPrimary} />);
    const read = screen.UNSAFE_getByType(Ionicons);
    expect(read.props.name).toBe('checkmark-done-circle');
    expect(read.props.color).toBe(onPrimary);
  });

  it('keeps the teal double tick for a read message off the bubble', () => {
    render(<ReadReceipt status="read" />);
    expect(screen.UNSAFE_getByType(Ionicons).props.name).toBe('checkmark-done');
  });

  it('quotes a reply as the received side does, in no white', () => {
    const replyTo = { messageId: 'm0', senderName: 'Amaka', previewText: 'See you at six' };
    render(
      <ThemeProvider>
        <ReplyBubble replyTo={replyTo as never} isCurrentUser />
      </ThemeProvider>
    );
    const mine = textColours();
    screen.unmount();
    render(
      <ThemeProvider>
        <ReplyBubble replyTo={replyTo as never} isCurrentUser={false} />
      </ThemeProvider>
    );
    expect(mine).toEqual(textColours());
    expect(mine.filter((colour) => typeof colour === 'string' && WHITE.test(colour))).toEqual([]);
  });
});
