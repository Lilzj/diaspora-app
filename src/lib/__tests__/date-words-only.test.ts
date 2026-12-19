/**
 * Every date is drawn through `lib/domain/date-words.ts` (owner, 18 Dec 2026).
 *
 * The sweep that made the house style found one date drawn six ways: 111 calls
 * to `toLocaleDateString`, four to `toLocaleTimeString`, four Dates drawn whole,
 * three `Intl` formatters, four tables of month names written out by hand, and
 * five relative-time helpers of their own. The same day read "12/23/2026",
 * "23 déc. 2026", "2026-12-23" and "29d ago", depending on the screen and the
 * phone. This fails the next one.
 *
 * `support/date-drawing.ts` reads the syntax tree, so each form is read here.
 */
import path from 'path';
import { filesUnder, sourceOf } from './support/screen-files';
import { dateDrawingIn } from './support/date-drawing';

const SRC = path.join(process.cwd(), 'src');
const ROOTS = ['app', 'components', 'config', 'design-system', 'hooks', 'lib', 'providers', 'store', 'types', 'utils'];
const HOME = 'lib/domain/date-words.ts';
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

const sources = ROOTS.flatMap((root) => filesUnder(path.join(SRC, root)))
  .filter((file) => !file.endsWith('.d.ts'))
  .map((file) => ({ file: name(file), source: sourceOf(file) }));

describe('every date is drawn through date-words', () => {
  it('reads the whole app, and the files that draw dates use the helper', () => {
    // A guard that reads nothing passes. These floors say it read what it should.
    expect(sources.length).toBeGreaterThan(1000);
    expect(sources.some(({ file }) => file === HOME)).toBe(true);
    const users = sources.filter(({ source }) => source.includes("from '@/lib/domain/date-words'"));
    expect(users.length).toBeGreaterThanOrEqual(90);
  });

  it('draws no date anywhere else', () => {
    const found = sources
      .filter(({ file }) => file !== HOME)
      .flatMap(({ file, source }) => dateDrawingIn(source, file).map(({ line, what }) => `${file}:${line} ${what}`));
    expect(found).toEqual([]);
  });
});

describe('what the guard reads', () => {
  const read = (source: string) => dateDrawingIn(source, 'probe.tsx').map(({ what }) => what);

  it('finds a date drawn by the platform', () => {
    expect(read('const a = new Date(x).toLocaleDateString();')).toEqual(['toLocaleDateString']);
    expect(read("const b = when.toLocaleTimeString('en-GB', { hour: '2-digit' });")).toEqual(['toLocaleTimeString']);
    expect(read('const c = new Date(x).toLocaleString();')).toEqual(['new Date(…).toLocaleString']);
    expect(read("const d = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(x);")).toEqual(['Intl.DateTimeFormat']);
    expect(read("const e = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(x);")).toEqual([
      'Intl.DateTimeFormat',
    ]);
    expect(read('const f = new Intl.DateTimeFormat().format(x);')).toEqual(['Intl.DateTimeFormat']);
    expect(read("const g = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(x);")).toEqual([
      'Intl.DateTimeFormat',
    ]);
    expect(read("const h = <Text>{new Date(x).toLocaleDateString('en-GB', { dateStyle: 'long' })}</Text>;")).toEqual([
      'toLocaleDateString',
    ]);
  });

  it('finds a table of names written out by hand', () => {
    const table = 'a table of month or weekday names';
    expect(read("const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];")).toEqual([table]);
    expect(read("const D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];")).toEqual([table]);
  });

  it('finds a relative time written out by hand', () => {
    const relative = 'a relative time written by hand';
    expect(read('const a = `${hours}h ago`;')).toEqual([relative]);
    expect(read("const b = `${days} ${countNoun(days, 'day')} ago`;")).toEqual([relative]);
    expect(read('const c = `Last seen ${Math.floor(days / 30)} months ago`;')).toEqual([relative]);
  });

  it('leaves numbers, keys and time-zone arithmetic alone', () => {
    expect(read('const n = count.toLocaleString();')).toEqual([]);
    expect(read('const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;')).toEqual([]);
    expect(read("const p = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(x);")).toEqual(
      []
    );
    expect(read("const q = new Intl.DateTimeFormat('en-US', { timeZone, hour12: false, hour: '2-digit' }).formatToParts(x);")).toEqual([]);
    expect(read("const keys = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];")).toEqual([]);
    expect(read("const few = ['Jan', 'Feb', 'Mar'];")).toEqual([]);
    expect(read("const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'PublicHoliday'];")).toEqual([]);
    expect(read('const s = `Last seen ${relativeWords(at, { inSentence: true })}`;')).toEqual([]);
    expect(read('const t = `${name} joined a while ago`;')).toEqual([]);
  });
});
