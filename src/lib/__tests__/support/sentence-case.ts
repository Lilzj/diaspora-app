/**
 * Sentence case, read from source (VI-011; screen titles 17 Dec 2026).
 *
 * The brand writes a button and a title as a sentence: the first word and proper
 * names capitalised, nothing else. `sentence-case-actions.test.ts` reads the
 * labels and `sentence-case-titles.test.ts` the titles; both share this reader.
 */
import { withoutComments } from './source-text';

/** Names that keep their capitals wherever they stand. Each must still be used (checked in the titles test). */
export const PROPER_NAMES: { name: string; why: string }[] = [
  { name: 'Diaspora', why: 'the product' },
  { name: 'Trust Centre', why: 'a place in the app' },
  { name: 'Knowledge Hub', why: 'a place in the app' },
  { name: 'Community Life', why: 'a place in the app' },
  { name: 'Creator Studio', why: 'a place in the app' },
  { name: 'Creator Academy', why: 'a place in the app' },
  { name: 'Discover', why: 'a tab' },
  { name: 'Explore', why: 'a place in the app, the guided walkthroughs: "Open Explore"' },
  { name: 'Guides', why: 'a tab' },
  { name: 'Settings', why: "the phone's Settings app" },
  { name: 'Privacy Policy', why: 'a document' },
  { name: 'Community Guidelines', why: 'a document' },
  { name: 'Local Alert', why: 'the feature, "Publish Local Alert"' },
  { name: 'Mon', why: 'Monday, in the opening-hours editor\'s "Copy Mon to weekdays"' },
  { name: 'Terms of Service', why: 'a document' },
  { name: 'Google Maps', why: "Google's product" },
  { name: 'FaceID', why: "Apple's name for face unlock" },
  { name: 'WebAuthn', why: 'a web standard' },
  { name: 'Wallet', why: 'a place in the app (a section of the profile tab)' },
  { name: 'Grow', why: 'a place in the app (a section of the profile tab)' },
  { name: 'Analytics', why: 'a place in the app (a section of the profile tab)' },
  { name: 'Twitter', why: 'the service, beside its new name X' },
  { name: 'Google Calendar', why: "Google's product, a calendar the app writes to" },
  { name: 'Apple Calendar', why: "Apple's app, the device calendar on an iPhone" },
  { name: 'Diaspora Platform Ltd', why: 'the company, in the copyright line' },
];

/** Proper names out of the way, each as one lower-case word. */
function withoutNames(text: string): string {
  let rest = text;
  // Whole words only, so "Mon" leaves "Money" alone. Longest first: "Trust Centre" before a shorter name in it.
  for (const { name } of [...PROPER_NAMES].sort((a, b) => b.name.length - a.name.length)) {
    rest = rest.replace(new RegExp(`(?<![A-Za-z])${name}(?![A-Za-z])`, 'g'), 'x');
  }
  return rest;
}

/**
 * What starts a new phrase: the end of a sentence, and the separators the app
 * writes between parts of one line ("Payment · Yesterday", "Location: On", a line
 * break). The word after one may take a capital; the word after that may not.
 */
const PHRASE_END = /^[.!?·•|:—\n]$/;
/** A word is a token, and so is a number: "8 Hours" starts with "8". A `/` joins ("Africa/Lagos"). */
const TOKENS = /[A-Za-z0-9][A-Za-z0-9'’/]*|[.!?·•|:—\n]/g;

/** True when a word after the first of a sentence is capitalised, proper names aside. */
export function isTitleCase(text: string): boolean {
  let sentenceStart = true;
  for (const token of withoutNames(text).match(TOKENS) ?? []) {
    if (PHRASE_END.test(token)) {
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

/**
 * Two or more capitalised words in a row inside a sentence: "our Hyperlocal
 * Discovery Engine", "Turn on "Show Expired Alerts"". A sentence may name one
 * thing with a capital ("Open Help in Settings"); a run of them is Title Case.
 * Quotes end a phrase, as a quoted label starts its own.
 */
export function titlePhrasesIn(text: string): string[] {
  const runs: string[] = [];
  let run: string[] = [];
  let sentenceStart = true;
  const close = () => {
    if (run.length >= 2) runs.push(run.join(' '));
    run = [];
  };
  for (const token of withoutNames(text).match(/[A-Za-z0-9][A-Za-z0-9'’/]*|[.!?·•|:—\n"“”]/g) ?? []) {
    if (/^[.!?·•|:—\n"“”]$/.test(token)) {
      close();
      sentenceStart = true;
      continue;
    }
    if (sentenceStart) {
      sentenceStart = false;
      continue;
    }
    if (/^[A-Z][a-z]/.test(token)) run.push(token);
    else close();
  }
  close();
  return runs;
}

const QUOTED = /"([^"\n]+)"|'([^'\n]+)'/g;

/** The literal strings in an attribute's value: `"…"`, or every quoted arm of `{…}`. */
function literalsOf(value: { plain?: string; expression?: string }): string[] {
  if (value.plain !== undefined) return [value.plain];
  return [...(value.expression ?? '').matchAll(QUOTED)].map((quoted) => quoted[1] ?? quoted[2]);
}

/** The opening tag of each element named `names`, up to its first `/>` or 2,000 characters. */
function tagsOf(code: string, names: string[]): string[] {
  const opening = new RegExp(`<(?:${names.join('|')})\\b`, 'g');
  return [...code.matchAll(opening)].map((match) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = code.indexOf('/>', start);
    return code.slice(start, end < 0 ? start + 2000 : end);
  });
}

function attribute(tag: string, name: string): { plain?: string; expression?: string } | null {
  const found = new RegExp(`\\b${name}=(?:"([^"]+)"|\\{([^}]*)\\})`).exec(tag);
  if (!found) return null;
  return found[1] !== undefined ? { plain: found[1] } : { expression: found[2] };
}

export const BUTTONS = ['Button', 'PrimaryButton', 'SecondaryButton', 'SubjectPaymentButton'];

const ACTION = /\b(?:textAction|action)\s*(?::|=\{)/g;
const OBJECT_LABEL = /^\s*\{\s*label\s*:\s*(?:"([^"\n]+)"|'([^'\n]+)')/;
const CONDITIONAL_OBJECT_LABEL = /^[^?{},;]*\?\s*\{\s*label\s*:\s*(?:"([^"\n]+)"|'([^'\n]+)')/;

/** The literal labels in a file's source, buttons first, then the action objects. */
export function labelsIn(source: string): string[] {
  const code = withoutComments(source);
  const found = tagsOf(code, BUTTONS).flatMap((tag) => {
    const value = attribute(tag, 'label');
    return value ? literalsOf(value) : [];
  });
  for (const match of code.matchAll(ACTION)) {
    const after = (match.index ?? 0) + match[0].length;
    const rest = code.slice(after, after + 300);
    const object = OBJECT_LABEL.exec(rest) ?? CONDITIONAL_OBJECT_LABEL.exec(rest);
    if (object) found.push(object[1] ?? object[2]);
  }
  return found;
}

/** What draws a screen's or a section's title. */
export const TITLED = [
  'ScreenHeader',
  'WizardHeader',
  'GroupScopeHeader',
  'CommunityScreen',
  'CreatorScreen',
  'Shell',
  'MonetizationShell',
  'Section',
  'MonetizationSection',
  'SectionHeader',
  'CommunitySectionHeading',
];

/** The literal titles in a file's source, from the components in `TITLED`. */
export function titlesIn(source: string): string[] {
  const code = withoutComments(source);
  return tagsOf(code, TITLED).flatMap((tag) =>
    // A header's subtitle too: "Guided Product Tours" sat under "Explore Diaspora".
    // And a wizard's `name`, which `WizardProgress` draws: "Create Community Guide".
    ['title', 'subtitle', 'name'].flatMap((name) => {
      const value = attribute(tag, name);
      return value ? literalsOf(value).filter((text) => !text.trim().endsWith('.')) : [];
    })
  );
}

/** Props that carry words on the other components: a field's label, a row's or a notice's title. */
const WORD_PROPS = ['label', 'title', 'hint', 'subtitle', 'message', 'description'];

/**
 * Short words passed as a literal prop to a component that is not a button or a
 * screen title (those are read above): an `Input`'s label, a `ListRow`'s title,
 * a `Notice`'s title, a chip's label. 2 to 7 words, no full stop. 60 of these
 * were in Title Case ("Email Address", "Find Services", "Contact Us"), so login
 * said "Email address" over register's "Email Address". A placeholder is left
 * out: it holds an example value, and those are full of place names.
 */
export function propTextsIn(source: string): string[] {
  const code = withoutComments(source);
  const skip = new Set([...BUTTONS, ...TITLED]);
  const found: string[] = [];
  for (const match of code.matchAll(/<([A-Z]\w*)\b/g)) {
    if (skip.has(match[1])) continue;
    const start = (match.index ?? 0) + match[0].length;
    // The tag ends at its first `>` that is not an arrow's: `onClose={() => …}`
    // ended it early and hid every prop after it ("Filter by Country", 18 Dec).
    const rest = code.slice(start, start + 2000);
    const close = /[^=]>/.exec(rest);
    const tag = close ? rest.slice(0, close.index + 1) : rest;
    for (const name of WORD_PROPS) {
      const value = new RegExp(`\\b${name}="([^"]+)"`).exec(tag);
      if (!value) continue;
      const words = value[1].split(/\s+/).filter(Boolean);
      if (words.length >= 2 && words.length <= 7 && !value[1].trim().endsWith('.')) found.push(value[1]);
    }
  }
  return found;
}

/**
 * The words of each pressable whose content is text: a `TouchableOpacity` or a
 * `Pressable` holding a `Text` written as a literal ("Change photo", "Skip tour").
 * VI-011's first reader took only `Button` labels, and 21 of these were left in
 * Title Case.
 */
export function pressableWordsIn(source: string): string[] {
  const code = withoutComments(source);
  const found: string[] = [];
  for (const match of code.matchAll(/<(TouchableOpacity|Pressable)\b/g)) {
    const close = code.indexOf(`</${match[1]}>`, (match.index ?? 0) + match[0].length);
    if (close < 0) continue;
    const body = code.slice((match.index ?? 0) + match[0].length, close);
    if (body.includes(`<${match[1]}`)) continue;
    for (const text of body.matchAll(/<Text\b[^>]*>([^<{]*)<\/Text>/g)) {
      const words = text[1].trim();
      if (words) found.push(words);
    }
  }
  return found;
}

/**
 * Short words a screen draws as a literal `Text`: 2 to 7 words that do not end
 * in a full stop, so a heading, a field's label or a card's title, not a
 * sentence. A `Text` with an `uppercase` class is left out: it is drawn in
 * capitals whatever its source says. 96 of these were in Title Case after the
 * titles and buttons were done ("Trusted Devices", "Email Address", "Current
 * Residence"); the device pass of 17 Dec found them.
 */
export function shortTextsIn(source: string): string[] {
  const code = withoutComments(source);
  const found: string[] = [];
  for (const text of code.matchAll(/<Text\b([^>]*)>([^<{]+)<\/Text>/g)) {
    if (/\buppercase\b/.test(text[1])) continue;
    const words = text[2].split(/\s+/).filter(Boolean);
    const joined = words.join(' ');
    if (words.length >= 2 && words.length <= 7 && !joined.endsWith('.')) found.push(joined);
  }
  return found;
}

/**
 * The words of each text action drawn in capitals: a pressable whose one `Text`
 * has an `uppercase` class. "VIEW STATEMENT", "PROMOTE AGAIN" and 37 more read
 * as shouting beside every sentence-case button; the source said "View
 * statement", so the label guard could not see it.
 */
export function capitalisedActionsIn(source: string): string[] {
  const code = withoutComments(source);
  const found: string[] = [];
  for (const match of code.matchAll(/<(TouchableOpacity|Pressable)\b/g)) {
    const close = code.indexOf(`</${match[1]}>`, (match.index ?? 0) + match[0].length);
    if (close < 0) continue;
    const body = code.slice((match.index ?? 0) + match[0].length, close);
    if (body.includes(`<${match[1]}`)) continue;
    const texts = [...body.matchAll(/<Text\b([^>]*)>([^<{]+)<\/Text>/g)];
    if (texts.length === 1 && /\buppercase\b/.test(texts[0][1])) found.push(texts[0][2].trim());
  }
  return found;
}

/**
 * Words a wizard declares rather than draws: the name of a field its gate says
 * is missing (`{ label: 'Event title', ok: … }`) and the steps of its progress
 * (`const STEPS = [...]`). They reach the member in the gate's message and over
 * each step. 23 were in Title Case ("Event Title", "Document ID Number", "Basic
 * Info") while the fields above them had been set in sentence case.
 */
export function declaredWordsIn(source: string): string[] {
  const code = withoutComments(source);
  const found = [...code.matchAll(/\{\s*label:\s*'([^']+)',\s*ok:/g)].map((match) => match[1]);
  // `const steps` too: the listing, guide and business wizards name theirs in lower case.
  for (const steps of code.matchAll(/const (?:STEPS|steps)\s*=\s*\[([^\]]+)\]/g)) {
    for (const step of steps[1].matchAll(/'([^']+)'/g)) found.push(step[1]);
  }
  return found;
}

/** A data list's word, under a key whose words a member reads. */
const LIST_WORD = /\b(?:label|title|text|subtitle|heading)\s*:\s*(?:'([^'\n]+)'|"([^"\n]+)")/g;
/** Both arms of one written as a choice: `label: pinned ? 'Unpin Conversation' : 'Pin Conversation'`. */
const LIST_CHOICE = /\b(?:label|title|text|subtitle|heading)\s*:\s*[^'"\n?,]+\?\s*'([^'\n]+)'\s*:\s*'([^'\n]+)'/g;

/**
 * Words written in a data list rather than drawn in JSX: a dialog's title and
 * its buttons (`showAlert({ title: 'Your Listing', buttons: [{ text: 'Mark as
 * Read' }] })`), a chip's or a sort's `{ label: … }`, a card's `{ title: … }`.
 * They reach the member like any other word, but no reader above looked at
 * them: 171 were in Title Case on 18 Dec 2026. 2 to 7 words with no full stop,
 * as for the other short words.
 */
export function listWordsIn(source: string): string[] {
  const code = withoutComments(source);
  const texts = [
    ...[...code.matchAll(LIST_WORD)].map((match) => match[1] ?? match[2]),
    ...[...code.matchAll(LIST_CHOICE)].flatMap((match) => [match[1], match[2]]),
  ];
  return texts.filter((text) => {
    const words = text.split(/\s+/).filter(Boolean);
    return words.length >= 2 && words.length <= 7 && !text.trim().endsWith('.');
  });
}

/** A map from a code to the words for it: `const X: Record<…, string> = { … }`. */
const LABEL_MAP = /\bconst \w+\s*:\s*(?:Readonly<)?Record<[^=>]+,\s*string>>?\s*=\s*\{([^}]*)\}/g;

/**
 * The words of each label map: a badge's name for its code, a level's, a fixed
 * value's ("Community Expert" for `CommunityExpert`, "Like new" for 'Like New').
 * Only maps to `string`: one typed to a domain union holds values, not words.
 */
export function labelMapWordsIn(source: string): string[] {
  const code = withoutComments(source);
  return [...code.matchAll(LABEL_MAP)].flatMap((map) =>
    [...map[1].matchAll(/:\s*'([^'\n]+)'/g)].map((value) => value[1])
  );
}
