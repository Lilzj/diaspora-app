/**
 * An empty list offers no button the screen already shows (VI-054; 17 Dec 2026).
 *
 * Advertising drew "Create a campaign" above its list and, with no campaigns,
 * "Create your first campaign" in the empty list below it: two primary buttons
 * to one builder. Sponsored content did the same with "Promote something", in
 * its footer and in its empty state. An empty state's button is the way in when
 * the screen has none; where the screen keeps one, the empty state explains.
 *
 * This reads, in each screen and component, where every button goes: the route
 * its `onPress` pushes, or the handler it calls. An empty state's `action` that
 * goes where a button in the same file goes is a second way in. Four screens
 * draw their button only when the list has items, so the two never show
 * together. Each is named with the condition that keeps them apart, and fails
 * if the condition goes.
 */
import path from 'path';
import { filesUnder, sourceOf } from '@/lib/__tests__/support/screen-files';
import { withoutComments } from '@/lib/__tests__/support/source-text';

const SRC = path.join(process.cwd(), 'src');
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

/** A screen whose button and empty state go to one place but never show together. */
const APART: { file: string; button: string; when: string; why: string }[] = [
  {
    file: 'app/community-life/memberships.tsx',
    button: 'Find another community',
    when: 'isEmpty={memberships.length === 0}',
    why: 'the button is inside the list, which the empty state replaces',
  },
  {
    file: 'app/community-life/dashboard/index.tsx',
    button: 'Register another organisation',
    when: 'organizations.length > 0 ?',
    why: 'drawn only below organisations',
  },
  {
    file: 'app/community-life/poll/index.tsx',
    button: 'Ask your community something',
    when: 'canCreate && polls.length > 0 ?',
    why: 'drawn only below polls',
  },
  {
    file: 'app/community-life/series/index.tsx',
    button: 'Create a recurring event',
    when: 'access.canCreateSeries && series.length > 0 ?',
    why: 'drawn only below series',
  },
];

interface Way {
  label: string;
  to: string;
}

/** Where an `onPress` expression goes: a pushed route, or a handler it calls. Null when it cannot say. */
function destination(expression: string): string | null {
  const route = /router\.(?:push|navigate|replace)\(\s*(['"`])([^'"`]+)\1/.exec(expression);
  if (route) return `route ${route[2]}`;
  // `go`, `() => go()`: the handler's name.
  let body = expression.trim();
  if (body.startsWith('()')) body = body.slice(2).trim();
  if (body.startsWith('=>')) body = body.slice(2).trim();
  if (body.endsWith('()')) body = body.slice(0, -2).trim();
  return /^[A-Za-z_$][\w$.]*$/.test(body) ? `handler ${body}` : null;
}

/**
 * Where the object of an `action:` or `action={` that starts at `after` opens: at
 * once, or after one `condition ?`. -1 when it is not an object.
 */
function objectAfter(code: string, after: number): number {
  const rest = code.slice(after, after + 300);
  const opener = /^\s*\{/.exec(rest) ?? /^[^?{},;]*\?\s*\{/.exec(rest);
  return opener ? after + opener[0].length - 1 : -1;
}

/** The index of the brace that closes the one at `open`. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let index = open; index < text.length; index++) {
    if (text[index] === '{') depth++;
    else if (text[index] === '}' && --depth === 0) return index;
  }
  return text.length;
}

/** An object property's value: up to its comma, or the bracket that closes the object. */
function valueAt(text: string, start: number): string {
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if ('([{'.includes(char)) depth++;
    else if (')]}'.includes(char)) {
      if (depth === 0) return text.slice(start, index);
      depth--;
    } else if (char === ',' && depth === 0) return text.slice(start, index);
  }
  return text.slice(start);
}

function buttonsIn(code: string): Way[] {
  const ways: Way[] = [];
  for (const match of code.matchAll(/<(?:Button|PrimaryButton|SecondaryButton)\b/g)) {
    const start = (match.index ?? 0) + match[0].length;
    const end = code.indexOf('/>', start);
    const tag = code.slice(start, end < 0 ? start + 2000 : end);
    const press = /\bonPress=\{/.exec(tag);
    if (!press) continue;
    const open = press.index + press[0].length - 1;
    const to = destination(tag.slice(open + 1, closing(tag, open)));
    const label = /\blabel=(?:"([^"]+)"|\{\s*'([^']+)'\s*\})/.exec(tag);
    if (to) ways.push({ label: label ? (label[1] ?? label[2]) : '(not a literal)', to });
  }
  return ways;
}

function emptyActionsIn(code: string): Way[] {
  const ways: Way[] = [];
  for (const match of code.matchAll(/\baction\s*(?::|=\{)/g)) {
    const open = objectAfter(code, (match.index ?? 0) + match[0].length);
    if (open < 0) continue;
    const body = code.slice(open + 1, closing(code, open));
    const press = /\bonPress\s*:\s*/.exec(body);
    if (!press) continue;
    const to = destination(valueAt(body, press.index + press[0].length));
    const label = /\blabel\s*:\s*(['"`])([^'"`]+)\1/.exec(body);
    if (to) ways.push({ label: label ? label[2] : '(not a literal)', to });
  }
  return ways;
}

/** Each empty-state action that goes where a button in the same source goes. */
function repeatsIn(source: string): { button: string; action: string; to: string }[] {
  const code = withoutComments(source);
  const buttons = buttonsIn(code);
  return emptyActionsIn(code).flatMap((action) =>
    buttons.filter((button) => button.to === action.to).map((button) => ({ button: button.label, action: action.label, to: action.to }))
  );
}

const files = [...filesUnder(path.join(SRC, 'app')), ...filesUnder(path.join(SRC, 'components'))];
const sources = files.map((file) => ({ file: name(file), source: sourceOf(file) }));
const found = sources.flatMap(({ file, source }) => repeatsIn(source).map((repeat) => ({ file, ...repeat })));

describe('an empty state repeats no button on its screen (VI-054)', () => {
  it('reads where the buttons and the empty states go', () => {
    // A reader that found nothing would pass everything.
    const code = sources.map(({ source }) => withoutComments(source));
    expect(code.flatMap(buttonsIn).length).toBeGreaterThan(150);
    expect(code.flatMap(emptyActionsIn).length).toBeGreaterThan(40);
  });

  it('finds no second way in', () => {
    const apart = new Set(APART.map((entry) => `${entry.file} ${entry.button}`));
    expect(found.filter((repeat) => !apart.has(`${repeat.file} ${repeat.button}`))).toEqual([]);
  });

  it('holds each screen that keeps the two apart to its condition', () => {
    for (const entry of APART) {
      const source = sources.find(({ file }) => file === entry.file)?.source ?? '';
      // Still read, so the entry is still needed.
      expect([entry.file, found.some((repeat) => repeat.file === entry.file && repeat.button === entry.button)]).toEqual(
        [entry.file, true]
      );
      // The condition still stands before the button.
      const condition = source.indexOf(entry.when);
      expect([entry.file, condition >= 0 && condition < source.indexOf(entry.button)]).toEqual([entry.file, true]);
    }
  });

  it('would have caught Advertising and Sponsored content', () => {
    const advertising = `
      <Button label="Create a campaign" onPress={() => router.push('/monetization/campaigns/create')} />
      <ListState isEmpty={none} empty={{
        title: 'No campaigns yet',
        action: campaigns.length === 0
          ? { label: 'Create your first campaign', onPress: () => router.push('/monetization/campaigns/create') }
          : undefined,
      }} />
    `;
    const sponsored = `
      footer={allowed ? <Button label="Promote something" onPress={startSponsorship} size="lg" /> : undefined}
      empty={{ title: 'Nothing here', action: allowed ? { label: 'Promote something', onPress: startSponsorship } : undefined }}
    `;
    expect(repeatsIn(advertising)).toEqual([
      { button: 'Create a campaign', action: 'Create your first campaign', to: 'route /monetization/campaigns/create' },
    ]);
    expect(repeatsIn(sponsored)).toEqual([
      { button: 'Promote something', action: 'Promote something', to: 'handler startSponsorship' },
    ]);
  });
});
