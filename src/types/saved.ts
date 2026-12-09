// ─────────────────────────────────────────────────────────────────────────────
// Community Knowledge — Saved Collections Types
// ─────────────────────────────────────────────────────────────────────────────

import type { IconName } from '@/components/Icon';

export type SavedContentType =
  | 'Listing'
  | 'Guide'
  | 'CommunityUpdate'
  | 'Job'
  | 'Housing'
  | 'Marketplace'
  | 'Event'
  | 'Organization';

export interface SavedItem {
  savedId: string;
  userId: string;
  contentType: SavedContentType;
  contentId: string;
  createdAt: string;
}

export interface SavedCollection {
  contentType: SavedContentType;
  label: string;
  /**
   * Not drawn: the collection card draws its kind's `iconName` from
   * `SAVED_COLLECTION_CONFIG`. Only the development fixtures fill this.
   */
  icon: string;
  count: number;
  isAvailable: boolean;
  thumbnails: string[];
}

/** `iconName` is for `Icon`, never a `Text`: a name printed there reads as a word (VI-057). */
export const SAVED_COLLECTION_CONFIG: Record<SavedContentType, { label: string; iconName: IconName; isAvailable: boolean }> = {
  Listing: { label: 'Providers', iconName: 'location-outline', isAvailable: true },
  Guide: { label: 'Guides', iconName: 'book-outline', isAvailable: true },
  CommunityUpdate: { label: 'Updates', iconName: 'megaphone-outline', isAvailable: true },
  Job: { label: 'Jobs', iconName: 'briefcase-outline', isAvailable: true },
  Housing: { label: 'Housing', iconName: 'home-outline', isAvailable: true },
  Marketplace: { label: 'Marketplace', iconName: 'cart-outline', isAvailable: true },
  Event: { label: 'Events', iconName: 'calendar-outline', isAvailable: true },
  Organization: { label: 'Community Groups', iconName: 'business-outline', isAvailable: true },
};
