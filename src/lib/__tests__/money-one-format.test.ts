/**
 * An amount is written by `formatMoney` (VI-052; 17 Dec 2026).
 *
 * Revenue showed one empty wallet three ways: "Rs0.00" over a pending "0.00",
 * and "MUR 0.00" in the tiles below. The headline joined the server's symbol to
 * a number it formatted itself, the pending figure had no symbol to join, and
 * the summary's amounts, which arrive without one, fell back to the code. Twenty
 * other places joined `symbol ?? ''` to a number the same way: campaign targets,
 * membership prices, grant minimums, fees, and the Add money and Withdraw
 * confirmations.
 *
 * `formatMoney` owns the rule, through `currencyUnit`: the server's symbol, else
 * the platform's for a currency it seeds, else the code; a symbol that ends in a
 * letter is spaced, "Rs 0.00", as a code is. This reads every production file
 * for a currency symbol printed beside a number, outside `lib/domain/money.ts`.
 */
import path from 'path';
import { filesUnder, sourceOf } from './support/screen-files';
import { withoutComments } from './support/source-text';

const SRC = path.join(process.cwd(), 'src');
const name = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');

const JOINS: { shape: RegExp; what: string }[] = [
  { shape: /\.symbol\s*(?:\?\?|\|\|)\s*''/, what: "a symbol defaulted to '' for display" },
  { shape: /\{\s*[\w.?]+\.symbol\s*\}\s*\{\s*[\w.?]+\.amount\b/, what: '{x.symbol}{x.amount…} in JSX' },
  { shape: /\$\{\s*[\w.?]+\.symbol\s*\}\s*\$\{\s*[\w.?]+\.amount\b/, what: '${x.symbol}${x.amount…} in a template' },
];

function joinsIn(source: string): string[] {
  const code = withoutComments(source);
  return JOINS.filter(({ shape }) => shape.test(code)).map(({ what }) => what);
}

const files = filesUnder(SRC).filter((file) => name(file) !== 'lib/domain/money.ts');

describe('every amount is written by formatMoney (VI-052)', () => {
  it('reads every production file', () => {
    // A reader that found nothing would pass everything.
    expect(files.length).toBeGreaterThan(1000);
    expect(files.map(name)).toEqual(
      expect.arrayContaining(['components/creator-economy/EconomyPanels.tsx', 'app/wallet/withdraw.tsx'])
    );
  });

  it('finds no symbol joined to a number by hand', () => {
    const found = files.flatMap((file) => joinsIn(sourceOf(file)).map((what) => `${name(file)}: ${what}`));
    expect(found).toEqual([]);
  });

  it('would have caught the shapes it replaced', () => {
    for (const before of [
      "{available.symbol ?? ''}\n        {available.amount.toLocaleString(undefined, {",
      '{intent.amount.symbol}{intent.amount.amount.toFixed(intent.amount.exponent)}',
      '{withdrawal.net.symbol}\n              {withdrawal.net.amount.toFixed(withdrawal.net.exponent)}',
      "`${tier.price.symbol ?? ''}${tier.price.amount.toFixed(2)} a month`",
    ]) {
      expect([before, joinsIn(before).length > 0]).toEqual([before, true]);
    }
    for (const after of [
      'symbol: wire.symbol ?? null,',
      'label: `${fact.symbol} ${fact.code}`',
      '{formatMoney(available)}',
      '`${formatMoney(tier.price)} a month`',
    ]) {
      expect([after, joinsIn(after)]).toEqual([after, []]);
    }
  });
});
