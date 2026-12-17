/**
 * Actions are written in sentence case (VI-011; 17 Dec 2026).
 *
 * A button capitalises its first word and the proper names in it, as a sentence
 * does: "Join your community", "Submit appeal", "Open Trust Centre". Wave 1 set
 * most labels that way and left 24 in Title Case, so one screen could say
 * "Write a Review" beside "Report a problem" (fixed in #190).
 *
 * That first reader took only `Button` labels. The words of a plain text action,
 * a pressable holding a `Text`, went unread, and 21 of them were still in Title
 * Case: "Report Event to Community Moderators", "Change Photo", the tour's "Skip
 * Tour", Creator's quick actions ("Mark as Sold", "Archive Content"). They are
 * read now too.
 *
 * The reader is `lib/__tests__/support/sentence-case.ts`, shared with the titles
 * test, which also holds the proper-name list to what is still used.
 */
import path from 'path';
import { filesUnder, sourceOf } from '@/lib/__tests__/support/screen-files';
import { capitalisedActionsIn, isTitleCase, labelsIn, pressableWordsIn } from '@/lib/__tests__/support/sentence-case';

const SRC = path.join(process.cwd(), 'src');
const ROOTS = [path.join(SRC, 'app'), path.join(SRC, 'components')];
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

const sources = ROOTS.flatMap((root) => filesUnder(root)).map((file) => ({ file: name(file), source: sourceOf(file) }));
const labels = sources.flatMap(({ file, source }) => labelsIn(source).map((text) => ({ file, text })));
const pressed = sources.flatMap(({ file, source }) => pressableWordsIn(source).map((text) => ({ file, text })));

describe('actions are in sentence case (VI-011)', () => {
  it('reads the labels and the plain text actions of every screen and component', () => {
    // A reader that found nothing would pass everything.
    expect(labels.length).toBeGreaterThan(400);
    expect(pressed.length).toBeGreaterThan(150);
    expect(labels.map((label) => label.text)).toEqual(
      expect.arrayContaining(['Join your community', 'Submit appeal', 'Create listing', 'Open Trust Centre'])
    );
    expect(pressed.map((entry) => entry.text)).toEqual(expect.arrayContaining(['Change photo', 'Skip tour']));
  });

  it('has no label in Title Case', () => {
    expect(labels.filter((label) => isTitleCase(label.text)).map((label) => `${label.file}: "${label.text}"`)).toEqual(
      []
    );
  });

  it('has no plain text action in Title Case', () => {
    expect(pressed.filter((entry) => isTitleCase(entry.text)).map((entry) => `${entry.file}: "${entry.text}"`)).toEqual(
      []
    );
  });

  it('draws no text action in capitals', () => {
    // An `uppercase` class turned "View statement" into "VIEW STATEMENT" whatever the source said.
    const capitals = sources.flatMap(({ file, source }) => capitalisedActionsIn(source).map((text) => `${file}: "${text}"`));
    expect(capitals).toEqual([]);
    expect(
      capitalisedActionsIn('<Pressable onPress={go}><Text className="text-[11px] font-bold uppercase tracking-wider">Promote again</Text></Pressable>')
    ).toEqual(['Promote again']);
  });

  it('tells Title Case from a sentence', () => {
    for (const label of [
      'Write a Review',
      'Join Your Community',
      'Explore Diaspora (Limited Access)',
      'Next: Choose Origin',
      'Retry Verification (GPS)',
      'Filing Appeal...',
      'Copy Mon to Weekdays',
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
      'Copy Mon to weekdays',
      'Phone verification (SMS OTP)',
    ]) {
      expect([label, isTitleCase(label)]).toEqual([label, false]);
    }
  });

  it('reads both arms of a conditional label, each action form and plain text actions', () => {
    const sample = `
      <Button label={busy ? 'Filing Appeal...' : 'Submit Appeal'} onPress={submit} />
      <ScreenHeader title="Draft" textAction={{ label: 'Save Draft', onPress: save }} />
      <ListState empty={{ title: 'None', action: { label: 'Create Event', onPress: create } }} />
      <ListState empty={{ title: 'None', action: allowed ? { label: 'Promote Something', onPress: go } : undefined }} />
      <EmptyState title="None" action={{ label: 'Clear Search', onPress: clear }} />
      <TouchableOpacity onPress={skip}><Text className="text-xs">Skip Tour</Text></TouchableOpacity>
    `;
    expect(labelsIn(sample)).toEqual([
      'Filing Appeal...',
      'Submit Appeal',
      'Save Draft',
      'Create Event',
      'Promote Something',
      'Clear Search',
    ]);
    expect(pressableWordsIn(sample)).toEqual(['Skip Tour']);
  });
});
