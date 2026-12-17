/**
 * Actions are written in sentence case (VI-011; 17 Dec 2026).
 *
 * A button capitalises its first word and the proper names in it, as a sentence
 * does: "Join your community", "Submit appeal", "Open Trust Centre". Wave 1 set
 * most labels that way and left 24 in Title Case, so one screen could say
 * "Write a Review" beside "Report a problem". They were on the way in ("Join Your
 * Community", "Get Started", "Next: Choose Origin"), the eligibility and appeal
 * screens, reviews, the tour's "Skip Onboarding", and four empty states ("Create
 * Listing", "Clear Search", "Register Hub", "Create Event").
 *
 * This reads every label a screen or component writes as a literal: the `label`
 * of a `Button`, `PrimaryButton`, `SecondaryButton` or `SubjectPaymentButton`
 * (both arms of a conditional), a header's `textAction` and an empty state's
 * `action`. A label is in Title Case when a word after the first of a sentence
 * starts with a capital and a small letter, once the proper names below are
 * taken out. An acronym ("GPS") is not such a word.
 */
import path from 'path';
import { filesUnder, sourceOf } from '@/lib/__tests__/support/screen-files';
import { withoutComments } from '@/lib/__tests__/support/source-text';

const SRC = path.join(process.cwd(), 'src');
const ROOTS = [path.join(SRC, 'app'), path.join(SRC, 'components')];
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

/** Names that keep their capitals wherever they stand. Each must still be in a label (checked below). */
const PROPER_NAMES: { name: string; why: string }[] = [
  { name: 'Diaspora', why: 'the product' },
  { name: 'Trust Centre', why: 'a place in the app' },
  { name: 'Trust Center', why: 'the same place, spelled the American way on two screens' },
  { name: 'Knowledge Hub', why: 'a place in the app' },
  { name: 'Community Life', why: 'a place in the app' },
  { name: 'Discover', why: 'a tab' },
  { name: 'Guides', why: 'a tab' },
  { name: 'Settings', why: "the phone's Settings app" },
  { name: 'Privacy Policy', why: 'the document' },
  { name: 'Local Alert', why: 'the feature, "Publish Local Alert"' },
];

const BUTTONS = /<(?:Button|PrimaryButton|SecondaryButton|SubjectPaymentButton)\b/g;
const QUOTED = /"([^"\n]+)"|'([^'\n]+)'/g;
// `textAction={{ label: … }}`, `action: { label: … }`, `action={{ label: … }}`,
// and `action: condition ? { label: … } : undefined`: the name, then the object.
const ACTION = /\b(?:textAction|action)\s*(?::|=\{)/g;
const OBJECT_LABEL = /^\s*\{\s*label\s*:\s*(?:"([^"\n]+)"|'([^'\n]+)')/;
const CONDITIONAL_OBJECT_LABEL = /^[^?{},;]*\?\s*\{\s*label\s*:\s*(?:"([^"\n]+)"|'([^'\n]+)')/;

/** The literal labels in a file's source, buttons first, then the action objects. */
function labelsIn(source: string): string[] {
  const code = withoutComments(source);
  const found: string[] = [];
  for (const match of code.matchAll(BUTTONS)) {
    const start = (match.index ?? 0) + match[0].length;
    const end = code.indexOf('/>', start);
    const tag = code.slice(start, end < 0 ? start + 2000 : end);
    const attribute = /\blabel=(?:"([^"]+)"|\{([^}]*)\})/.exec(tag);
    if (!attribute) continue;
    if (attribute[1] !== undefined) found.push(attribute[1]);
    else for (const quoted of attribute[2].matchAll(QUOTED)) found.push(quoted[1] ?? quoted[2]);
  }
  for (const match of code.matchAll(ACTION)) {
    const rest = code.slice((match.index ?? 0) + match[0].length, (match.index ?? 0) + match[0].length + 300);
    const object = OBJECT_LABEL.exec(rest) ?? CONDITIONAL_OBJECT_LABEL.exec(rest);
    if (object) found.push(object[1] ?? object[2]);
  }
  return found;
}

/** True when a word after the first of a sentence is capitalised, proper names aside. */
function isTitleCase(label: string): boolean {
  let text = label;
  for (const { name: proper } of [...PROPER_NAMES].sort((a, b) => b.name.length - a.name.length)) {
    text = text.split(proper).join('x');
  }
  let sentenceStart = true;
  for (const token of text.match(/[A-Za-z][A-Za-z'’]*|[.!?]/g) ?? []) {
    if (/^[.!?]$/.test(token)) {
      sentenceStart = true;
      continue;
    }
    if (sentenceStart) {
      sentenceStart = false;
      continue;
    }
    if (/^[A-Z][a-z]/.test(token)) return true;
  }
  return false;
}

const labels = ROOTS.flatMap((root) => filesUnder(root)).flatMap((file) =>
  labelsIn(sourceOf(file)).map((text) => ({ file: name(file), text }))
);

describe('action labels are in sentence case (VI-011)', () => {
  it('reads the labels of every screen and component', () => {
    // A reader that found nothing would pass everything.
    expect(labels.length).toBeGreaterThan(400);
    expect(labels.map((label) => label.text)).toEqual(
      expect.arrayContaining(['Join your community', 'Submit appeal', 'Create listing', 'Open Trust Centre'])
    );
  });

  it('has no label in Title Case', () => {
    expect(labels.filter((label) => isTitleCase(label.text)).map((label) => `${label.file}: "${label.text}"`)).toEqual(
      []
    );
  });

  it('keeps a proper name only while a label uses it', () => {
    const unused = PROPER_NAMES.filter(({ name: proper }) => !labels.some((label) => label.text.includes(proper)));
    expect(unused.map((entry) => entry.name)).toEqual([]);
  });

  it('tells Title Case from a sentence', () => {
    for (const label of [
      'Write a Review',
      'Join Your Community',
      'Explore Diaspora (Limited Access)',
      'Next: Choose Origin',
      'Retry Verification (GPS)',
      'Filing Appeal...',
    ]) {
      expect([label, isTitleCase(label)]).toEqual([label, true]);
    }
    for (const label of [
      'Write a review',
      'Explore Diaspora (limited access)',
      'Next: choose origin',
      'Retry verification (GPS)',
      'Open Trust Centre',
      'Publish Local Alert',
      'Saved. Undo',
      'Get started',
    ]) {
      expect([label, isTitleCase(label)]).toEqual([label, false]);
    }
  });

  it('reads both arms of a conditional label and each action form', () => {
    const sample = `
      <Button label={busy ? 'Filing Appeal...' : 'Submit Appeal'} onPress={submit} />
      <ScreenHeader title="Draft" textAction={{ label: 'Save Draft', onPress: save }} />
      <ListState empty={{ title: 'None', action: { label: 'Create Event', onPress: create } }} />
      <ListState empty={{ title: 'None', action: allowed ? { label: 'Promote Something', onPress: go } : undefined }} />
      <EmptyState title="None" action={{ label: 'Clear Search', onPress: clear }} />
    `;
    expect(labelsIn(sample)).toEqual([
      'Filing Appeal...',
      'Submit Appeal',
      'Save Draft',
      'Create Event',
      'Promote Something',
      'Clear Search',
    ]);
  });
});
