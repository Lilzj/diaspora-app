/**
 * Where an owner's own listing or home stands, and the one way to put it on offer (24 Dec 2026).
 *
 * Either could be published only as the last step of creating it. One whose publication was refused, one that ran
 * out after its 60 days, one restored from the archive and a home whose tenants had left could not be shown to
 * anybody again. The page of each has one button for it now, and these are its rules and its words.
 *
 * The rules are the server's (`MarketplaceListing.Publish`, `HousingListing.EnsurePublishable`), read so that no
 * button is offered that would always be refused. The server still decides: what is missing, and anything read
 * wrongly here, comes back in its own words.
 *
 * One in the archive comes back as a draft and is published after that. The server keeps the two steps apart, so
 * that its owner looks at the price and the photos before anybody else does.
 *
 * A job has rules and words of its own (`ownerActionsFor` in `job-detail-api.ts`, and `job-offer.ts`).
 */
import { statusOf } from '@/lib/analytics/owner-holdings';
import { publishHousingListing } from '@/lib/api/housing-listings-api';
import { problemDetail, publishMarketplaceListing } from '@/lib/api/marketplace-listings-api';
import { performWorkspaceAction, type WorkspaceActionResult } from '@/lib/creator/workspace-actions';
import { isBuyingRequest } from '@/lib/domain/buying-request';
import { dateWords } from '@/lib/domain/date-words';
import type { HousingListing } from '@/types/housing';
import type { MarketplaceListing } from '@/types/marketplace';

export type OfferKind = 'Marketplace' | 'Housing';

/** `publish` is for a draft, `putBack` for one that has been on offer, `restore` for one in the archive. */
export type OfferMove = 'publish' | 'putBack' | 'restore';

export interface OwnerOffer {
  /** Where it stands, with until when it is shown. */
  standing: string;
  /** What the button does, or null when there is nothing to press. */
  move: OfferMove | null;
  /** What putting it on offer says or means besides, for the question before it. */
  note?: string;
  /** Set for a buying request, which is a listing with nothing on offer. */
  noun?: 'request';
  /** Set while it is on offer, which is when it can be promoted. A buying request never is. */
  isOnOffer?: true;
}

const NOUN: Record<OfferKind, string> = { Marketplace: 'item', Housing: 'home' };

const hasPassed = (moment: string | null | undefined, now: Date): boolean =>
  moment ? new Date(moment).getTime() <= now.getTime() : false;

/** `Flagged` is still shown while our team looks at it. */
const isHiddenByStaff = (state: string | null | undefined): boolean => state === 'Hidden' || state === 'Suspended';

const inArchive = (noun: string): OwnerOffer => ({
  standing: `This ${noun} is in your archive. Only you can see it.`,
  move: 'restore',
});

const hidden = (noun: string): OwnerOffer => ({
  standing: `Our team has hidden this ${noun}, so nobody else can see it for now.`,
  move: null,
});

const draft = (noun: string): OwnerOffer => ({
  standing: `Only you can see this ${noun}. Publish it to put it on offer.`,
  move: 'publish',
});

function ranOut(until: string | null | undefined, now: Date): OwnerOffer {
  const day = dateWords(until, { now });
  return { standing: day ? `It was on offer until ${day}.` : 'It is no longer on offer.', move: 'putBack' };
}

/** A status this app does not know. Nothing is claimed about it, and nothing is offered. */
const unknown = (noun: string): OwnerOffer => ({ standing: `You listed this ${noun} on Diaspora.`, move: null });

type ListingStanding = Pick<MarketplaceListing, 'intent' | 'status' | 'expiresAt' | 'inventory' | 'moderationState'>;

/** Where a buying request stands. It is there for others to find until its owner has found what they look for. */
function requestStanding({ status, expiresAt, inventory, moderationState }: ListingStanding, now: Date): OwnerOffer {
  // For good, in the archive as well. One that was closed before 24 Dec 2026 is not counted, and still says so here.
  if (status === 'Sold' || (inventory?.sold ?? 0) > 0) {
    return {
      standing:
        'You found what you were looking for, so this request is closed. To look for something else, post a new request.',
      move: null,
    };
  }

  if (status === 'Archived') return inArchive('request');
  if (isHiddenByStaff(moderationState)) return hidden('request');
  if (status === 'Draft') {
    return { standing: 'Only you can see this request. Publish it so that others can find it.', move: 'publish' };
  }

  const day = dateWords(expiresAt, { now });
  if (status === 'Expired' || hasPassed(expiresAt, now)) {
    return { standing: day ? `It was shown until ${day}.` : 'It is no longer shown.', move: 'putBack' };
  }
  return status === 'Active'
    ? { standing: `Shown ${day ? `until ${day}` : 'until you remove it'}.`, move: null }
    : unknown('request');
}

/** Where a marketplace listing stands, for its owner. */
export function listingOffer(listing: ListingStanding, now: Date = new Date()): OwnerOffer {
  if (isBuyingRequest(listing.intent)) return { ...requestStanding(listing, now), noun: 'request' };

  const stock = listing.inventory;
  const sold = stock?.sold ?? 0;
  const isHeld = Boolean(stock?.isTracked) && stock?.available === 0 && (stock.reserved ?? 0) > 0;
  const note = isHeld ? 'It is still held for a buyer.' : undefined;

  // In the archive as well: a sold listing that is restored has still sold.
  if (listing.status === 'Sold' || (stock?.isTracked && sold > 0 && sold >= (stock.quantity ?? 0))) {
    return { standing: 'This item has sold. To sell another one, list it as a new item.', move: null };
  }

  if (listing.status === 'Archived') return inArchive('item');
  if (isHiddenByStaff(listing.moderationState)) return hidden('item');
  if (listing.status === 'Draft') return { ...draft('item'), note };

  // Past its date it is off the market, whether or not the server has got to it.
  if (listing.status === 'Expired' || hasPassed(listing.expiresAt, now)) {
    return { ...ranOut(listing.expiresAt, now), note };
  }

  const day = dateWords(listing.expiresAt, { now });
  const until = day ? `until ${day}` : 'until you remove it';

  switch (listing.status) {
    case 'Active':
      return { standing: `On offer ${until}.`, move: null, isOnOffer: true };
    case 'Reserved':
      return { standing: `Held for a buyer, and shown ${until}.`, move: null, isOnOffer: true };
    case 'Published':
      return { standing: 'It is shown, but nobody can buy it yet.', move: 'publish' };
    default:
      return unknown('item');
  }
}

/**
 * What putting a home on offer does to its units. With every one of them let it says that the tenants are leaving, and
 * all are free again: that is the server's rule, however the home went off. A request that is open stays open.
 */
function unitsNote({ status, availability }: Pick<HousingListing, 'status' | 'availability'>): string | undefined {
  const units = availability?.totalUnits ?? 1;

  if (status === 'Occupied' || (availability?.occupiedUnits ?? 0) >= units) {
    return units > 1
      ? `Do this when your tenants are leaving: all ${units} units are free again.`
      : 'Do this when your tenants are leaving.';
  }
  return availability?.availableUnits === 0 ? 'Somebody has already asked for it.' : undefined;
}

/** Where a home stands, for its landlord. */
export function homeOffer(
  home: Pick<HousingListing, 'status' | 'availability' | 'moderationState'>,
  now: Date = new Date()
): OwnerOffer {
  if (home.status === 'Archived') return inArchive('home');
  if (isHiddenByStaff(home.moderationState)) return hidden('home');

  const note = unitsNote(home);
  const last = home.availability?.availableUntil;
  const day = dateWords(last, { now });
  const until = day ? `until ${day}` : 'until you mark it as rented or remove it';

  switch (home.status) {
    case 'Draft':
      return { ...draft('home'), note };
    case 'Occupied':
      return { standing: 'This home is let, so nobody can ask for it.', move: 'putBack', note };
    case 'Unavailable':
      return { standing: 'This home is off the market for now.', move: 'putBack', note };
    case 'Active':
    case 'Published':
    case 'Available':
      return hasPassed(last, now)
        ? { ...ranOut(last, now), note }
        : { standing: `On offer ${until}.`, move: null, isOnOffer: true };
    case 'Reserved':
      return hasPassed(last, now)
        ? { ...ranOut(last, now), note }
        : { standing: `Somebody has asked for it. It is shown ${until}.`, move: null, isOnOffer: true };
    default:
      return unknown('home');
  }
}

export interface MoveWords {
  /** The button. */
  label: string;
  question: string;
  message: string;
  /** The question's own button. Short: two of them share a row on a narrow phone. */
  confirm: string;
  done: { title: string; message: string };
  /** The title when the server said no. */
  refused: string;
}

/** What the button says, asks and answers. `noun` is for one that has another name than its kind. */
export function moveWords(move: OfferMove, kind: OfferKind, title: string, note?: string, noun = NOUN[kind]): MoveWords {
  const isRequest = noun === 'request';

  switch (move) {
    case 'publish':
      return {
        label: 'Publish',
        question: `Publish this ${noun}?`,
        message: [`Everyone on Diaspora will be able to see "${title}".`, note].filter(Boolean).join(' '),
        confirm: 'Publish',
        done: { title: 'Published', message: isRequest ? `Others can find "${title}" now.` : `"${title}" is on offer.` },
        refused: 'Not published',
      };
    case 'putBack': {
      if (isRequest) {
        return {
          label: 'Show it again',
          question: 'Show this request again?',
          message: `Everyone on Diaspora will be able to see "${title}" again. Everybody who saved it still has it.`,
          confirm: 'Show it',
          done: { title: 'Shown again', message: `Others can find "${title}" again.` },
          refused: 'Not shown again',
        };
      }
      const kept = kind === 'Marketplace' ? 'Its offers are kept, and everybody who saved it still has it.' : 'Everybody who saved it still has it.';
      return {
        label: 'Put back on offer',
        question: `Put this ${noun} back on offer?`,
        message: [`Everyone on Diaspora will be able to see "${title}" again.`, kept, note].filter(Boolean).join(' '),
        confirm: 'Put back',
        done: { title: 'Back on offer', message: `"${title}" is on offer again.` },
        refused: 'Not put back on offer',
      };
    }
    case 'restore':
      return {
        label: 'Restore',
        question: `Restore this ${noun}?`,
        message: `"${title}" comes back as a draft that only you can see. Look it over, then publish it.`,
        confirm: 'Restore',
        done: { title: 'Restored', message: `"${title}" is a draft again. Publish it when it is ready.` },
        refused: 'Not restored',
      };
  }
}

/**
 * Sends the owner's move to the module that owns the item. Answers as the workspace's own actions do, and never
 * throws: a refusal carries the server's words and its status, which is 0 when nobody answered.
 */
export async function sendOfferMove(move: OfferMove, kind: OfferKind, id: string): Promise<WorkspaceActionResult> {
  if (move === 'restore') return performWorkspaceAction('restore', kind, id);

  try {
    await (kind === 'Housing' ? publishHousingListing(id) : publishMarketplaceListing(id));
    return { outcome: 'done' };
  } catch (cause) {
    const status = (cause as { response?: { status?: number } })?.response?.status ?? 0;
    return { outcome: 'refused', reason: problemDetail(cause) ?? 'Nothing was changed. Try again in a moment.', status };
  }
}

/** Whether a request ended without an answer. That is not a no: it may have gone through. */
export const gotNoAnswer = (status: number): boolean => status === 0 || status >= 500;

/** What is said then. The page stays as it was, because reading it again would fail as well. */
export const NO_ANSWER = {
  title: 'We could not reach Diaspora',
  message: 'It may not have gone through. Pull down to see how it stands, then try again.',
};

/** What to say of a call that failed: `refused` when the server said no, and `NO_ANSWER` when nobody answered. */
export const failureWords = (cause: unknown, refused: { title: string; message: string }): typeof refused =>
  gotNoAnswer(statusOf(cause) ?? 0) ? NO_ANSWER : refused;
