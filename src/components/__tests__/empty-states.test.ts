/**
 * Every empty state is drawn by EmptyState — visual audit, Wave 2k.
 *
 * Nine components drew "nothing to show, and why" (a glyph in a disc, a title, a
 * sentence and a next step), and screens drew more of their own. They differed
 * where it mattered: a disc white on a white card, a sentence in 12 px
 * placeholder grey, a next step that was an amber pill, an outline or a full-width
 * bar. This guard holds four things:
 *
 * 1. An empty state is an `EmptyState`. It reads the shape, whatever the component
 *    is called: a centred column that opens with an icon in a round disc and then
 *    words, or with a bare icon over words that say there is nothing ("No …",
 *    "Nothing …", "… yet").
 * 2. The components that keep an area's words (`ListEmpty`, `ListError`,
 *    `AnalyticsEmptyState`, …) draw through it and draw nothing of their own.
 * 3. An `EmptyState` is placed by its `className`, never drawn by it.
 * 4. A result ("Signed in", "Listing published") is not an empty state; the few
 *    screens that draw one keep their disc, counted per file below.
 * 5. `layout="screen"` only where the screen is there to fill: a list's header or
 *    footer is only as tall as what it holds, so a state there cannot centre.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const SRC = path.resolve(__dirname, '../..');
const PRIMITIVE = 'components/EmptyState.tsx';

/** Centred states that keep their own drawing for a reason, counted per file. Lower or delete an entry as they go. */
const ALLOWED: Record<string, { states: number; why: string }> = {
  'app/(auth)/otp.tsx': {
    states: 1,
    why: 'The overlay once a code is accepted, "Signed in": a result, not an empty state.',
  },
  'app/(auth)/eligibility-error.tsx': {
    states: 1,
    why: 'The sign-up refusal: the countries it compared in a card, a closing sentence, three steps and a developer panel. More than an empty state.',
  },
  'app/(tabs)/post.tsx': {
    states: 1,
    why: "The photo slot's placeholder before a photo is added: part of the form.",
  },
  'app/access-gateway.tsx': {
    states: 4,
    why: "The gateway's four verification statuses (under review, rejected, appeal under review, suspended), each with its own steps: where a member's verification stands.",
  },
  'app/listing-success.tsx': {
    states: 1,
    why: 'The confirmation once a listing is published or saved as a draft: a result.',
  },
  'app/verification/identity.tsx': {
    states: 2,
    why: "Identity verification's introduction with its first step, and the confirmation that documents were received: a header and a result.",
  },
  'app/wallet/placements/[id].tsx': {
    states: 1,
    why: "A promotion's header, its kind and where it stands, above its figures.",
  },
  'components/explore/WelcomeModal.tsx': {
    states: 1,
    why: "The welcome tour's opening header.",
  },
  'components/financial/PaymentResult.tsx': {
    states: 2,
    why: "A payment's outcome, while it is confirmed and once it is: results.",
  },
  'components/guides/GuideBody.tsx': {
    states: 1,
    why: "An image block's placeholder where a guide's image is missing: part of the article.",
  },
  'components/integrations/AddToCalendarSheet.tsx': {
    states: 1,
    why: 'The outcome of adding an event to a calendar, "Added to your calendar.": a result.',
  },
  'providers/notification-provider.tsx': {
    states: 1,
    why: "The alert dialog's icon, on the shared Dialog: a dialog's header.",
  },
};

/** Components that keep an area's words and draw through EmptyState, by file. */
const WRAPPERS: Record<string, string[]> = {
  'components/ListState.tsx': ['ListEmpty', 'ListError'],
  'components/analytics/AnalyticsPrimitives.tsx': ['AnalyticsEmptyState'],
  'components/monetization/MonetizationLayout.tsx': ['MonetizationEmpty'],
  'components/creator-economy/CreatorPrimitives.tsx': ['CreatorEmptyState'],
  'components/conversation/ConversationEmptyState.tsx': ['ConversationEmptyState'],
  'components/community/CommunityPrimitives.tsx': ['EmptyState'],
  'components/maps/MapResultList.tsx': ['MapEmptyState'],
};
const DRAWS_THROUGH = new Set(['EmptyState', 'ListEmpty', 'ListError']);
/** A list's slots that are only as tall as what they hold. */
const SHORT_SLOTS = new Set(['ListHeaderComponent', 'ListFooterComponent']);
const OWN_DRAWING = new Set(['Text', 'Icon', 'Pressable', 'TouchableOpacity', 'Image']);

const CONTAINER = new Set(['View', 'Card', 'Animated.View']);
const EMPTY_WORDS = /^(?:no |nothing\b|there (?:is|are) no\b|none\b)|\byet[.!]?$/i;
/** A class an EmptyState may not carry: it draws its own fill, edge, corners, padding, alignment and type. */
const DRAWS = /^(?:bg-|border|rounded|shadow|p[xytblr]?-|min-h-|h-|text-|font-|items-|justify-|gap-)/;
const bare = (cls: string) => cls.slice(cls.lastIndexOf(':') + 1);

type El = ts.JsxElement | ts.JsxSelfClosingElement;
const isEl = (n: ts.Node): n is El => ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks', '__mocks__'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.tsx$/.test(entry.name) ? [full] : [];
  });
}

const tagOf = (node: El) => (ts.isJsxElement(node) ? node.openingElement : node).tagName.getText();
const attrOf = (node: El, name: string) =>
  (ts.isJsxElement(node) ? node.openingElement : node).attributes.properties
    .filter(ts.isJsxAttribute)
    .find((a) => a.name.getText() === name);
const literal = (attr: ts.JsxAttribute | undefined) => {
  const init = attr?.initializer;
  if (!init) return '';
  if (ts.isStringLiteral(init)) return init.text;
  if (ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression)) return init.expression.text;
  return init.getText();
};
/** A file's StyleSheet entries by name, as written, so that `styles.disc` reads as what it draws. */
function sheetOf(source: ts.SourceFile): Map<string, string> {
  const entries = new Map<string, string>();
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.expression.getText() === 'StyleSheet.create') {
      const [sheet] = node.arguments;
      if (sheet && ts.isObjectLiteralExpression(sheet)) {
        for (const entry of sheet.properties) {
          if (ts.isPropertyAssignment(entry)) entries.set(entry.name.getText(), entry.initializer.getText());
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return entries;
}

/** What an element looks like: its className and its style, with any StyleSheet entry it names spelt out. */
function look(node: El, sheet: Map<string, string>): string {
  const style = attrOf(node, 'style')?.getText() ?? '';
  const named = [...style.matchAll(/styles\.(\w+)/g)].map(([, name]) => sheet.get(name) ?? '');
  return [literal(attrOf(node, 'className')), style, ...named].join(' ');
}

function descendants(node: ts.Node): El[] {
  const out: El[] = [];
  const walk = (n: ts.Node) => {
    if (isEl(n)) out.push(n);
    ts.forEachChild(n, walk);
  };
  ts.forEachChild(node, walk);
  return out;
}

function firstElement(node: ts.Node): El | undefined {
  let found: El | undefined;
  const walk = (n: ts.Node) => {
    if (found) return;
    if (isEl(n)) found = n;
    else ts.forEachChild(n, walk);
  };
  walk(node);
  return found;
}

/** The children that draw: elements, and the first element of a {cond && …} or {a ? … : …}. */
function children(node: ts.JsxElement | ts.JsxFragment): El[] {
  return node.children.flatMap((child): El[] => {
    if (isEl(child)) return [child];
    if (ts.isJsxFragment(child)) return children(child);
    if (ts.isJsxExpression(child) && child.expression) {
      const inner = firstElement(child.expression);
      return inner ? [inner] : [];
    }
    return [];
  });
}

/** A round disc holding an icon and no words. */
function isDisc(node: El, sheet: Map<string, string>): boolean {
  if (!CONTAINER.has(tagOf(node))) return false;
  const inner = descendants(node);
  return (
    /rounded-full|borderRadius/.test(look(node, sheet)) &&
    inner.some((d) => tagOf(d) === 'Icon') &&
    !inner.some((d) => tagOf(d) === 'Text')
  );
}

/** A Text's words where they are written out, or null where any part is computed. */
function writtenWords(node: El): string | null {
  if (!ts.isJsxElement(node)) return null;
  let out = '';
  for (const child of node.children) {
    if (ts.isJsxText(child)) out += child.getText();
    else if (ts.isJsxExpression(child) && child.expression && ts.isStringLiteral(child.expression)) out += child.expression.text;
    else if (!(ts.isJsxExpression(child) && !child.expression)) return null;
  }
  return out.replace(/\s+/g, ' ').trim();
}

interface Site {
  file: string;
  line: number;
  detail: string;
}

interface Found {
  states: Site[];
  drawing: Site[];
  misplaced: Site[];
  uses: number;
}

function inspect(code: string, file: string): Found {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: Found = { states: [], drawing: [], misplaced: [], uses: 0 };
  const sheet = sheetOf(source);
  const at = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;

  const visit = (node: ts.Node) => {
    if (isEl(node)) {
      const tag = tagOf(node);
      if (DRAWS_THROUGH.has(tag) || Object.values(WRAPPERS).some((names) => names.includes(tag))) found.uses++;
      if (tag === 'EmptyState') {
        const drawn = literal(attrOf(node, 'className'))
          .split(/\s+/)
          .find((c) => DRAWS.test(bare(c)));
        if (drawn) found.drawing.push({ file, line: at(node), detail: `an EmptyState that draws its own ${drawn}` });
        if (literal(attrOf(node, 'layout')) === 'screen') {
          let up: ts.Node | undefined = node.parent;
          while (up && !(ts.isJsxAttribute(up) && SHORT_SLOTS.has(up.name.getText()))) up = up.parent;
          if (up && ts.isJsxAttribute(up)) {
            found.misplaced.push({ file, line: at(node), detail: `layout="screen" in a ${up.name.getText()} cannot fill the screen; use section` });
          }
        }
      } else if (
        ts.isJsxElement(node) &&
        CONTAINER.has(tag) &&
        !attrOf(node, 'onPress') &&
        /items-center|alignItems:\s*['"]center/.test(look(node, sheet))
      ) {
        // A pressable tile with a disc and a name is an action, not a state.
        const [head, next] = children(node);
        if (!/flex-row|flexDirection:\s*['"]row/.test(look(node, sheet)) && head && next && tagOf(next) === 'Text') {
          if (isDisc(head, sheet)) {
            found.states.push({ file, line: at(node), detail: 'an icon disc over words draws an empty state; use EmptyState' });
          } else if (tagOf(head) === 'Icon') {
            const words = writtenWords(next);
            if (words && EMPTY_WORDS.test(words)) {
              found.states.push({ file, line: at(node), detail: `"${words}" under an icon draws an empty state; use EmptyState` });
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The JSX tags each named wrapper renders. */
function wrapperTags(code: string, file: string, name: string): string[] | null {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let body: ts.Node | undefined;
  const visit = (node: ts.Node) => {
    if (body) return;
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) body = node.body;
    else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name) body = node.initializer;
    else ts.forEachChild(node, visit);
  };
  visit(source);
  return body ? descendants(body).map(tagOf) : null;
}

const states: Site[] = [];
const drawing: Site[] = [];
const misplaced: Site[] = [];
const stateCounts = new Map<string, number>();
let uses = 0;

for (const full of sourceFiles(SRC)) {
  const file = path.relative(SRC, full).split(path.sep).join('/');
  if (file === PRIMITIVE) continue;
  const found = inspect(fs.readFileSync(full, 'utf8'), file);
  uses += found.uses;
  drawing.push(...found.drawing);
  misplaced.push(...found.misplaced);
  if (found.states.length) stateCounts.set(file, found.states.length);
  const allowed = ALLOWED[file]?.states ?? 0;
  if (found.states.length > allowed) {
    states.push(...found.states.map((s) => (allowed ? { ...s, detail: `${s.detail} (${allowed} allowed here)` } : s)));
  }
}

const list = (sites: Site[]) => sites.map((s) => `${s.file}:${s.line} ${s.detail}`);

describe('empty states', () => {
  it('finds the empty states it guards', () => {
    // A sweep that finds nothing passes for the wrong reason.
    expect(uses).toBeGreaterThan(120);
  });

  it('draws an empty state only in EmptyState', () => {
    expect(list(states)).toEqual([]);
  });

  it('keeps no stale allowance', () => {
    const stale = Object.entries(ALLOWED).flatMap(([file, { states: allowed }]) => {
      const found = stateCounts.get(file) ?? 0;
      if (found === 0) return [`${file} draws no centred state now: delete its entry`];
      return found < allowed ? [`${file} draws ${found}: lower its entry from ${allowed}`] : [];
    });
    expect(stale).toEqual([]);
  });

  it("draws an area's empty state through EmptyState, and nothing of its own", () => {
    const problems = Object.entries(WRAPPERS).flatMap(([file, names]) => {
      const code = fs.readFileSync(path.join(SRC, file), 'utf8');
      return names.flatMap((name) => {
        const tags = wrapperTags(code, file, name);
        if (!tags) return [`${file}: ${name} is gone: delete its entry`];
        const own = tags.filter((t) => OWN_DRAWING.has(t));
        if (!tags.some((t) => DRAWS_THROUGH.has(t))) return [`${file}: ${name} does not draw through EmptyState`];
        return own.length ? [`${file}: ${name} draws its own ${[...new Set(own)].join(', ')}`] : [];
      });
    });
    expect(problems).toEqual([]);
  });

  it('lets an EmptyState place itself, never draw', () => {
    expect(list(drawing)).toEqual([]);
  });

  it('fills the screen only where there is a screen to fill', () => {
    expect(list(misplaced)).toEqual([]);
  });

  it('reads an empty state the way it is meant to', () => {
    const one = (jsx: string) => inspect(`const A = () => ${jsx};`, 'a.tsx');
    expect(one('<View className="items-center py-10"><View className="w-14 h-14 rounded-full bg-surface-muted"><Icon name="a" /></View><Text>Nothing here</Text></View>').states).toHaveLength(1);
    expect(one('<View style={{ alignItems: "center" }}><View style={{ borderRadius: 28 }}><Icon name="a" /></View><Text>{title}</Text><Text>{body}</Text></View>').states).toHaveLength(1);
    expect(one('<View className="items-center"><Icon name="chatbubbles-outline" size="xl" /><Text>No comments yet</Text></View>').states).toHaveLength(1);
    expect(one('<View className="items-center"><>{show && <View className="rounded-full"><Icon name="a" /></View>}</><Text>Nothing yet</Text></View>').states).toHaveLength(1);
    const sheet = 'const styles = StyleSheet.create({\n  box: { alignItems: "center", shadowOffset: { width: 0, height: 2 } },\n  disc: { width: 56, borderRadius: 28 },\n});\n';
    expect(inspect(`${sheet}const A = () => <View style={styles.box}><View style={[styles.disc, tint]}><Icon name="lock-closed-outline" /></View><Text>Locked</Text></View>;`, 'a.tsx').states).toHaveLength(1);
    // Not empty states: a tile with an icon and a name, a pressable tile, a row with a disc, a bare icon over computed words.
    expect(one('<View className="items-center"><Icon name="calendar-outline" /><Text>Calendar</Text></View>').states).toHaveLength(0);
    expect(one('<Card onPress={go} className="items-center"><View className="rounded-full"><Icon name="a" /></View><Text>Write a guide</Text></Card>').states).toHaveLength(0);
    expect(one('<View className="flex-row items-center"><View className="rounded-full"><Icon name="a" /></View><Text>Amara</Text></View>').states).toHaveLength(0);
    expect(one('<View className="items-center"><Icon name="a" /><Text>{label}</Text></View>').states).toHaveLength(0);
    expect(one('<EmptyState title="Nothing yet" className="mt-4" />').drawing).toHaveLength(0);
    expect(one('<EmptyState title="Nothing yet" className="px-4 mt-4" />').drawing).toHaveLength(1);
    expect(one('<ListEmpty title="No jobs yet" />').uses).toBe(1);
    expect(one('<FlashList ListHeaderComponent={error ? <EmptyState layout="screen" title="x" /> : null} />').misplaced).toHaveLength(1);
    expect(one('<View className="flex-1"><EmptyState layout="screen" title="x" /></View>').misplaced).toHaveLength(0);
  });
});
