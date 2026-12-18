/**
 * The words a member reads, in every form the code draws them (device pass, 18 Dec 2026).
 *
 * The sentence-case readers are regexes, and each stops at the first `{` in a
 * tag's text. Reading the device's own words found what they could not:
 *
 * - Title Case in a choice ("Map View"), after a value ("2 Bed", "2 Bedrooms"), in
 *   a template ("0/10 Guides Completed"), in a fallback ("2022 – Present") and in a
 *   sentence ("our Hyperlocal Discovery Engine", "Turn on "Show Expired Alerts"");
 * - counts with only a plural: "1 members", "1 supporters", "1 mins left";
 * - a place joined from parts it did not have: "Where: , , Beau Bassin-Rose Hill";
 * - an event category drawn as its key: "WORSHIP-SERVICE";
 * - the name of an engineering document in a member's alert;
 * - a Trust Centre row titled "Email verified" beside its own "Verify" button.
 *
 * `support/drawn-words.ts` reads the syntax tree, so each form is read here.
 *
 * What a screen reader says is read too. The device check of the fixes read the
 * layout's spoken labels and found 23 in Title Case ("Show Expired Alerts" on a
 * toggle drawn as "Show expired alerts", "Address Line", "What's New in
 * Version …"). It also found counts spoken with only a plural ("1 replies", "1
 * results") and, with one word between, drawn the same way ("1 upcoming events",
 * "From 1 decided applications").
 */
import fs from 'fs';
import path from 'path';
import { filesUnder, sourceOf } from './support/screen-files';
import { drawnTextsIn, isSpoken, placeJoinsIn, pluralsWithoutSingular } from './support/drawn-words';
import { isTitleCase, titlePhrasesIn } from './support/sentence-case';
import { countNoun } from '@/lib/domain/value-words';
import { eventCategoryName } from '@/lib/domain/community-life-catalogue';
import { toEvent, type EventWire } from '@/lib/api/event-wire';

const SRC = path.join(process.cwd(), 'src');
const ROOTS = ['app', 'components', 'config', 'design-system', 'hooks', 'lib', 'providers', 'store', 'types', 'utils'];
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

// A gap register is written for engineers; mocks are not the app's.
const sources = ROOTS.flatMap((root) => filesUnder(path.join(SRC, root)))
  .filter((file) => !/gaps/i.test(path.basename(file)) && !file.endsWith('.d.ts'))
  .map((file) => ({ file: name(file), source: sourceOf(file) }));
const drawn = sources.flatMap(({ file, source }) => drawnTextsIn(source, file).map((entry) => ({ ...entry, file })));
const at = (entry: { file: string; line: number }, text: string) => `${entry.file}:${entry.line}: "${text}"`;
/** A reader that read no spoken label would pass every one. 1,448 were read on 18 Dec 2026. */
const SPOKEN_FLOOR = 1200;
const isShort = (text: string) => {
  const words = text.split(' ').filter(Boolean).length;
  return words >= 2 && words <= 7 && !text.endsWith('.');
};

describe('the words a member reads, in every form the code draws them', () => {
  it('reads every screen, component and list', () => {
    // A reader that found nothing would pass everything.
    expect(drawn.length).toBeGreaterThan(5000);
    const texts = drawn.flatMap((entry) => entry.texts);
    expect(texts).toEqual(expect.arrayContaining(['Map view', 'List view', 'Tap to add photo', 'Mark helpful']));
  });

  it('reads what a screen reader says', () => {
    const spoken = drawn.filter((entry) => isSpoken(entry.where));
    expect(spoken.length).toBeGreaterThan(SPOKEN_FLOOR);
    expect(spoken.flatMap((entry) => entry.texts)).toEqual(
      expect.arrayContaining(['Show expired alerts', 'Travel mode', 'Address line'])
    );
    expect(['View accessibilityLabel', 'accessibilityHint:', "'aria-label':", 'Text label'].map(isSpoken)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it('has no short words in Title Case', () => {
    const found = drawn.flatMap((entry) =>
      entry.texts.filter((text) => isShort(text) && isTitleCase(text)).map((text) => at(entry, text))
    );
    expect(found).toEqual([]);
  });

  it('has no run of capitalised words inside a sentence', () => {
    const found = drawn.flatMap((entry) =>
      entry.texts.filter((text) => !isShort(text)).flatMap((text) => titlePhrasesIn(text).map((run) => at(entry, run)))
    );
    expect(found).toEqual([]);
  });

  it('draws a count with its singular when the count is one', () => {
    const found = drawn.flatMap((entry) => pluralsWithoutSingular(entry.texts).map((plural) => at(entry, plural)));
    expect(found).toEqual([]);
    expect([countNoun(1, 'day'), countNoun(0, 'day'), countNoun(2, 'day'), countNoun(-1, 'point')]).toEqual([
      'day',
      'days',
      'days',
      'point',
    ]);
    expect([countNoun(1, 'entry', 'entries'), countNoun(3, 'entry', 'entries'), countNoun(undefined, 'view')]).toEqual([
      'entry',
      'entries',
      'views',
    ]);
  });

  it('joins a place from the parts it has', () => {
    const found = sources.flatMap(({ file, source }) => placeJoinsIn(source, file).map((line) => `${file}:${line}`));
    expect(found).toEqual([]);
  });

  it('names no engineering document to a member', () => {
    // "… see Organization-Management-Backend-Gaps.md." was a member's alert.
    const found = drawn.flatMap((entry) =>
      entry.texts.filter((text) => /\b[\w-]+\.md\b/.test(text)).map((text) => at(entry, text))
    );
    expect(found).toEqual([]);
  });

  it("reads an event's category by its name, never its key", () => {
    expect(eventCategoryName('worship-service')).toBe('Worship service');
    expect(eventCategoryName('naming-ceremony')).toBe('Naming ceremony');
    // A category added on the server still reads as words.
    expect(eventCategoryName('harvest-thanksgiving')).toBe('Harvest thanksgiving');
    expect(eventCategoryName(undefined)).toBe('');
    // A list sends the key alone; the card drew "WORSHIP-SERVICE" from it.
    const listed = { eventId: 'e1', title: 'Sunday service', categoryKey: 'worship-service' } as EventWire;
    expect(toEvent(listed).category).toBe('Worship service');
    const named = { ...listed, categoryName: 'Worship' } as EventWire;
    expect(toEvent(named).category).toBe('Worship');
  });

  it("names the Trust Centre's checks for what they check, not for a state", () => {
    // "Email verified" sat beside a "Verify" button when the address was not.
    const source = fs.readFileSync(path.join(SRC, 'app/profile/trust-center.tsx'), 'utf8');
    const labels = [...source.matchAll(/\{ id: '\w+', label: '([^']+)'/g)].map((match) => match[1]);
    expect(labels).toEqual(expect.arrayContaining(['Phone number', 'Email address']));
    expect(labels.filter((label) => /\b(?:verified|linked|approved|confirmed)$/i.test(label))).toEqual([]);
  });

  it('would have caught what the device pass read', () => {
    const textsOf = (code: string) => drawnTextsIn(code).flatMap((entry) => entry.texts);
    // A choice between two literals.
    expect(textsOf("<Text>{isMapView ? 'List View' : 'Map View'}</Text>").filter(isTitleCase)).toEqual(['List View', 'Map View']);
    // Words after a value, and a fallback.
    expect(textsOf('<Text>{bedrooms} Bed</Text>').filter(isTitleCase)).toEqual(['xxx Bed']);
    expect(textsOf("<Text>{c.startYear} – {c.endYear || 'Present'} · {c.role}</Text>").filter(isTitleCase)).toEqual([
      'xxx – Present · xxx',
    ]);
    // A template in a prop.
    expect(textsOf('<ListRow subtitle={`Interactive education (${a}/${b} Guides Completed)`} />').filter(isTitleCase)).toEqual([
      'Interactive education (xxx/xxx Guides Completed)',
    ]);
    // A sentence that names a control in Title Case.
    expect(titlePhrasesIn('Nothing active right now. Turn on "Show Expired Alerts" to look through it.')).toEqual(['Expired Alerts']);
    expect(titlePhrasesIn('Learn how our Hyperlocal Discovery Engine keeps you connected.')).toEqual([
      'Hyperlocal Discovery Engine',
    ]);
    expect(titlePhrasesIn('Need help? Open Help in Settings to contact us.')).toEqual([]);
    // A separator starts a new phrase; the word after the first still may not take a capital.
    expect([isTitleCase('Payment · Yesterday'), isTitleCase('Location: On'), isTitleCase('Status: Pending Review')]).toEqual([
      false,
      false,
      true,
    ]);
    // Counts: a plural alone, the helper's two forms, and a named limit, which is never 1.
    expect(pluralsWithoutSingular(textsOf('<Text>{cause.supportersCount} supporters</Text>'))).toEqual(['supporters']);
    expect(pluralsWithoutSingular(textsOf("<Text>{n} {countNoun(n, 'supporter')}</Text>"))).toEqual([]);
    expect(pluralsWithoutSingular(textsOf('const m = { message: `At least ${MIN_PASSWORD_LENGTH} characters` };'))).toEqual([]);
    // A place joined by hand, and joined from its parts.
    expect(placeJoinsIn('const v = `${p.addressLine}, ${p.areaName}, ${p.cityName}`;')).toEqual([1]);
    expect(placeJoinsIn("const v = [p.addressLine, p.areaName].filter(Boolean).join(', ');")).toEqual([]);
    // What a screen reader says, as a prop and as a key.
    expect(textsOf('<Toggle accessibilityLabel="Show Expired Alerts" />').filter(isTitleCase)).toEqual(['Show Expired Alerts']);
    expect(textsOf("const a = { accessibilityHint: 'Opens The Map' };").filter(isTitleCase)).toEqual(['Opens The Map']);
    // A word between a count and its noun; a verb that agrees with the noun; a singular spelled out.
    expect(pluralsWithoutSingular(textsOf('<Text>{n} upcoming events</Text>'))).toEqual(['upcoming events']);
    expect(pluralsWithoutSingular(textsOf("<Text>{`${n} ${n === 1 ? 'place stays' : 'places stay'} open`}</Text>"))).toEqual([]);
    expect(pluralsWithoutSingular(textsOf("<Text>{n === 1 ? 'One more automation' : `${n} more automations`}</Text>"))).toEqual(
      []
    );
    // What is not read: capitals drawn by `uppercase`, a placeholder, a wizard's example hint.
    expect(textsOf("<Text className=\"text-xs uppercase\">{on ? 'Active Sessions' : 'Old Sessions'}</Text>")).toEqual([]);
    expect(textsOf('<Input placeholder="e.g. Rose Hill, Peckham" />')).toEqual([]);
    expect(textsOf("field('Title', t, set, { hint: 'The Adeyemi family' })")).toEqual([]);
  });
});
