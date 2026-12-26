/**
 * What is said about a buying request, wherever a listing is shown (24 Dec 2026).
 *
 * Somebody who is looking for something posts it like an item for sale: the server calls it `Wanted`, and it goes
 * through the same cards, pages and pins. They read it like one. Its budget stood there as a price, whoever posted it
 * was the seller, and once they had found one it had "sold".
 */
import { listingConditionWords } from '@/lib/domain/marketplace-categories';
import { valueWords } from '@/lib/domain/value-words';

type Intent = string | null | undefined;

/** The form and a list's cards call it "Buying Request"; the server, its page and the filter call it "Wanted". */
export const isBuyingRequest = (intent: Intent): boolean => intent === 'Buying Request' || intent === 'Wanted';

/** What a listing is for, in the form's words. */
export const listingIntentWords = (intent: string): string =>
  isBuyingRequest(intent) ? 'Buying request' : valueWords(intent);

/** Its amount is the most its owner would pay. */
export const describeBudget = (amount: number | null | undefined, currencySymbol: string): string =>
  amount ? `Up to ${currencySymbol}${amount}` : 'No budget given';

/** The condition of an item, or the least that somebody looking for one accepts. Empty when it does not apply. */
export function listingConditionLine({ intent, condition }: { intent: Intent; condition: string }): string {
  const words = listingConditionWords(condition);
  if (!isBuyingRequest(intent) || !words || words === 'New') return words;
  return words === 'For parts or repair' ? 'Any condition' : `${words} or better`;
}

/** Who a reader writes to. */
export const listingOwnerRole = (intent: Intent): 'buyer' | 'seller' => (isBuyingRequest(intent) ? 'buyer' : 'seller');

/** The server's word for where it stands. A request whose owner has found one is over, and nothing was sold. */
export const listingStatusWords = <Status extends string>(status: Status, intent: Intent): Status | 'Closed' =>
  status === 'Sold' && isBuyingRequest(intent) ? 'Closed' : status;
