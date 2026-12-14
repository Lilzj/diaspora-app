/**
 * The shared components keep amber for one action and for progress (visual
 * audit, Wave 3, 14 Dec 2026).
 *
 * Each Wave 3 area guard reads its own area's screens and the component folders
 * that area owns. The components outside every one of those folders (the cards
 * every list draws, the pickers, the payment, wallet and creator kits,
 * Community's directory and social parts) were read by none, and the import
 * walk at the end of Wave 3i found amber in them that nothing had flagged.
 *
 * What they drew in amber that was neither: section labels and a selected
 * pin's category, "Try again", "Clear all", "Done", "Reply" and the other
 * actions in place, "See all" and the other "open" links (now neutral with
 * ListRow's chevron, not a "→"), "PINNED", a reviewer's initial, a version tag,
 * a reputation level, the advert preview's button, and an impressions chart. A
 * thread's AUTHOR mark was white on amber; it is a neutral pill. The payment
 * button kept its amber, as its screen's one primary action, but its label was
 * white on it (2.32:1); it is near-black, as `Button` draws it (OD-1).
 *
 * A list's card also drew a primary `Button` on every row: View details on every
 * home, Apply on every job, Continue on every draft, Redeem on every reward. They
 * are outline (VI-060); the screen keeps its one primary action.
 *
 * What is left is named below with its reason: progress, money and the wallet
 * card (whose colours are the owner's decision, VI-076 and VI-078), the map's own
 * drawing (VI-044, Wave 4), brand moments, and the primitives that define the
 * tones. Each must still be there: a fixed one is struck.
 */
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { blankComments, withoutComments } from '@/lib/__tests__/support/source-text';

// `@types/node` is not a dependency of this app, so these come through
// `require`, as in the other source-reading tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const ts = require('typescript') as typeof import('typescript');
const fs = require('fs') as {
  existsSync: (p: string) => boolean;
  readFileSync: (p: string, enc: string) => string;
};
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

const SRC = path.join(process.cwd(), 'src');
const at = (...parts: string[]) => path.join(SRC, ...parts);
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');
const read = (file: string) => fs.readFileSync(at(file), 'utf8');

/**
 * What an area guard already reads, the guard, and the words it names it by. Wave
 * 3i's guard was not on master when this was written: until its PR merges, its
 * folders are read by no guard, and this one leaves them to it.
 */
const AREA_READ: { path: string; guard: string; names: string }[] = [
  { path: 'components/automation', guard: 'automation-amber', names: "'components', 'automation'" },
  ...['screens/discover', 'conversation', 'guides', 'knowledge'].map((dir) => ({
    path: `components/${dir}`,
    guard: 'discovery-messaging-amber',
    names: `'${dir}'`,
  })),
  ...[
    'RecommendationCard',
    'NotificationBell',
    'NotificationItem',
    'SavedCollection',
    'SearchBar',
    'SectionHeader',
    'GuideCard',
    'GuideQualityBadge',
    'StartupNotificationPrompt',
  ].map((component) => ({ path: `components/${component}.tsx`, guard: 'discovery-messaging-amber', names: `'${component}'` })),
  { path: 'components/MarketplaceCard.tsx', guard: 'marketplace-amber', names: "'components/MarketplaceCard.tsx'" },
  { path: 'components/community', guard: 'organisations-events-amber', names: "'components', 'community'" },
  {
    path: 'components/screens/community-life-events',
    guard: 'organisations-events-amber',
    names: "'screens', 'community-life-events'",
  },
  ...['jobs', 'analytics', 'integrations', 'maps', 'settings', 'screens/housing-create'].map((dir) => ({
    path: `components/${dir}`,
    guard: 'jobs-housing-maps-amber',
    names: `'${dir}'`,
  })),
  { path: 'components/financial/SubjectPayment.tsx', guard: 'jobs-housing-maps-amber', names: "'SubjectPayment.tsx'" },
];

/** A guard whose PR had not merged when this was written. */
const PENDING = new Set(['jobs-housing-maps-amber']);

const readByAnArea = (file: string) =>
  AREA_READ.some((entry) => file === entry.path || file.startsWith(`${entry.path}/`));

/** Every component that no area guard reads. */
const AREA = filesUnder(at('components')).filter((file) => !readByAnArea(name(file)));

/**
 * Amber, however a file writes it: a class, a palette step, the brand or link
 * tone, the hex, or the brand text (`text.brand`, `content-link`), which is
 * primary-800 in light and amber itself in dark.
 */
const AMBER =
  /\b(?:text|bg|border|ring|fill|stroke|shadow|divide|decoration|placeholder)-primary-\d+|\bprimary(?:Palette)?\[\d+\]|tone="(?:brand|link)"|palettes\.primary\b|\btext\.(?:brand|link)\b|\bcontent-(?:brand|link)\b|#F59300|#FFA600/i;

/** Progress, which amber may mark (OD-2), in the forms that need no line of their own. */
const PROGRESS = [
  /<ActivityIndicator\b/, // loading
  /\btintColor=/, // pull to refresh
];

/** Amber left as it is, by the line it is on, and why. Each must still be there. */
const LEFT: { file: string; match: string; reason: string }[] = [
  // The primitives, which define the tones every call site reads (Wave 2).
  { file: 'components/Button.tsx', match: "primary: 'bg-primary-500 active:bg-primary-600',", reason: "Button's primary variant, near-black on amber (OD-1)" },
  { file: 'components/Button.tsx', match: "ghost: 'text-content-link',", reason: "Button's text action is brand text (Wave 2a)" },
  { file: 'components/Button.tsx', match: "return colours['content-link'];", reason: "Button's text action's icon, in its label's colour" },
  { file: 'components/IconButton.tsx', match: "primary: 'bg-primary-500 active:bg-primary-600',", reason: "IconButton's primary variant (OD-1)" },
  { file: 'components/Icon.tsx', match: "brand: 'content-brand',", reason: "Icon's tone names: a call site that uses one is read here" },
  { file: 'components/Icon.tsx', match: "link: 'content-link',", reason: "Icon's tone names: a call site that uses one is read here" },
  { file: 'components/Text.tsx', match: "brand: 'text-content-brand',", reason: "Text's tone names: a call site that uses one is read here" },
  { file: 'components/Text.tsx', match: "link: 'text-content-link',", reason: "Text's tone names: a call site that uses one is read here" },
  { file: 'components/StatusPill.tsx', match: "brand: 'text-content-brand',", reason: 'the brand tone: Promoted and Top creator only (Wave 2i)' },

  // The one primary action.
  {
    file: 'components/financial/PaymentReview.tsx',
    match: ': tokens.color.primary[500];',
    reason: "the payment's button: its screen's one primary action, near-black on amber as Button draws it",
  },

  // Money, whose colour is the owner's decision (VI-076, VI-078).
  {
    file: 'components/financial/WalletBalance.tsx',
    match: 'isDark ? tokens.color.primary[400] : fixedColours.white',
    reason: "the wallet card's View statement in dark: the card's identity between themes, VI-078",
  },
  { file: 'components/HousingCard.tsx', match: '{rentText()}</Text>', reason: 'the rent: money, VI-076' },
  { file: 'components/HousingCard.tsx', match: '<Text className="text-xl font-bold text-primary-500 mt-0.5">', reason: 'the rent: money, VI-076' },
  { file: 'components/JobCard.tsx', match: '{getSalaryDisplay()}', reason: 'the salary: money, VI-076' },
  { file: 'components/MapPreviewCard.tsx', match: '{selectedPin.priceText}', reason: "a pin's price: money, VI-076" },

  // The map's own drawing, whose dark style is Wave 4 (VI-044).
  { file: 'components/MapPreviewCard.tsx', match: 'fill="#F59300"', reason: "the map's centre mark: the map's drawing, VI-044" },

  // Brand moments.
  { file: 'components/explore/TourProvider.tsx', match: 'borderColor: palettes.primary[500],', reason: "the guided tour's spotlight ring: a brand moment" },
  { file: 'components/explore/TourProvider.tsx', match: 'shadowColor: palettes.primary[500],', reason: "the guided tour's spotlight ring: a brand moment" },
  { file: 'components/financial/PromotedBadge.tsx', match: 'tone="brand"', reason: 'Promoted, in the brand tone (Wave 2i)' },
  {
    file: 'components/monetization/PromotionPreview.tsx',
    match: 'style={{ borderColor: tokens.color.primary[500] }}',
    reason: "the promoted slot in a promotion's preview, marked as Promoted is: a brand moment",
  },
  {
    file: 'components/monetization/PromotionPreview.tsx',
    match: 'style={{ color: tokens.color.primary[600] }}',
    reason: "the promoted slot's label in a promotion's preview: a brand moment",
  },

  // Progress: step bars, meters and the figures beside them.
  { file: 'components/forms/WizardHeader.tsx', match: '<Text className="text-xs font-bold text-primary-500">', reason: "a wizard's step figure: progress" },
  { file: 'components/forms/WizardHeader.tsx', match: '(shown / total) * 100', reason: "a wizard's step bar: progress" },
  {
    file: 'components/explore/CoachMark.tsx',
    match: '<Text className="text-[11px] font-bold text-primary-500 uppercase tracking-widest">',
    reason: "the tour's step figure: progress",
  },
  { file: 'components/explore/CoachMark.tsx', match: "'w-4 bg-primary-500'", reason: "the tour's step dots: progress" },
  { file: 'components/explore/CoachMark.tsx', match: "'w-1.5 bg-primary-500/40'", reason: "the tour's step dots: progress" },
  { file: 'components/creator/DraftCard.tsx', match: '{draft.progressPercent}% · {draft.estimatedCompletion}', reason: "a draft's progress figure" },
  { file: 'components/creator/DraftCard.tsx', match: 'width: `${draft.progressPercent}%`', reason: "a draft's progress bar" },
  { file: 'components/creator/BadgeShelf.tsx', match: 'style={{ color: tokens.color.text.brand }}', reason: "a badge's progress figure" },
  {
    file: 'components/monetization/CampaignCard.tsx',
    match: 'backgroundColor: tokens.color.primary[500], width:',
    reason: "a campaign's spend of its budget: progress",
  },
  { file: 'components/monetization/UsageMeter.tsx', match: '? tokens.color.primary[500]', reason: "a plan's use of its allowance: progress" },
  {
    file: 'components/community-social/PollBlock.tsx',
    match: 'bg-primary-500" style={{ width:',
    reason: "an option's share of the votes, drawn as a bar: progress, as analytics' share bar",
  },
];

const LINES = AREA.flatMap((file) =>
  blankComments(fs.readFileSync(file, 'utf8'))
    // `\r?`: the checkout is CRLF.
    .split(/\r?\n/)
    .map((text, index) => ({ file: name(file), line: index + 1, text: text.trim() }))
    .filter(({ text }) => AMBER.test(text))
);

const isLeft = (file: string, text: string) => LEFT.some((entry) => entry.file === file && text.includes(entry.match));

describe('amber in the shared components', () => {
  it('reads every component no area guard reads', () => {
    // A sweep that found no files would pass every check below.
    expect(AREA.length).toBeGreaterThanOrEqual(170);
    expect(AREA.map(name)).toEqual(
      expect.arrayContaining([
        'components/HousingCard.tsx',
        'components/JobCard.tsx',
        'components/financial/PaymentReview.tsx',
        'components/community-social/CommentThread.tsx',
        'components/creator-economy/CreatorPrimitives.tsx',
        'components/forms/TownPicker.tsx',
      ])
    );
  });

  it.each(AREA_READ.map((entry) => [entry.path, entry] as const))('leaves %s to the guard that reads it', (_path, entry) => {
    expect(fs.existsSync(at(entry.path))).toBe(true);
    const guard = at('app', '__tests__', `${entry.guard}.test.ts`);
    if (fs.existsSync(guard)) {
      expect(fs.readFileSync(guard, 'utf8')).toContain(entry.names);
    } else {
      expect(PENDING.has(entry.guard)).toBe(true);
    }
  });

  it('knows amber however it is written', () => {
    for (const sample of [
      'className="text-xs font-bold text-primary-600"',
      'style={{ color: tokens.color.primary[600] }}',
      "className={active ? 'w-4 bg-primary-500/40' : ''}",
      '<Icon name="arrow-undo-outline" size="xs" tone="link" />',
      'style={{ color: tokens.color.text.brand }}',
      '<Text className="text-xs font-bold text-content-link">Restore</Text>',
      '<Circle fill="#F59300" />',
    ]) {
      expect(AMBER.test(sample)).toBe(true);
    }
    for (const sample of ['style={{ color: tokens.color.text.secondary }}', "primary: 'text-on-primary',", 'tone="primary"']) {
      expect(AMBER.test(sample)).toBe(false);
    }
  });

  it('is only progress, money, the map, brand moments and the primitives, each named', () => {
    const unexplained = LINES.filter(({ file, text }) => !PROGRESS.some((form) => form.test(text)) && !isLeft(file, text));
    expect(unexplained.map(({ file, line, text }) => `${file}:${line} ${text}`)).toEqual([]);
  });

  it.each(LEFT.map((entry) => [`${entry.file}: ${entry.reason}`, entry] as const))(
    'still has what it leaves: %s',
    (_label, entry) => {
      expect(LINES.some(({ file, text }) => file === entry.file && text.includes(entry.match))).toBe(true);
    }
  );
});

/** Each `<Button>` that draws the primary variant (no `variant`, or "primary"), and whether a list draws it per row. */
function primaryButtons(source: string): { label: string; line: number; inRow: boolean }[] {
  const file = ts.createSourceFile('component.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: { label: string; line: number; inRow: boolean }[] = [];
  const isPrimary = (value: import('typescript').JsxAttributeValue | undefined) => {
    const literal = value && ts.isJsxExpression(value) ? value.expression : value;
    return Boolean(literal && ts.isStringLiteral(literal) && literal.text === 'primary');
  };
  const visit = (node: import('typescript').Node, inRow: boolean): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'map') {
      // What `.map` draws, it draws once per row.
      visit(node.expression, inRow);
      node.arguments.forEach((argument) => visit(argument, true));
      return;
    }
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(file) === 'Button') {
      const attribute = (wanted: string) =>
        node.attributes.properties.find(
          (property): property is import('typescript').JsxAttribute =>
            ts.isJsxAttribute(property) && property.name.getText(file) === wanted
        );
      const variant = attribute('variant');
      if (!variant || isPrimary(variant.initializer)) {
        found.push({
          label: attribute('label')?.initializer?.getText(file) ?? '',
          line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
          inRow,
        });
      }
    }
    ts.forEachChild(node, (child) => visit(child, inRow));
  };
  visit(file, false);
  return found;
}

/** Cards a list draws once per row, and the primary action each may still show. */
const ROW_CARDS: [string, string[]][] = [
  ['components/HousingCard.tsx', []],
  ['components/JobCard.tsx', []],
  ['components/ProviderCard.tsx', []],
  // Renaming a draft opens a field and its Save on that one card.
  ['components/creator/DraftCard.tsx', ['"Save"']],
  ['components/creator-economy/EconomyPanels.tsx', []],
  ['components/creator-economy/ProgrammeCards.tsx', []],
];

describe('one primary action, not one per row (OD-2, VI-060)', () => {
  it('knows a primary Button, and whether it is drawn per row', () => {
    expect(primaryButtons('<View>{rows.map((row) => <Button label="Go" onPress={() => go(row)} />)}</View>')).toEqual([
      { label: '"Go"', line: 1, inRow: true },
    ]);
    expect(primaryButtons('<Button label="Pay" variant="primary" />')).toEqual([{ label: '"Pay"', line: 1, inRow: false }]);
    expect(primaryButtons('<View>{rows.map(() => <Button label="Go" variant="outline" />)}</View>')).toEqual([]);
    // A row that is the one primary when a condition says so (EmptyState's steps).
    expect(primaryButtons('<View>{steps.map((s) => <Button label="Go" variant={s.primary ? "primary" : "outline"} />)}</View>')).toEqual([]);
  });

  it('reads the primary actions it allows', () => {
    // A reader that found no Button would pass the checks below.
    const files = AREA.filter((file) => primaryButtons(fs.readFileSync(file, 'utf8')).length > 0).map(name);
    expect(files).toEqual(
      expect.arrayContaining(['components/forms/WizardFooter.tsx', 'components/creator/sections/WorkspaceSection.tsx'])
    );
  });

  it('draws no primary action in the rows of a list', () => {
    const perRow = AREA.flatMap((file) =>
      primaryButtons(fs.readFileSync(file, 'utf8'))
        .filter(({ inRow }) => inRow)
        .map(({ label, line }) => `${name(file)}:${line} ${label}`)
    );
    expect(perRow).toEqual([]);
  });

  it.each(ROW_CARDS)('a card a list draws per row offers no primary action: %s', (file, allowed) => {
    expect(
      primaryButtons(read(file))
        .map(({ label }) => label)
        .filter((label) => !allowed.includes(label))
    ).toEqual([]);
  });
});

describe('a reputation level (Wave 3a)', () => {
  it.each(['community_expert', 'trusted_contributor'])('is neutral on a trust badge, as ReputationBadge draws it: %s', (id) => {
    const BADGE = withoutComments(read('components/CommunityTrustBadge.tsx'));
    const entry = BADGE.slice(BADGE.indexOf(`id: '${id}'`)).split('});')[0];
    expect(entry).toContain("textColor: 'text-content-secondary'");
    expect(entry).toContain("iconTone: 'secondary'");
  });
});
