/**
 * Screen and section titles are in sentence case (owner's decision, 17 Dec 2026).
 *
 * Buttons were set in sentence case by VI-011. 30 of 396 titles were still in
 * Title Case: "My Listings", "Write a Review", "Account Security", "Help &
 * Support", "Trust & Safety Center". Titles now read as the buttons do, with the
 * proper names below kept: "Creator Studio", "Trust Centre". "Trust Centre" is the
 * one spelling: two labels and two titles wrote "Center".
 *
 * The reader (`support/sentence-case.ts`) takes the `title` of every component
 * that draws a screen's or a section's title, written as a literal (both arms of
 * a conditional).
 */
import path from 'path';
import { filesUnder, sourceOf } from './support/screen-files';
import {
  PROPER_NAMES,
  declaredWordsIn,
  isTitleCase,
  labelsIn,
  pressableWordsIn,
  propTextsIn,
  shortTextsIn,
  titlesIn,
} from './support/sentence-case';
import { withoutComments } from './support/source-text';

const SRC = path.join(process.cwd(), 'src');
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

const files = [...filesUnder(path.join(SRC, 'app')), ...filesUnder(path.join(SRC, 'components'))];
const sources = files.map((file) => ({ file: name(file), source: sourceOf(file) }));
const titles = sources.flatMap(({ file, source }) => titlesIn(source).map((text) => ({ file, text })));
const labels = sources.flatMap(({ file, source }) =>
  [...labelsIn(source), ...pressableWordsIn(source)].map((text) => ({ file, text }))
);
const shortTexts = sources.flatMap(({ file, source }) => shortTextsIn(source).map((text) => ({ file, text })));
const propTexts = sources.flatMap(({ file, source }) => propTextsIn(source).map((text) => ({ file, text })));

describe('titles are in sentence case', () => {
  it('reads the titles of every screen and section', () => {
    // A reader that found nothing would pass everything.
    expect(titles.length).toBeGreaterThan(350);
    expect(titles.map((title) => title.text)).toEqual(
      expect.arrayContaining(['My profile', 'Trust Centre', 'Creator Studio', 'Help & support'])
    );
  });

  it('has no title in Title Case', () => {
    expect(titles.filter((title) => isTitleCase(title.text)).map((title) => `${title.file}: "${title.text}"`)).toEqual(
      []
    );
  });

  it('spells the Trust Centre one way', () => {
    const center = [...titles, ...labels].filter((entry) => /Trust (?:& Safety )?Center/.test(entry.text));
    expect(center.map((entry) => `${entry.file}: "${entry.text}"`)).toEqual([]);
  });

  it('spells it one way in running text too, an `&amp;` included', () => {
    // Settings said "the Trust &amp; Safety Center" in a sentence: no title or
    // label, and the entity hid it from a search for "&". Every word in a screen
    // or component is read here, comments aside; the route's file name and the
    // tour's `featureKey` are identifiers and live elsewhere.
    const OLD_NAME = /Trust (?:& Safety |&amp; Safety )?Center/;
    const found = sources
      .filter(({ source }) => OLD_NAME.test(withoutComments(source)))
      .map(({ file, source }) => `${file}: ${withoutComments(source).match(OLD_NAME)?.[0]}`);
    expect(found).toEqual([]);
    expect(OLD_NAME.test('lives in the Trust &amp; Safety Center, and')).toBe(true);
  });

  it('keeps a proper name only while a label, a text action or a title uses it', () => {
    const words = [...titles, ...labels, ...shortTexts, ...propTexts].map((entry) => entry.text);
    const unused = PROPER_NAMES.filter(({ name: proper }) => !words.some((text) => text.includes(proper)));
    expect(unused.map((entry) => entry.name)).toEqual([]);
  });

  it('has no heading, label or card title in Title Case (17 Dec device pass)', () => {
    // A reader that found nothing would pass everything.
    expect(shortTexts.length).toBeGreaterThan(400);
    expect(
      shortTexts.filter((entry) => isTitleCase(entry.text)).map((entry) => `${entry.file}: "${entry.text}"`)
    ).toEqual([]);
    expect(shortTextsIn('<Text className="text-sm font-bold">Trusted Devices</Text>')).toEqual(['Trusted Devices']);
    expect(shortTextsIn('<Text className="text-[11px] uppercase">Active Sessions</Text>')).toEqual([]);
    expect(shortTextsIn('<Text>Tap Save on a guide to keep it here.</Text>')).toEqual([]);
  });

  it('has no field label, row title or other short prop in Title Case', () => {
    expect(propTexts.length).toBeGreaterThan(500);
    expect(propTexts.filter((entry) => isTitleCase(entry.text)).map((entry) => `${entry.file}: "${entry.text}"`)).toEqual([]);
    expect(propTextsIn('<Input label="Email Address" placeholder="e.g. Rose Hill, Peckham" />')).toEqual(['Email Address']);
  });

  it('has no field a wizard names, or step it counts, in Title Case', () => {
    const declared = sources.flatMap(({ file, source }) => declaredWordsIn(source).map((text) => ({ file, text })));
    expect(declared.length).toBeGreaterThan(40);
    expect(declared.filter((entry) => isTitleCase(entry.text)).map((entry) => `${entry.file}: "${entry.text}"`)).toEqual([]);
    expect(
      declaredWordsIn("const STEPS = ['Basic Info', 'Location'] as const; const x = [{ label: 'Event Title', ok: true }];")
    ).toEqual(['Event Title', 'Basic Info', 'Location']);
  });

  it('would have caught the titles it replaced', () => {
    const sample = `
      <ScreenHeader variant="large" title="My Profile" showBack={false} />
      <ScreenHeader title={editing ? 'Edit Listing' : 'New Listing'} />
      <MonetizationSection title="Your plan" />
    `;
    expect(titlesIn(sample)).toEqual(['My Profile', 'Edit Listing', 'New Listing', 'Your plan']);
    expect(titlesIn(sample).filter(isTitleCase)).toEqual(['My Profile', 'Edit Listing', 'New Listing']);
  });
});
