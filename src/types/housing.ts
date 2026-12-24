import type { CountryRef } from './guide';

export interface HousingLocation {
  cityName: string;
  areaName: string;
  addressLine: string;
  landmark?: string;
  distanceKm?: number;
  latitude?: number;
  longitude?: number;
  /**
   * ISO 3166-1 alpha-2.
   *
   * Remediation Wave A′: the server has always returned this — it is the one
   * required field on `HousingLocationResponse` — and the client's model omitted
   * it, so anything that needed to scope by country had to fall back to a city
   * name. Optional here rather than required because the fixtures predate it.
   */
  countryCode?: string;
}

/**
 * A landlord's rating rollup, as `GET /housing/landlords/{id}/reviews` and every
 * landlord summary send it.
 *
 * Only a reservation that reached `Occupied` can produce a review, so this counts
 * tenancies rather than opinions. `average` is meaningless unless
 * `totalReviews > 0`.
 */
export interface LandlordRating {
  /** One decimal place. Zero when there are no reviews — not a score. */
  average: number;
  totalReviews: number;
  /** Bucket counts keyed '1'…'5', for the proportional bars. */
  distribution: Record<string, number>;
}

/**
 * The landlord behind a listing.
 *
 * ── Why almost everything here is optional ───────────────────────────────────
 *
 * **The wire calls this `landlord`, and this client called it `host`.** The
 * listing read returns `LandlordSummaryResponse` under `landlord`, so
 * `listing.host` was `undefined` and `listing.host.name.substring(0, 1)` threw —
 * the housing detail screen could not render a real listing at all. The screen
 * now normalises `landlord` into this shape at the fetch boundary.
 *
 * `LandlordSummaryResponse` carries `id`, `slug`, `displayName`, `kind`,
 * `isVerified`, `badge`, `logoMediaId`, `providerId` and `rating`. It carries
 * **no reputation level, no years on platform, no languages, no telephone number
 * and no email address** — so those are optional, and a screen must render their
 * absence rather than assume them. They were declared required, which is how the
 * host panel came to promise a tenure and a language list nothing supplies.
 */
export interface HousingHost {
  /** The landlord profile id. Not a provider id — see `providerId`. */
  landlordId: string;
  /**
   * The member who owns this, and therefore who a message about it reaches.
   *
   * **The identifier above is a profile's, not a person's.** This screen was
   * sending it as a conversation's recipient, so the thread was addressed to
   * something that is not a user — nothing could deliver to it, the other
   * side could never open it, and it rendered with no name on it.
   */
  ownerUserId?: string | null;
  name: string;
  slug?: string;
  /** Individual, EstateAgent, PropertyManager, Hostel, Hotel and the rest. */
  kind?: string;
  avatarUrl?: string | null;
  isVerified: boolean;
  /** Trust's badge label, when there is one. Rendered, never interpreted. */
  badge?: string | null;
  logoMediaId?: string | null;

  /**
   * The star rating, or **absent when nobody has reviewed them**.
   *
   * Never substitute a default. A landlord nobody has rented from has no rating,
   * and that is a fact worth showing rather than papering over.
   */
  rating?: LandlordRating | null;

  /** The B7 provider behind an agency or hostel, where there is one. */
  providerId?: string | null;

  reputationLevel?: string;
  yearsOnPlatform?: number;
  responseTime?: string;
  languagesSpoken?: string[];
  contactPhone?: string;
  contactEmail?: string;
  preferredContactMethod?: 'phone' | 'email' | 'whatsapp' | 'in_app';
  originCountry?: CountryRef;
}

/** A photograph on a listing, as `HousingListingResponse` sends it. */
export interface HousingMediaRef {
  mediaId: string;
  role?: string | null;
  order?: number | null;
  caption?: string | null;
}

/** `HousingListingStatus` on the server. `Active` is what a card says when it was sent none. */
export type HousingStatus =
  | 'Draft'
  | 'Published'
  | 'Available'
  | 'Reserved'
  | 'Occupied'
  | 'Unavailable'
  | 'Archived'
  | 'Active';

/** When a home is on offer and how many units it has, from `HousingAvailabilityResponse`. */
export interface HousingAvailability {
  availableFrom?: string | null;
  availableUntil?: string | null;
  totalUnits?: number | null;
  /** Neither asked for nor let. */
  availableUnits?: number | null;
  occupiedUnits?: number | null;
}

export interface HousingListing {
  id: string;
  title: string;
  description: string;
  listingType: string; // e.g. 'Apartment', 'Studio', 'Single Room', 'Shared Room', 'Roommate Needed', 'Family House', 'Hostel', 'Student Accommodation'
  propertyType: string; // 'Rent' or 'Share' (e.g. room vs complete flat)
  bedrooms: number;
  bathrooms: number;
  /** Absent when the landlord did not publish a figure — "price on request", never free. */
  rent?: number;
  /** `RentPeriod` — `PerMonth`, `PerWeek`, `PerNight`… — when the platform said. */
  rentPeriod?: string;
  // ── Four fields the wire may simply not carry ────────────────────────────
  //
  // These were declared required and the detail screen's mapping has always
  // been able to produce `undefined` for every one of them — its own comment
  // says so: *"Nothing is invented. An undisclosed price stays undefined and
  // the render below says so; 'Unspecified' — the server's own null lease — is
  // dropped rather than shown as a lease term."*
  //
  // It type-checked because the mapping read `response.data.data`, which is
  // `any`, so the assignment was unchecked. FSOLID-002 moved that mapping into
  // `housing-listings-api.ts` against a typed wire and all four surfaced at
  // once. The renderers already guard — `listing.leaseDuration ? … : null` —
  // so the type was the only thing claiming otherwise.
  /** `PriceResponse.currencyCode`, absent on a listing with no disclosed price. */
  currency?: string; // GBP, MUR, USD, EUR, etc.
  deposit: number;
  billsIncluded: boolean;
  internetIncluded: boolean;
  parkingAvailable: boolean;
  /** `FurnishedStatus`. A string the server owns; absent when it said nothing. */
  furnished?: string;
  /** `availability.availableFrom`. Absent when no date was published. */
  availabilityDate?: string; // YYYY-MM-DD or custom string
  /** `LeaseType`, with the server's null sentinel `'Unspecified'` dropped. */
  leaseDuration?: string; // e.g. '6 Months', '1 Year', 'Flexible'
  // ── What the wire actually sends ─────────────────────────────────────────
  //
  // `HousingListingResponse` has **no `gallery`**, and its `coverImage` is a
  // media *reference*, not a URL:
  //
  //     coverImage: { mediaId, role, order, caption }
  //     media:      [{ mediaId, role, order, caption }, …]
  //
  // The detail screen built its carousel from `[...gallery, coverImage]` and
  // called `.trim()` on each entry. Against a real listing that is `.trim` on an
  // object — `TypeError: undefined is not a function`, thrown in render, taking
  // the process down. See the comment on `photos` in `app/housing/[id].tsx`.
  //
  // `coverImage` is widened rather than corrected outright because several
  // cards still read it as a string; `ListingPhoto` rejects a non-string and
  // shows its "no photo" panel, so those degrade rather than throw. Resolving a
  // reference to a loadable URL needs `POST /media/{id}/signed-url`.
  coverImage: string | HousingMediaRef | null;
  gallery?: string[];
  media?: HousingMediaRef[];
  location: HousingLocation;
  host: HousingHost;
  amenities: string[];
  houseRules: string[];
  lifestyleMatches: string[]; // e.g., ['Student Friendly', 'Quiet Environment']
  verificationStatus: 'Verified' | 'Unverified';
  isFeatured?: boolean;
  status: HousingStatus;
  /** Sent on the home's own page, not on a card. */
  availability?: HousingAvailability | null;
  /** Sent to the landlord and to staff only. `Hidden` and `Suspended` mean that nobody else sees it. */
  moderationState?: string | null;
  createdAt: string;
  viewCount: number;
}

export interface HousingFilters {
  query?: string;
  propertyType?: string; // listing category (Apartment, Studio...)
  listingType?: string; // Rent / Share
  minPrice?: number;
  maxPrice?: number;
  currency?: string;
  bedrooms?: number;
  bathrooms?: number;
  furnished?: string;
  billsIncluded?: boolean;
  internetIncluded?: boolean;
  parking?: boolean;
  balcony?: boolean;
  airConditioning?: boolean;
  petFriendly?: boolean;
  smokingAllowed?: boolean;
  verifiedHostOnly?: boolean;
  distanceRadius?: number;
  lifestyleMatches?: string[];
}

/**
 * The cover photograph as a string, when it already is one.
 *
 * A `HousingMediaRef` is an identifier. Since 15 Sep 2026 cards do not go
 * through this: they hand the reference to `ListingPhoto`, which loads it from
 * the platform's image route (`lib/media-url.ts`) — no signed-link round trip,
 * because a published listing's photographs are readable by anyone who can see
 * the listing.
 */
export function coverImageUri(
  coverImage: string | HousingMediaRef | null | undefined
): string | null {
  return typeof coverImage === 'string' && coverImage.trim().length > 0 ? coverImage : null;
}

/** Every media identifier on a listing, cover first, de-duplicated. */
export function housingMediaIds(listing: {
  coverImage?: string | HousingMediaRef | null;
  media?: HousingMediaRef[];
}): string[] {
  const ids: string[] = [];

  for (const entry of [listing.coverImage, ...(listing.media ?? [])]) {
    const mediaId = typeof entry === 'string' ? entry : entry?.mediaId;
    if (typeof mediaId === 'string' && mediaId && !ids.includes(mediaId)) ids.push(mediaId);
  }

  return ids;
}
