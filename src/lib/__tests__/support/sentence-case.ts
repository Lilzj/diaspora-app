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
  { name: 'Guides', why: 'a tab' },
  { name: 'Settings', why: "the phone's Settings app" },
  { name: 'Privacy Policy', why: 'a document' },
  { name: 'Community Guidelines', why: 'a document' },
  { name: 'Local Alert', why: 'the feature, "Publish Local Alert"' },
  { name: 'Mon', why: 'Monday, in the opening-hours editor\'s "Copy Mon to weekdays"' },
];

/** True when a word after the first of a sentence is capitalised, proper names aside. */
export function isTitleCase(text: string): boolean {
  let rest = text;
  // Whole words only, so "Mon" leaves "Money" alone. Longest first: "Trust Centre" before a shorter name in it.
  for (const { name } of [...PROPER_NAMES].sort((a, b) => b.name.length - a.name.length)) {
    rest = rest.replace(new RegExp(`(?<![A-Za-z])${name}(?![A-Za-z])`, 'g'), 'x');
  }
  let sentenceStart = true;
  for (const token of rest.match(/[A-Za-z][A-Za-z'’]*|[.!?]/g) ?? []) {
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
  return tagsOf(code, TITLED).flatMap((tag) => {
    const value = attribute(tag, 'title');
    return value ? literalsOf(value) : [];
  });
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
