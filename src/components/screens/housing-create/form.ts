// List a home: the steps, and the fixed choices the form offers.
// Lifted out of `app/housing/create.tsx` (FSOLID-001), which composes it.

import type { IconName } from '@/components/Icon';

export const steps = [
  'Listing & Property Type',
  'Property Details',
  'Location & Landmark',
  'Pricing & Lease',
  'Contact Channels',
  'Gallery Photos',
  'Preview & Publish'
];

/**
 * Property types, furnishing and lease length all come from the server since
 * 13 Oct 2026 (`/housing/accommodation-types`, `/housing/listing-options`). The
 * form used to keep its own copies: twelve property labels mapped to keys by
 * guesswork, and four lease lengths and one furnishing value the server does not
 * have, which its parser turned into "unspecified" without a word.
 *
 * Only the pictures are the app's: an icon per key, and a house for any key the
 * server adds later.
 */
export const PROPERTY_ICONS: Record<string, IconName> = {
  apartment: 'business-outline', studio: 'cube-outline', house: 'home-outline', duplex: 'home-outline',
  villa: 'umbrella-outline', 'shared-apartment': 'people-outline', 'private-room': 'bed-outline',
  'shared-room': 'bed-outline', 'roommate-wanted': 'people-outline', 'family-stay': 'happy-outline',
  hostel: 'school-outline', 'student-hostel': 'school-outline', 'guest-house': 'notifications-outline',
  'temporary-accommodation': 'timer-outline', 'hotel-partnership': 'bed-outline',
  'company-accommodation': 'briefcase-outline',
};

export const AVAILABILITY_OPTIONS = ['Available Now', 'Available This Week', 'Available Next Month', 'Custom Date'];

export { LIFESTYLE_OPTIONS } from '@/lib/domain/housing-lifestyle';
