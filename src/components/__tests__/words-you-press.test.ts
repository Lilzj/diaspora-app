/**
 * Words you press (VI-035; the owner's rule, 17 Dec 2026, written in brand-usage.md).
 *
 * - A word that opens something from inside a form or a sentence is a link, in
 *   the link colour: "Forgot password?", "Sign up".
 * - "See all", "View all" and a section heading's other open links ("See plans",
 *   "All billing") open a list or a page: neutral, sentence case, and followed by
 *   `ListRow`'s faint chevron, as a row that opens something is (VI-005).
 * - A word that goes back or dismisses is grey, never the link colour.
 *
 * Wave 3 drew open links neutral almost everywhere. Six places still did not:
 * - Wallet's "SEE ALL" was in the link colour, in capitals, with no chevron.
 * - The community page's section links were in the link colour, with no chevron.
 * - Community Life's sections, Creator's sections and the badge shelf were in capitals.
 * - Monetization's sections had no chevron.
 *
 * The reader takes the pressables whose words are written in place, and the
 * section components that draw a label they are given (listed below, each
 * checked to be read). Creator's section action is also a Show/Hide toggle, so
 * it draws no chevron; it is still neutral and in sentence case.
 */
import path from 'path';
import { filesUnder, sourceOf } from '@/lib/__tests__/support/screen-files';
import { withoutComments } from '@/lib/__tests__/support/source-text';

const SRC = path.join(process.cwd(), 'src');
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

interface Pressed {
  file: string;
  words: string;
  /** The Text's attributes: its class and style. */
  text: string;
  /** Everything inside the pressable. */
  body: string;
}

/** Every pressable whose content has a Text, with that Text's words and attributes. */
function pressablesIn(file: string, source: string): Pressed[] {
  const code = withoutComments(source);
  const found: Pressed[] = [];
  for (const match of code.matchAll(/<(TouchableOpacity|Pressable)\b/g)) {
    const close = code.indexOf(`</${match[1]}>`, (match.index ?? 0) + match[0].length);
    if (close < 0) continue;
    const body = code.slice((match.index ?? 0) + match[0].length, close);
    if (body.includes(`<${match[1]}`)) continue;
    for (const text of body.matchAll(/<Text\b([^>]*)>\s*([^<]*?)\s*<\/Text>/g)) {
      found.push({ file, words: text[2].trim(), text: text[1], body });
    }
  }
  return found;
}

const NEUTRAL = /text-content-secondary|tokens\.color\.text\.secondary/;
const GREY = /text-content-(?:secondary|muted)|tokens\.color\.text\.(?:secondary|muted|placeholder)/;
const LINK = /text-content-(?:link|brand)|tokens\.color\.text\.(?:link|brand)/;
const CAPITALS = /\buppercase\b|textTransform/;

/** A section component that draws an action label it is given, and whether that label only ever opens something. */
const SECTION_ACTIONS: { file: string; words: string; opens: boolean }[] = [
  { file: 'components/SectionHeader.tsx', words: '{seeAllLabel}', opens: true },
  { file: 'components/community/CommunityPrimitives.tsx', words: '{action}', opens: true },
  { file: 'components/monetization/MonetizationLayout.tsx', words: '{action.label}', opens: true },
  { file: 'app/automation/[id].tsx', words: '{action.label}', opens: true },
  { file: 'components/community-directory/CommunitySectionHeading.tsx', words: '{actionLabel}', opens: true },
  // "All analytics", and also "Show" and "Hide" on a challenge's leaderboard.
  { file: 'components/creator-economy/CreatorPrimitives.tsx', words: '{actionLabel}', opens: false },
];

const BACK = /^(?:back\b|go back|cancel|not now|skip|dismiss|maybe later|no thanks)/i;

const files = [...filesUnder(path.join(SRC, 'app')), ...filesUnder(path.join(SRC, 'components'))];
const pressed = files.flatMap((file) => pressablesIn(name(file), sourceOf(file)));

const openLinks = [
  ...pressed.filter((entry) => /^(?:see|view) all\b/i.test(entry.words)),
  ...pressed.filter((entry) =>
    SECTION_ACTIONS.some((section) => section.file === entry.file && section.words === entry.words)
  ),
];

function openLinkFaults(entry: Pressed, opens = true): string[] {
  const faults: string[] = [];
  if (!NEUTRAL.test(entry.text)) faults.push('not neutral');
  if (CAPITALS.test(entry.text)) faults.push('in capitals');
  if (opens && !entry.body.includes("name=\"chevron-forward\"")) faults.push('no chevron');
  return faults;
}

describe('words you press (VI-035)', () => {
  it('reads every open link, and each listed section component', () => {
    // A reader that found nothing would pass everything.
    expect(openLinks.length).toBeGreaterThanOrEqual(12);
    for (const section of SECTION_ACTIONS) {
      expect([section.file, pressed.some((entry) => entry.file === section.file && entry.words === section.words)]).toEqual([
        section.file,
        true,
      ]);
    }
  });

  it('draws every open link neutral, in sentence case, with the faint chevron', () => {
    const faults = openLinks.flatMap((entry) => {
      const section = SECTION_ACTIONS.find((item) => item.file === entry.file && item.words === entry.words);
      const found = openLinkFaults(entry, section ? section.opens : true);
      return found.length ? [`${entry.file} "${entry.words}": ${found.join(', ')}`] : [];
    });
    expect(faults).toEqual([]);
  });

  it('draws every word that goes back or dismisses grey, never the link colour', () => {
    // Plain words only: a pressable with a fill or an edge of its own is a button, whose
    // words follow its variant. Its opening tag ends at the first `>` that is not an arrow's.
    const openingTag = (entry: Pressed) => entry.body.slice(0, entry.body.search(/[^=]>/) + 2);
    const plainBack = pressed.filter((entry) => BACK.test(entry.words) && !/\b(?:bg-|border)/.test(openingTag(entry)));
    expect(plainBack.length).toBeGreaterThanOrEqual(8);
    const faults = plainBack
      .filter((entry) => !GREY.test(entry.text) || LINK.test(entry.text))
      .map((entry) => `${entry.file} "${entry.words}"`);
    expect(faults).toEqual([]);
  });

  it('draws Advertising\'s "Review queue" as an open link (17 Dec device pass)', () => {
    const queue = pressed.find((entry) => entry.file === 'app/monetization/campaigns/index.tsx' && entry.words === 'Review queue');
    expect(queue && openLinkFaults(queue)).toEqual([]);
  });

  it('keeps the sign-in links in the link colour', () => {
    const login = pressed.filter((entry) => entry.file === 'app/(auth)/login.tsx');
    for (const words of ['Forgot password?', 'Sign up']) {
      const link = login.find((entry) => entry.words === words);
      expect([words, link !== undefined && LINK.test(link.text)]).toEqual([words, true]);
    }
  });

  it('would have caught Wallet’s "SEE ALL"', () => {
    const wallet = pressablesIn(
      'app/wallet/index.tsx',
      `<TouchableOpacity onPress={open} accessibilityRole="button">
        <Text style={{ color: tokens.color.text.link }} className="text-[11px] font-bold uppercase tracking-wider">
          See all
        </Text>
      </TouchableOpacity>`
    );
    expect(openLinkFaults(wallet[0])).toEqual(['not neutral', 'in capitals', 'no chevron']);
  });
});
