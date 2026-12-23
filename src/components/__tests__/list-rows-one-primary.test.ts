/**
 * A list draws no primary action on its rows (OD-2, VI-060; 14 Dec 2026).
 *
 * #156 checked this only where a `.map` in the same file drew the `Button`, and
 * only in the components no area guard reads. Nothing read the rows of the area
 * screens, the rows a FlashList or FlatList draws through `renderItem`, or the
 * buttons in a card that a row draws from another file. Read that way, six lists
 * drew an amber button on every row: a member's ownership offers ("Accept"), a
 * landlord's viewing requests ("Agree a time"), the moderators' deletion queue
 * ("Keep it open"), purchases and tenancies to rate, message requests
 * ("Accept"), and the organisations directory ("Follow"). They are outline
 * (VI-060). A followed organisation's "Following" is neutral, as `FollowButton`
 * draws a followed member, so the two states still look different.
 *
 * The reader first knew a list's `renderItem` only as an attribute. Community
 * Life's and Creator's screens hand theirs to a screen shell inside an object
 * (`list={{ renderItem: renderMember }}`), so 20 lists went unread while this
 * file said it held every list, and three drew an amber button on every row:
 * attendees' "Check in", members' "Approve" and "Reinstate", and volunteer
 * applicants' "Approve". They are outline too. A check below finds, from the
 * source text, every file that names a `renderItem` or `renderRow`, and fails if
 * the reader took no row from it.
 *
 * Wave 3i's note that the map's result list drew "View details" on every row was
 * wrong: the rows have no button, and View details is in the preview a selected
 * pin opens, once per screen. A check below holds both halves of that.
 *
 * A row may still draw a primary when something keeps it to one row at a time,
 * or when it is one of a set of buttons that makes one of its own primary. Each
 * is named below with the condition that does that, and fails if the condition
 * goes. The reader is `lib/__tests__/support/list-rows.ts`.
 */
import { readPrimaries, srcHost, type Primary, type SourceHost } from '@/lib/__tests__/support/list-rows';
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { withoutComments } from '@/lib/__tests__/support/source-text';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync: (p: string, enc: string) => string };
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

const SRC = path.join(process.cwd(), 'src');
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

/**
 * A primary a row draws, and what keeps it to one: `when` is one of the
 * conditions it is drawn under, or the condition that chooses its variant.
 */
const ALLOWED: { file: string; label: string; when: string; reason: string }[] = [
  // A form a row opens on one row at a time; its commit is that form's one action.
  {
    file: 'app/housing/viewings.tsx',
    label: '"Agree this time"',
    when: 'isScheduling',
    reason: 'the time form a landlord opens on one request',
  },
  {
    file: 'app/moderation/community-deletions.tsx',
    label: '"Send the decision"',
    when: 'isRefusing',
    reason: 'the reason form a moderator opens on one request',
  },
  {
    file: 'components/community-social/CommentThread.tsx',
    label: '"Post reply"',
    when: 'replyTo === comment.commentId',
    reason: 'the reply box opens under one comment',
  },
  {
    file: 'components/community-directory/CommunityGovernanceEditor.tsx',
    label: '{submitLabel}',
    when: 'editing',
    reason: 'the form a moderator opens on the rule they edit',
  },
  {
    file: 'components/creator/DraftCard.tsx',
    label: '"Save"',
    when: 'isEditingTitle',
    reason: 'renaming a draft opens a field and its Save on that one card',
  },
  // Drawn for one row only.
  {
    file: 'app/map/alerts.tsx',
    label: '"Read"',
    when: 'selected?.id === alert.id',
    reason: 'under the selected alert, as the map preview does for a selected pin',
  },
  {
    file: 'components/integrations/AddToCalendarSheet.tsx',
    label: '"Allow calendar access"',
    when: 'needsAccess',
    reason: "only the device's calendar asks for permission, so one section at most draws it (checked below)",
  },
  {
    file: 'components/community-social/PollBlock.tsx',
    label: '"Submit"',
    when: 'canVote',
    reason: "only with `onVote`, which only a post's own screen gives; a feed's card shows the poll (checked below)",
  },
  // A set of buttons that makes one of its own primary.
  {
    file: 'components/EmptyState.tsx',
    label: '{step.label}',
    when: "step.primary ? 'primary' : 'outline'",
    reason: "an empty state's steps, one of them the way forward",
  },
  {
    file: 'components/ContactActionRow.tsx',
    label: '{action.label}',
    when: "action.isPrimary ? 'primary' : 'outline'",
    reason: "a listing's Call, Message and Email, one of them the likely choice",
  },
  {
    file: 'components/verification/ReviewerRequests.tsx',
    label: '"Open the form"',
    when: "index === 0 ? 'primary' : 'outline'",
    reason: "the forms a member's reviewers wait for, the first of them primary",
  },
  {
    file: 'providers/notification-provider.tsx',
    label: '{btn.text}',
    when: 'idx === primaryIndex',
    reason: "an alert's answers: the first that is neither cancel nor destructive",
  },
];

/** Files that name `renderItem` or `renderRow` but hand no list one, and why. */
const NAMES_NO_LIST: Record<string, string> = {
  'components/layout/screen-list.tsx': 'names it among the FlashList props a screen hands its shell, as a type',
};

const allows = (entry: (typeof ALLOWED)[number], found: Primary) =>
  found.file === entry.file && found.label === entry.label && found.when.some((condition) => condition.includes(entry.when));

const host = (sources: Record<string, string>): SourceHost => ({
  files: Object.keys(sources).filter((file) => file.endsWith('.tsx')),
  read: (file) => sources[file] ?? null,
});

/** What the reader finds drawn per row in these sources, as `file:line label`. */
const perRow = (sources: Record<string, string>) =>
  readPrimaries(host(sources))
    .primaries.filter(({ row }) => row !== null)
    .map(({ file, line, label }) => `${file}:${line} ${label}`);

describe('the row reader', () => {
  it('knows a row however a list draws it', () => {
    // What a `.map` draws, and only that.
    expect(
      perRow({ 'app/a.tsx': 'const A = () => <View><Button label="Pay" />{rows.map((row) => <Button label="Go" />)}</View>;' })
    ).toEqual(['app/a.tsx:1 "Go"']);
    // What a list's renderItem draws, written inline or named.
    expect(perRow({ 'app/a.tsx': 'const A = () => <FlashList renderItem={({ item }) => <Button label="Go" />} />;' })).toEqual([
      'app/a.tsx:1 "Go"',
    ]);
    expect(
      perRow({
        'app/a.tsx': [
          'const renderItem = useCallback(({ item }) => <Row item={item} />, []);',
          'function Row() {',
          '  return <Button label="Go" />;',
          '}',
          'const A = () => <FlatList renderItem={renderItem} />;',
        ].join('\n'),
      })
    ).toEqual(['app/a.tsx:3 "Go"']);
    // Most lists make their renderItem inside the component (MapResultList).
    expect(
      perRow({
        'app/a.tsx': [
          'export function A() {',
          '  const renderItem = useCallback(({ item }) => <Row item={item} />, []);',
          '  return <FlashList renderItem={renderItem} />;',
          '}',
          'function Row() {',
          '  return <Button label="Go" />;',
          '}',
        ].join('\n'),
      })
    ).toEqual(['app/a.tsx:6 "Go"']);
    // Or handed to a screen shell inside an object (CommunityScreen's `list`): a
    // function the screen makes, one written there, one it imports, shorthand,
    // and a method.
    expect(
      perRow({
        'app/a.tsx': [
          'export function A() {',
          '  const renderMember = useCallback(({ item }) => <Button label="Approve" />, []);',
          '  return <Shell list={{ data, renderItem: renderMember }} />;',
          '}',
        ].join('\n'),
      })
    ).toEqual(['app/a.tsx:2 "Approve"']);
    expect(perRow({ 'app/a.tsx': 'const A = () => <Shell list={{ renderItem: () => <Button label="Go" /> }} />;' })).toEqual([
      'app/a.tsx:1 "Go"',
    ]);
    expect(
      perRow({
        'components/rows/Supporter.tsx': 'export function renderSupporter() {\n  return <Button label="Thank" />;\n}',
        'app/a.tsx': "import { renderSupporter } from '@/components/rows/Supporter';\nconst A = () => <Shell list={{ renderItem: renderSupporter }} />;",
      })
    ).toEqual(['components/rows/Supporter.tsx:2 "Thank"']);
    expect(
      perRow({
        'app/a.tsx': [
          'export function useTab() {',
          '  const renderItem = useCallback(() => <Button label="Go" />, []);',
          '  return useMemo(() => ({ data, renderItem }), [renderItem]);',
          '}',
        ].join('\n'),
      })
    ).toEqual(['app/a.tsx:2 "Go"']);
    expect(perRow({ 'app/a.tsx': 'const tab = { renderRow() { return <Button label="Go" />; } };' })).toEqual(['app/a.tsx:1 "Go"']);
    // A card a row draws from another file, through an index that re-exports it.
    expect(
      perRow({
        'components/cards/Offer.tsx': 'export function Offer() {\n  return <Button label="Accept" />;\n}',
        'components/cards/index.ts': "export { Offer } from './Offer';",
        'app/a.tsx': "import { Offer } from '@/components/cards';\nconst A = () => <View>{rows.map((row) => <Offer key={row} />)}</View>;",
      })
    ).toEqual(['components/cards/Offer.tsx:2 "Accept"']);
  });

  it('knows which of them are primary', () => {
    expect(perRow({ 'app/a.tsx': 'const A = () => <View>{rows.map(() => <Button label="Go" variant="outline" />)}</View>;' })).toEqual([]);
    // A variant a condition chooses, which can be primary on every row.
    expect(
      perRow({ 'app/a.tsx': `const A = () => <View>{rows.map((row) => <Button label="Go" variant={row.top ? 'primary' : 'outline'} />)}</View>;` })
    ).toEqual(['app/a.tsx:1 "Go"']);
    expect(perRow({ 'app/a.tsx': 'const A = () => <View>{rows.map(() => <IconButton icon="add" variant="primary" accessibilityLabel="Add" />)}</View>;' })).toEqual([
      'app/a.tsx:1 "Add"',
    ]);
    // A modal a row holds is a screen of its own.
    expect(perRow({ 'app/a.tsx': 'const A = () => <View>{rows.map(() => <Modal><Button label="Confirm" /></Modal>)}</View>;' })).toEqual([]);
  });

  it('says what a row draws its primary under', () => {
    const [found] = readPrimaries(
      host({ 'app/a.tsx': 'const A = () => <View>{open && rows.map((row) => (row.id === open ? <Button label="Save" /> : null))}</View>;' })
    ).primaries;
    // `open &&` is outside the row: it holds for every row or none.
    expect(found).toEqual(expect.objectContaining({ label: '"Save"', row: 'app/a.tsx:1 .map', when: ['row.id === open'] }));
  });
});

const READING = readPrimaries(srcHost());
const IN_ROW = READING.primaries.filter(({ row }) => row !== null);

describe('one primary action, not one per row (OD-2, VI-060)', () => {
  it('reads every screen and component', () => {
    // A reader that found no files would pass every check below.
    const { files } = srcHost();
    expect(files.length).toBeGreaterThanOrEqual(550);
    expect(files).toEqual(
      expect.arrayContaining(['app/map/alerts.tsx', 'app/housing/viewings.tsx', 'components/HousingCard.tsx', 'providers/notification-provider.tsx'])
    );
  });

  it('reaches the cards and rows the lists draw', () => {
    // The cards #156 named by hand, the rows behind a FlashList's renderItem,
    // and the map's result row.
    expect(READING.reached).toEqual(
      expect.arrayContaining([
        'components/HousingCard.tsx#HousingCard',
        'components/JobCard.tsx#JobCard',
        'components/ProviderCard.tsx#ProviderCard',
        'components/creator/DraftCard.tsx#DraftCard',
        'components/creator-economy/EconomyPanels.tsx#RewardCard',
        'components/creator-economy/ProgrammeCards.tsx#ChallengeTaskRow',
        'components/conversation/ConversationRequestCard.tsx#ConversationRequestCard',
        'components/maps/MapResultList.tsx#MapResultRow',
        // Rows handed to a screen shell inside an object: a function the screen
        // makes, one it imports, and one handed over as shorthand.
        'app/community-life/dashboard/members.tsx#renderMember',
        'components/community/CampaignSupporterRow.tsx#renderCampaignSupporter',
        'components/creator/organization/MembersTab.tsx#renderItem',
      ])
    );
  });

  it('takes rows from every renderItem and renderRow the app hands over, however it is written', () => {
    // Read one way only, 20 lists went unread. The source text names every one,
    // so a file that names one and gave the reader no row is a list it cannot read.
    const { files, read } = srcHost();
    const naming = files.filter((file) => /\brender(?:Item|Row)\b/.test(withoutComments(read(file) ?? '')));
    const taken = new Set(READING.renderers.map((site) => site.slice(0, site.indexOf(':'))));
    expect(naming.length).toBeGreaterThanOrEqual(60);
    expect(naming.filter((file) => !taken.has(file) && !(file in NAMES_NO_LIST))).toEqual([]);
    // Each file said to hand over none still names one, and still hands over none.
    expect(Object.keys(NAMES_NO_LIST).filter((file) => !naming.includes(file) || taken.has(file))).toEqual([]);
  });

  it("leaves a selected pin's View details to the preview, once per screen", () => {
    const preview = READING.primaries.find(({ file, label }) => file === 'components/maps/MapResultList.tsx' && label === '"View details"');
    expect(preview).toEqual(expect.objectContaining({ row: null }));
  });

  it('draws no primary action in the rows of a list', () => {
    const unexplained = IN_ROW.filter((found) => !ALLOWED.some((entry) => allows(entry, found)));
    expect(unexplained.map(({ file, line, label, row }) => `${file}:${line} ${label}, drawn per row by ${row}`)).toEqual([]);
  });

  it.each(ALLOWED.map((entry) => [`${entry.file} ${entry.label}: ${entry.reason}`, entry] as const))(
    'still holds what it allows: %s',
    (_label, entry) => {
      expect(IN_ROW.some((found) => allows(entry, found))).toBe(true);
    }
  );

  it("gives no feed's poll a way to vote, so its Submit stays on the post's own screen", () => {
    expect(READING.elements.filter(({ tag, attributes }) => tag === 'CommunityPostCard' && attributes.includes('onVotePoll'))).toEqual([]);
    // A row draws a poll only through the post card, which passes on what it is given.
    expect([...new Set(READING.elements.filter(({ tag }) => tag === 'PollBlock').map(({ file }) => file))]).toEqual([
      'components/community-social/CommunityPostCard.tsx',
    ]);
  });

  it("asks one calendar for permission, so one section at most offers to allow it", () => {
    const asking = filesUnder(path.join(SRC, 'lib', 'integrations', 'providers'))
      .filter((file) => /usesDevicePermission:\s*true/.test(withoutComments(fs.readFileSync(file, 'utf8'))))
      .map(name);
    expect(asking).toEqual(['lib/integrations/providers/device-calendar.ts']);
  });
});
