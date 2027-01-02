/**
 * Money's colour, as the owner settled it on 14 Dec 2026 (visual audit VI-076,
 * VI-072, VI-078).
 *
 * Money had no colour of its own: amber on job, housing and marketplace cards,
 * teal in Creator Studio and on community prices, green for "Free" and for
 * totals, ink in the wallet. The owner chose, from two options each:
 *
 * - **Teal only for a headline figure:** a balance, a points total, the wallet
 *   and points cards. Every price and amount in a list, card or row is ink, as
 *   `AmountDisplay` draws it, and green is for a credit that shows its "+", a
 *   signed change (VI-076).
 * - **One primary-action colour:** paying is never teal. The pay button on
 *   housing, marketplace and event pages, and the causes sheet's "Give with
 *   Diaspora", were the app's only teal primaries, white on teal (VI-072). Amber,
 *   the pay button made a second primary on each of those pages, so the owner
 *   chose to talk first: "Ask to view this property", "Message seller" and
 *   "Message organizer" stay the primary and paying is outline. "Give with
 *   Diaspora" is its sheet's one action, so it is the amber primary.
 * - **The wallet card is the same in both schemes:** forest teal with white
 *   words, as the points cards already were. Dark mode drew a plain card with an
 *   amber link (VI-078).
 *
 * The amber prices are held by the area guards, which list no money any more.
 */
import React from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider, fixedColours, palettes } from '@/design-system';
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { withoutComments } from '@/lib/__tests__/support/source-text';
import { readJsxColours } from '@/lib/__tests__/support/jsx-colours';
import { money } from '@/mocks/financial-data';
import type { Wallet } from '@/types/financial';

import { WalletBalanceCard } from '../financial/WalletBalance';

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
const code = (file: string) => withoutComments(fs.readFileSync(path.join(SRC, file), 'utf8'));

/** Every screen and component, as each file's code without its comments. */
const FILES = filesUnder(SRC)
  .filter((file) => /\.tsx?$/.test(file) && !/__tests__|[\\/]mocks[\\/]/.test(file))
  .map((file) => ({ file: name(file), text: withoutComments(fs.readFileSync(file, 'utf8')) }));

/** A status colour, teal or amber as a word, however a file writes it. */
const COLOURED =
  /\btext-(?:success|warning|error|info|primary|secondary)-|\bstatusColours\b|\bcolor\.(?:success|warning|error|info)\b|\bpalettes\.(?:primary|secondary)\b|\b(?:primary|secondary)\[\d+\]|\btext-money\b/;

/** Money's teal, however a file names it. */
const MONEY_TEAL = /\bcolor\.money\b|\b(?:text|bg|border)-money\b/;

/** The headline figures money's teal is for, by the line that draws each, and why. */
const HEADLINES: { file: string; match: string; count: number; reason: string }[] = [
  {
    file: 'app/creator/index.tsx',
    match: 'className="text-money text-2xl font-bold tracking-tight mt-1"',
    count: 2,
    reason: "Creator Studio's two totals: points, and money available",
  },
  {
    file: 'components/creator-economy/EconomyPanels.tsx',
    match: 'className="text-money text-4xl font-bold tracking-tight"',
    count: 1,
    reason: 'the balance available to withdraw',
  },
  { file: 'components/Text.tsx', match: "money: 'text-money',", count: 1, reason: "the `money` tone's definition" },
];

const occurrences = (text: string, match: string) => text.split(match).length - 1;

describe("money's teal", () => {
  it('reads the whole app', () => {
    // A walk that read nothing would pass everything below.
    expect(FILES.length).toBeGreaterThan(1000);
  });

  it('is only on a headline figure, each named', () => {
    const named = (file: string, line: string) =>
      HEADLINES.some((entry) => entry.file === file && line.includes(entry.match));
    const unexplained = FILES.flatMap(({ file, text }) =>
      text
        .split(/\r?\n/)
        .map((line, index) => ({ file, line: line.trim(), at: index + 1 }))
        .filter(({ line }) => MONEY_TEAL.test(line) && !named(file, line))
        .map(({ file: where, line, at }) => `${where}:${at} ${line}`)
    );
    expect(unexplained).toEqual([]);
  });

  it.each(HEADLINES.map((entry) => [`${entry.file}: ${entry.reason}`, entry] as const))(
    'still draws it: %s',
    (_label, entry) => {
      expect(occurrences(code(entry.file), entry.match)).toBe(entry.count);
    }
  );
});

describe('green on money', () => {
  it('is only a credit that shows its sign', () => {
    // Every `AmountDisplay` drawn green must also be `signed`. A total raised, a
    // grant awarded or "Received in total" were green with no "+": colour for a
    // total, where the rest of the app draws a total in ink.
    const unsigned = FILES.flatMap(({ file, text }) =>
      (text.match(/<AmountDisplay\b[^>]*?tone="credit"[^>]*?\/>/g) ?? [])
        .filter((tag) => !/\bsigned\b/.test(tag))
        .map((tag) => `${file}: ${tag.replace(/\s+/g, ' ')}`)
    );
    expect(unsigned).toEqual([]);

    // `LabelledAmount` cannot show a sign, so it never draws a credit green.
    const labelled = FILES.filter(({ text }) => /<LabelledAmount\b[^>]*?tone="credit"/.test(text)).map(({ file }) => file);
    expect(labelled).toEqual([]);
  });

  it('is never a price word: a listing type, a qualifier or a free price', () => {
    const card = code('components/MarketplaceCard.tsx');
    expect(card).not.toMatch(/text-(?:success|warning|info)-default/);
    expect(code('components/monetization/PriceTag.tsx')).not.toMatch(/success/);
    expect(code('app/marketplace/create.tsx')).not.toMatch(/text-success-default">\s*\(Negotiable\)/);
    // The listing's tag beside its price: the device found it green, its colour a
    // line above its word, where a search line by line did not.
    expect(code('app/marketplace/[id].tsx')).not.toMatch(/success[^\n]*\n\s*NEGOTIABLE/);
  });

  it('is never a price drawn in a status colour, teal or amber, anywhere', () => {
    // The checks above name the files #167 changed. The chat's context card drew
    // its listing's price in the warning colour and was in none of them (Wave 4b).
    // A signed figure is a credit or a debit, not a price, and keeps its colour.
    const coloured = FILES.filter(({ file }) => file.endsWith('.tsx')).flatMap(({ file, text }) =>
      readJsxColours(text, file)
        .filter((site) => /\{[^{}]*pric(?:e|ing)[^{}]*\}/i.test(site.content) && !/^[+\u2212-]/.test(site.content))
        .filter((site) => COLOURED.test(site.colour))
        .map((site) => `${file}: ${site.written} ${site.content}`)
    );
    expect(coloured).toEqual([]);
  });

  it('is a refund only with its "+"', () => {
    // Billing's refund row drew the amount green with no sign; Payment Result draws a
    // refund as a signed credit.
    expect(code('components/monetization/BillingRefundRow.tsx')).toMatch(/\+\{pricing\.format\(refund\.amount\)\}/);
  });
});

describe('paying', () => {
  it('is the shared Button, never teal, and outline beside the screen’s own primary', () => {
    const payment = code('components/financial/SubjectPayment.tsx');
    expect(payment).toMatch(/<Button\b[\s\S]*?icon="wallet-outline"/);
    expect(payment).not.toMatch(/secondary\[\d+\]|color\.money/);

    // Outline unless a screen asks otherwise, and none does: each leads with talking.
    expect(payment).toMatch(/variant = 'secondary',/);
    const primary = FILES.filter(({ text }) => /<SubjectPaymentButton\b[^>]*?variant="primary"/.test(text));
    expect(primary.map(({ file }) => file)).toEqual([]);
    const callers = FILES.filter(({ text }) => /<SubjectPaymentButton\b/.test(text)).map(({ file }) => file);
    expect(callers).toEqual(
      expect.arrayContaining(['app/housing/[id].tsx', 'app/marketplace/[id].tsx', 'components/community/EventEntryPayment.tsx'])
    );

    const causes = code('app/marketplace/donation-causes.tsx');
    expect(causes).toMatch(/<Button\s+label="Give with Diaspora"/);
    expect(causes).not.toMatch(/secondary\[\d+\]/);
  });
});

describe('the wallet card', () => {
  const wallet: Wallet = {
    walletId: 'w-1',
    accountId: 'a-1',
    walletType: 'Primary',
    ownerType: 'Personal',
    status: 'Active',
    currency: 'GBP',
    available: money(14750),
    pending: money(2200),
    reserved: money(0),
    lifetimeCredits: money(63400),
    lifetimeDebits: money(41950),
    entryCount: 27,
    lastEntryAt: new Date().toISOString(),
    statusReason: null,
  };

  const colourOf = (style: unknown) => StyleSheet.flatten(style as never)?.color;

  it.each(['light', 'dark'] as const)('is forest teal with white words in the %s scheme', (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    render(
      <ThemeProvider initialPreference={scheme}>
        <WalletBalanceCard wallet={wallet} onPressStatement={() => undefined} />
      </ThemeProvider>
    );

    // The card: the one view filled with forest teal.
    const teal = screen
      .UNSAFE_getAllByType(View)
      .filter((node) => StyleSheet.flatten(node.props.style)?.backgroundColor === palettes.secondary[500]);
    expect(teal).toHaveLength(1);

    // The balance, the amount still clearing and the link: white, in both.
    expect(colourOf(screen.getByLabelText(/available balance/i).props.style)).toBe(fixedColours.white);
    expect(colourOf(screen.getByLabelText(/still clearing/i).props.style)).toBe(fixedColours.white);
    expect(colourOf(screen.getByText('View statement').props.style)).toBe(fixedColours.white);
  });
});
