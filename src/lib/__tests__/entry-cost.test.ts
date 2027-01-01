/** What it costs to come to an event, as typed, as sent and in words (1 Jan 2027). */
import {
  entryCostFrom,
  entryCostProblem,
  entryCostToSend,
  entryCostWords,
  FREE_ENTRY,
  type EntryCost,
} from '../community/entry-cost';

const paid = (price: string, currency = 'MUR'): EntryCost => ({ isFree: false, price, currency });

describe('what is sent', () => {
  it.each([
    ['a free one', FREE_ENTRY, { isFree: true }],
    ['a price that was typed and then switched off', { ...paid('500'), isFree: true }, { isFree: true }],
    ['a price', paid('500'), { isFree: false, entryPrice: 500, entryCurrency: 'MUR' }],
    ['a price as people write it', paid(' 1,250.50 '), { isFree: false, entryPrice: 1250.5, entryCurrency: 'MUR' }],
    ['a price as people write it elsewhere', paid('1 250,50'), { isFree: false, entryPrice: 1250.5, entryCurrency: 'MUR' }],
    // Nought, because a change that leaves the price out leaves the old one in place.
    ['paid at the door', paid(''), { isFree: false, entryPrice: 0 }],
  ])('%s', (_what, cost, sent) => {
    expect(entryCostToSend(cost)).toEqual(sent);
  });
});

describe('a price the server would refuse', () => {
  it.each(['ten', '0', '-5', '1000000000'])('is one: %s', (price) => {
    expect(entryCostProblem(paid(price))).toMatch(/number above zero/);
  });

  it.each([FREE_ENTRY, paid(''), paid('  '), paid('0.50', 'GBP'), paid('999,999,999.99'), { ...paid('ten'), isFree: true }])(
    'is not one: %j',
    (cost) => {
      expect(entryCostProblem(cost)).toBeNull();
    }
  );
});

describe('in words', () => {
  it.each([
    [{ isFree: true }, 'Free entry'],
    // A server that says nothing of it has never had a paid one.
    [{}, 'Free entry'],
    [{ isFree: false }, 'Pay on the door'],
    [{ isFree: false, entryPrice: null, entryCurrency: null }, 'Pay on the door'],
    [{ isFree: false, entryPrice: 500, entryCurrency: 'MUR' }, 'Rs 500 per person'],
    [{ isFree: false, entryPrice: 12.5, entryCurrency: 'GBP' }, '£12.50 per person'],
  ])('%j', (cost, words) => {
    expect(entryCostWords(cost)).toBe(words);
  });
});

it('gives a form back what the event says', () => {
  expect(entryCostFrom({ isFree: false, entryPrice: 12.5, entryCurrency: 'GBP' })).toEqual(paid('12.5', 'GBP'));
  expect(entryCostFrom({ isFree: false, entryPrice: null, entryCurrency: null })).toEqual(paid('', ''));
  expect(entryCostFrom({})).toEqual(FREE_ENTRY);
});
