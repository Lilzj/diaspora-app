// ─────────────────────────────────────────────────────────────────────────────
// What it costs to come to an event: as an organiser types it, as it is sent, and in words
//
// An event is free, or it has a price that people pay from their wallet into the organiser's, or it
// is paid for at the door. The last one has no amount: the server keeps none, and what it costs is
// said where the event is described.
// ─────────────────────────────────────────────────────────────────────────────

import { formatPrice, parseAmountInput } from '@/lib/domain/money';

/** The same on an event, a series and one date of it. */
export interface EntryCostWire {
  isFree?: boolean;
  /** For one person, in whole units of the currency. */
  entryPrice?: number | null;
  entryCurrency?: string | null;
}

export interface EntryCost {
  isFree: boolean;
  /** As typed. Empty when people pay at the door. */
  price: string;
  /** Empty until a price is typed. */
  currency: string;
}

export const FREE_ENTRY: EntryCost = { isFree: true, price: '', currency: '' };

/** `CommunityLifeLimits.MaxEntryPrice`. */
const MAX_ENTRY_PRICE = 999_999_999.99;

export const entryCostFrom = ({ isFree, entryPrice, entryCurrency }: EntryCostWire): EntryCost => ({
  isFree: isFree ?? true,
  price: entryPrice ? String(entryPrice) : '',
  currency: entryCurrency ?? '',
});

/** What was typed, as a number. Null when it is none. */
function amountOf({ price, currency }: EntryCost): number | null {
  // Three decimals are as many as any currency has. The server rounds to what this one has.
  const read = parseAmountInput(price, currency, 3);
  return read ? read.minorUnits / 1000 : null;
}

/** A price the server would refuse, said before the form is sent. */
export function entryCostProblem(cost: EntryCost): string | null {
  if (cost.isFree || !cost.price.trim()) return null;
  const amount = amountOf(cost);
  return amount === null || amount <= 0 || amount > MAX_ENTRY_PRICE
    ? 'The entry price must be a number above zero, or empty if people pay at the door.'
    : null;
}

/**
 * What goes out. Nought says that there is no price here: a change that leaves a price out leaves it
 * as it is, and so would an event that is paid for at the door from now on.
 */
export function entryCostToSend(cost: EntryCost): { isFree: boolean; entryPrice?: number; entryCurrency?: string } {
  if (cost.isFree) return { isFree: true };
  const entryPrice = amountOf(cost) ?? 0;
  return { isFree: false, entryPrice, ...(entryPrice > 0 ? { entryCurrency: cost.currency } : {}) };
}

/** What it costs, in words. */
export function entryCostWords({ isFree, entryPrice, entryCurrency }: EntryCostWire): string {
  if (isFree ?? true) return 'Free entry';
  return entryPrice ? `${formatPrice(entryPrice, entryCurrency)} per person` : 'Pay on the door';
}
