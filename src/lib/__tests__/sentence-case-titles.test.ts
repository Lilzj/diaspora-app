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
import { FEATURE_TOURS, getTourConfig } from '@/config/featureRegistry';
import { filesUnder, sourceOf } from './support/screen-files';
import { VALUE_WORDS, valueWords } from '@/lib/domain/value-words';
import {
  PROPER_NAMES,
  declaredWordsIn,
  isTitleCase,
  labelMapWordsIn,
  labelsIn,
  listWordsIn,
  pressableWordsIn,
  propTextsIn,
  shortTextsIn,
  titlesIn,
} from './support/sentence-case';
import { withoutComments } from './support/source-text';
import { drawnTextsIn } from './support/drawn-words';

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

// Words kept in data lists live beyond the screens: content, domain tables, config,
// stores, types. Mocks are not the app's, and a gap register is written for engineers.
const DATA_ROOTS = ['app', 'components', 'config', 'design-system', 'hooks', 'lib', 'providers', 'store', 'types', 'utils'];
const dataSources = DATA_ROOTS.flatMap((root) => filesUnder(path.join(SRC, root)))
  .filter((file) => !/gaps/i.test(path.basename(file)))
  .map((file) => ({ file: name(file), source: sourceOf(file) }));
const listWords = dataSources.flatMap(({ file, source }) => listWordsIn(source).map((text) => ({ file, text })));
const labelMapWords = dataSources.flatMap(({ file, source }) =>
  labelMapWordsIn(source).map((text) => ({ file, text }))
);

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
    const words = [...titles, ...labels, ...shortTexts, ...propTexts, ...listWords, ...labelMapWords].map(
      (entry) => entry.text
    );
    // And every word the syntax-tree reader draws: "Google Calendar" is only in a sentence.
    const drawnWords = dataSources.flatMap(({ file, source }) => drawnTextsIn(source, file).flatMap((entry) => entry.texts));
    const unused = PROPER_NAMES.filter(({ name: proper }) => ![...words, ...drawnWords].some((text) => text.includes(proper)));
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
    // An arrow before the prop once ended the tag there: 9 sheet titles were missed.
    expect(propTextsIn('<Sheet visible onClose={() => close()} title="Filter by Country" />')).toEqual([
      'Filter by Country',
    ]);
  });

  it('has no word in a data list in Title Case (18 Dec 2026)', () => {
    // A dialog's title and buttons, a chip's or a sort's label, a card's title, a
    // map from a code to its words. 171 were in Title Case where no reader looked:
    // "Your Listing", "Mark as Read", "Verified Sellers Only", "Community Expert".
    expect(listWords.length).toBeGreaterThan(300);
    expect(labelMapWords.length).toBeGreaterThan(40);
    const titleCase = [...listWords, ...labelMapWords].filter((entry) => isTitleCase(entry.text));
    expect(titleCase.map((entry) => `${entry.file}: "${entry.text}"`)).toEqual([]);
    expect(
      listWordsIn(
        "showAlert({ title: 'Your Listing', buttons: [{ text: 'Mark as Read' }] }); const o = { label: on ? 'Unpin Chat' : 'Pin Chat' };"
      )
    ).toEqual(['Your Listing', 'Mark as Read', 'Unpin Chat', 'Pin Chat']);
    expect(labelMapWordsIn("const L: Record<Level, string> = { CommunityExpert: 'Community Expert' };")).toEqual([
      'Community Expert',
    ]);
    // A number is a word: "8 Hours" was a mute button.
    expect([isTitleCase('8 Hours'), isTitleCase('8 hours')]).toEqual([true, false]);
  });

  it('draws a fixed value in sentence case and keeps the value itself', () => {
    // The table changes case and nothing else, so no value is reworded on the way.
    for (const [value, words] of Object.entries(VALUE_WORDS)) {
      expect(words.toLowerCase()).toBe(value.toLowerCase());
      expect(isTitleCase(words)).toBe(false);
    }
    expect(valueWords('Like New')).toBe('Like new');
    expect(valueWords('Bible Study')).toBe('Bible study');
    // Not one of the app's own values: a name may be in it, so it is drawn as it is.
    expect(valueWords('Help Ghana Kids')).toBe('Help Ghana Kids');
  });

  it('has no field a wizard names, or step it counts, in Title Case', () => {
    const declared = sources.flatMap(({ file, source }) => declaredWordsIn(source).map((text) => ({ file, text })));
    expect(declared.length).toBeGreaterThan(40);
    expect(declared.filter((entry) => isTitleCase(entry.text)).map((entry) => `${entry.file}: "${entry.text}"`)).toEqual([]);
    expect(
      declaredWordsIn("const STEPS = ['Basic Info', 'Location'] as const; const x = [{ label: 'Event Title', ok: true }];")
    ).toEqual(['Event Title', 'Basic Info', 'Location']);
  });

  it('has no guided-tour title in Title Case, and calls the Trust Centre by its name', () => {
    // The tours are a list in `config/featureRegistry.ts`, not a screen, so the
    // readers above never saw them: on 18 Dec 2026, 29 of 35 were in Title Case
    // ("Platform Overview Tour", "Verification Statuses") and the Trust Centre's
    // tour was "Trust & Safety Dashboard". The Explore hub lists the tours and each
    // step's title heads its coach mark, so the data itself is read here.
    const tourTitles = FEATURE_TOURS.flatMap((tour) => [
      { at: tour.id, text: tour.title },
      ...tour.steps.map((step, index) => ({ at: `${tour.id}, step ${index + 1}`, text: step.title })),
    ]);
    expect(tourTitles.length).toBeGreaterThan(30);
    expect(
      tourTitles.filter((entry) => isTitleCase(entry.text)).map((entry) => `${entry.at}: "${entry.text}"`)
    ).toEqual([]);

    const OLD_NAMES = /Trust (?:&|and) Safety|Trust Center/;
    const tourWords = FEATURE_TOURS.flatMap((tour) => [
      tour.title,
      tour.description,
      ...tour.steps.flatMap((step) => [step.title, step.description]),
    ]);
    expect(tourWords.filter((text) => OLD_NAMES.test(text))).toEqual([]);
    expect(getTourConfig('trust')?.title).toBe('Trust Centre');
    expect([isTitleCase('Platform Overview Tour'), isTitleCase('Community Life finder')]).toEqual([true, false]);

    // The tours' own code writes one title of its own: the dialog that stops an
    // unverified member starting a tour, which said "Verification Required".
    const codeTitles = sources
      .filter(({ file }) => file.startsWith('components/explore/') || file.startsWith('app/explore/'))
      .flatMap(({ file, source }) =>
        [...withoutComments(source).matchAll(/\btitle:\s*'([^'\n]+)'/g)].map((match) => ({ at: file, text: match[1] }))
      );
    expect(codeTitles.length).toBeGreaterThan(0);
    expect(
      codeTitles.filter((entry) => isTitleCase(entry.text)).map((entry) => `${entry.at}: "${entry.text}"`)
    ).toEqual([]);
  });

  it('would have caught the titles it replaced', () => {
    const sample = `
      <ScreenHeader variant="large" title="My Profile" showBack={false} />
      <ScreenHeader title={editing ? 'Edit Listing' : 'New Listing'} />
      <MonetizationSection title="Your plan" />
    `;
    expect(titlesIn(sample)).toEqual(['My Profile', 'Edit Listing', 'New Listing', 'Your plan']);
    expect(titlesIn(sample).filter(isTitleCase)).toEqual(['My Profile', 'Edit Listing', 'New Listing']);
    // A wizard's name, drawn by `WizardProgress`, was read by nothing.
    expect(titlesIn('<WizardHeader name="Create Community Guide" steps={steps} step={0} />')).toEqual([
      'Create Community Guide',
    ]);
  });
});
