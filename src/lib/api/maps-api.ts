// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Maps API, certified arm (Frontend Phase 8)
//
// Every route in this file is **real**. Nothing here is simulated.
//
//   GET  /housing/search                 proximity + bounds, real
//   POST /marketplace/search             proximity + bounds, real (POST, with a body)
//   GET  /jobs                           proximity search, real
//   GET  /providers                      provider directory, proximity + bounds, real
//   GET  /community-life/events          proximity search, real
//   GET  /community-life/organizations   proximity search, real
//   GET  /location/nearby                cross-domain aggregate, real
//   GET  /location/search                place lookup, real
//   GET  /location/reverse-geocode       reverse lookup, real
//   (the neighbourhood overview moved to GET /geo/area, keyed by a point: lib/maps/geo-client.ts)
//
// ── Remediation Wave A′ corrected four of those, and two gaps with them ──────
//
// This file used to address `GET /housing`, `GET /marketplace` with filters,
// `GET /listings` and `GET /neighborhood/{id}`. Three of the four have never
// been served by this platform, and the fourth — `/marketplace` — resolves to a
// *dashboard* that ignores every filter sent to it. So four of the six map
// layers drew nothing, or drew whatever the dashboard happened to feature.
//
// Two gap entries fell out with them, and neither was ever true:
//
//   **FRONTEND-MAPS-GAP-003** said the provider directory accepts no geographic
//   parameters. `GET /api/v1/providers` binds `latitude`, `longitude`,
//   `radiusKm` and `bounds`, and returns a per-item `location.distanceKm`. The
//   gap was recorded against `/listings`, so the parameters were never sent to
//   the route that reads them.
//
//   **FRONTEND-MAPS-GAP-001** asked for a `bounds` parameter. Housing,
//   marketplace and providers have all accepted one the whole time, in the same
//   `"north,south,east,west"` format, taking precedence over point-and-radius.
//
// ── The translation that remains, and why ────────────────────────────────────
//
// The map's question is a rectangle. Where a route accepts `bounds`, it is now
// asked in those terms — see `geoBounds()` — and the ~27% overfetch documented
// in the performance report disappears for that layer.
//
// `boundsToCircle()` stays for the layers whose contracts this wave has not yet
// read from source, and as the fallback when the map is showing a point rather
// than a box. It is the correct direction to be wrong in: a *smaller* circle
// would silently drop results the member is looking at empty space where.
//
// ── Cancellation ─────────────────────────────────────────────────────────────
//
// Every search accepts an `AbortSignal` and passes it to axios. §13 requires
// query cancellation, and without it a fast pan leaves six in-flight requests
// racing to write the same state — with the *slowest* winning, which is how a
// map ends up showing the results for a viewport two gestures ago.
// ─────────────────────────────────────────────────────────────────────────────

import { apiClient } from '../transport/apiClient';
import { toEventBrowseQuery, toOrganizationBrowseQuery } from './community-life-api';
import { toEvent, type EventWire } from './event-wire';
import { toMarketplaceListing } from './marketplace-listings-api';
import { listingConditionLine, listingIntentWords } from '../domain/buying-request';
import type { ProviderSummary } from './providers-api';
import { readPage, type Page } from '../transport/platform-envelope';
import type { OrganizationSearchCard } from '@/types/community-life';
import type { GuideCardResponse } from '@/types/guides';
import type { JobCardResponse } from '@/types/jobs-hiring';
import type { MarketplaceListingCardResponse } from '@/types/marketplace';
import { toHousingCardListing, type HousingCardWire } from '../platform/housing-cards';
import { photoUriOf } from '../platform/media-url';
import type { CommunityUpdate } from '@/types/update';
import {
  type CommunityAlert,
  type DiscoveryCategory,
  type GeoBoundingBox,
  type GeoCoordinate,
  type MapMarker,
  type MapSearchParams,
  type MapSearchResponse,
  type MapSearchResult,
} from '@/types/maps';
import { boundsCacheKey, boundsContain, boundsToCircle, circleToBounds, toKm } from '../maps/geo';
import {
  alertMarker,
  eventMarker,
  guideMarker,
  housingMarker,
  jobMarker,
  marketplaceMarker,
  organizationMarker,
  providerMarker,
  toCommunityAlert,
} from '../maps/markers';
import { coordinateForRequest } from '../maps/privacy';
import {
  nearbyAlert,
  nearbyUnavailable,
  readNearby,
  type NearbyGroupKey,
  type NearbyResult,
} from '../maps/nearby';

// ─────────────────────────────────────────────────────────────────────────────
// Query keys
//
// Namespaced under `maps` so a cache dump is unambiguous about which entries
// came from this phase. Viewport keys use `boundsCacheKey`, which rounds to
// three decimals — that deduplicates a one-metre pan into a cache hit *and*
// keeps precise coordinates out of query keys, which end up in devtools, cache
// dumps and bug reports. §39 does not exempt any of those.
// ─────────────────────────────────────────────────────────────────────────────

export const mapKeys = {
  all: ['maps'] as const,

  search: (categories: DiscoveryCategory[], bounds: GeoBoundingBox, fingerprint: string) =>
    ['maps', 'search', [...categories].sort().join(','), boundsCacheKey(bounds), fingerprint] as const,

  nearby: (center: GeoCoordinate, radiusKm: number) =>
    [
      'maps',
      'nearby',
      // Rounded for the same reason as the bounds key.
      `${center.latitude.toFixed(3)},${center.longitude.toFixed(3)}`,
      radiusKm,
    ] as const,

  alerts: (bounds: GeoBoundingBox) => ['maps', 'alerts', boundsCacheKey(bounds)] as const,
  alert: (id: string) => ['maps', 'alert', id] as const,
  neighborhood: (id: string) => ['maps', 'neighborhood', id] as const,
  places: (query: string, countryCode?: string) =>
    ['maps', 'places', query.toLowerCase().trim(), countryCode ?? 'any'] as const,
  reverseGeocode: (coordinate: GeoCoordinate) =>
    [
      'maps',
      'reverse',
      `${coordinate.latitude.toFixed(3)},${coordinate.longitude.toFixed(3)}`,
    ] as const,

  // ── Wave C-06 · the geographic capabilities that have a real route ─────────
  //
  // These six were added with the `lib/maps/geo-client.ts` hooks. They follow
  // the rounding rule stated at the head of this block for the same reason:
  // a neighbourhood id is not a coordinate, but a key ends up in devtools, in a
  // cache dump and in a bug report, so nothing more precise than the request
  // needs goes into one.
  /**
   * A heat layer is keyed by its window as well as its viewport.
   *
   * Omitting `timeRange` would let a seven-day layer and a thirty-day one share
   * one cache entry, so switching the window would show the previous window's
   * data with the new window's label — a wrong map that looks like a working
   * one, which is the failure this whole remediation keeps meeting.
   */
  heatLayer: (layer: string, bounds: GeoBoundingBox, timeRange: string) =>
    ['maps', 'heat-layer', layer, boundsCacheKey(bounds), timeRange] as const,

  neighborhoodScore: (id: string) => ['maps', 'neighborhood-score', id] as const,

  // Sorted, so comparing A with B and B with A is one cache entry rather than
  // two — the server's answer does not depend on the order they were named in.
  neighborhoodComparison: (ids: string[]) =>
    ['maps', 'neighborhood-comparison', [...ids].sort().join(',')] as const,

  costOfLiving: (neighborhoodId: string) => ['maps', 'cost-of-living', neighborhoodId] as const,
  safetyScore: (neighborhoodId: string) => ['maps', 'safety-score', neighborhoodId] as const,

  /**
   * What this deployment can actually answer geographically.
   *
   * Keyed on nothing: it is a property of the deployment rather than of a
   * member or a viewport, so one entry is correct and refetching it per map pan
   * would be a request for an answer that has not moved.
   */
  geoCapabilities: () => ['maps', 'geo-capabilities'] as const,

  // ── Prefixes the call sites were writing by hand ──────────────────────────
  //
  // Each of these was an array literal at a mutation site. A hand-written
  // prefix is correct only while nobody changes the shape it assumes, and
  // nothing fails when someone does: the invalidation stops matching and the
  // symptom is a stale list, not an error.
  searchAll: () => ['maps', 'search'] as const,
  alertsAll: () => ['maps', 'alerts'] as const,

  /** A travel-time estimate between two points for one mode. */
  estimate: (travelMode: string, originToken: string, destinationToken: string) =>
    ['maps', 'estimate', travelMode, originToken, destinationToken] as const,

  /** Server-side clustering for a viewport and a resource selection. */
  serverClusters: (boundsToken: string, resourceToken: string) =>
    ['maps', 'server-clusters', boundsToken, resourceToken] as const,

  /**
   * Area insight for one point.
   *
   * The coordinates arrive already rounded — five decimal places, about a metre
   * — because the caller rounds them to stop GPS jitter forking the cache. The
   * rounding is the caller's to choose and the key's to record, so the tokens
   * are strings here rather than numbers this function rounds itself.
   */
  area: (
    latitudeToken: string,
    longitudeToken: string,
    countryCode: string,
    name: string,
    radius: number | 'default'
  ) => ['maps', 'area', latitudeToken, longitudeToken, countryCode, name, radius] as const,

  /** Two areas compared, each as one already-rounded token. */
  areaCompare: (first: string, second: string, radius: number | 'default') =>
    ['maps', 'area-compare', first, second, radius] as const,
};

interface Envelope<T> {
  data: T;
  meta?: Record<string, unknown>;
}

interface RequestOptions {
  signal?: AbortSignal;
}

/**
 * The widest radius `/location/nearby` accepts: `SearchRadius.MaxKilometers` on
 * the server. Anything wider is a 400, not a bigger answer.
 *
 * A zoomed-out map reaches it sooner than it looks. The circle sent for a
 * viewport is the one that *encloses* the box, whose radius is the distance to a
 * corner — about 1.7 times the box's half-height. The alerts map opened a wide
 * view of a country with a 500 km half-height, sent 846 km, and said "Something
 * went wrong" on every refresh (17 Sep 2026). A radius past the cap is sent as
 * the cap: the centre of a very wide view is read, not an error.
 */
export const NEARBY_MAX_RADIUS_KM = 500;

/** The narrowest radius the same route accepts (`SearchRadius.MinKilometers`). */
export const NEARBY_MIN_RADIUS_KM = 0.05;

/** A radius the nearby route will answer. */
export function nearbyRadiusKm(radiusKm: number): number {
  return Math.min(Math.max(radiusKm, NEARBY_MIN_RADIUS_KM), NEARBY_MAX_RADIUS_KM);
}

/**
 * The geographic parameters a certified route understands.
 *
 * `radiusKm` is padded by 5%: floating-point rounding at the rectangle's corner
 * would otherwise drop a result sitting exactly on the boundary, which shows up
 * as a pin flickering in and out as the member pans by a metre.
 */
function geoParams(params: MapSearchParams): {
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
} {
  if (params.bounds) {
    const circle = boundsToCircle(params.bounds);
    const safe = coordinateForRequest(circle.center, 'search');
    return { latitude: safe.latitude, longitude: safe.longitude, radiusKm: circle.radiusKm * 1.05 };
  }

  if (params.center && typeof params.radiusKm === 'number') {
    const safe = coordinateForRequest(params.center, 'search');
    return { latitude: safe.latitude, longitude: safe.longitude, radiusKm: params.radiusKm };
  }

  return {};
}

/**
 * The viewport as the platform's own `bounds` parameter.
 *
 * **FRONTEND-MAPS-GAP-001 is closed, and — like GAP-003 — it was never open.**
 * The gap asked the backend for a `bounds` parameter so the map would stop
 * asking a rectangle-shaped question in circle-shaped terms. Housing search,
 * marketplace search and the provider directory have all accepted one the whole
 * time, in the same format on all three: `"north,south,east,west"`, and it takes
 * precedence over any point-and-radius sent alongside it.
 *
 * The client could not have discovered that from its own code: it was sending
 * the circle to `/housing` and `/listings`, neither of which exists, so no
 * parameter of any name was ever read.
 *
 * `boundsToCircle` stays for the domains whose routes this wave has not yet
 * verified, and as the fallback when the map is showing a point rather than a
 * box. Where `bounds` is sent, the ~27% overfetch it documented disappears.
 */
function geoBounds(params: MapSearchParams): { bounds?: string } {
  if (!params.bounds) return {};

  const { north, south, east, west } = params.bounds;
  if (![north, south, east, west].every((value) => Number.isFinite(value))) return {};

  return { bounds: `${north},${south},${east},${west}` };
}

/** The rectangle results are filtered back to. Null means "no spatial filter". */
function effectiveBounds(params: MapSearchParams): GeoBoundingBox | null {
  if (params.bounds) return params.bounds;
  if (params.center && typeof params.radiusKm === 'number') {
    return circleToBounds(params.center, params.radiusKm);
  }
  return null;
}

function withinBounds(marker: MapMarker, bounds: GeoBoundingBox | null): boolean {
  return bounds === null || boundsContain(bounds, marker.coordinate);
}

/**
 * Whether a result survives the active community scope.
 *
 * Frontend Phase 13, §28/§46, and FRONTEND-PHASE13-GAP-009. The scope reaches the
 * map already projected onto `communityOriginCountryCodes` — the publisher's
 * country of origin, which is the only community-shaped thing a certified route
 * carries. Three properties, each deliberate:
 *
 *   **An unscoped search passes everything.** No projection, no filter.
 *
 *   **A result naming no country does not pass a scoped search.** An absent
 *   country is not evidence of belonging, and letting it through would make the
 *   filter mean "these communities, plus anything unlabelled".
 *
 *   **The searcher that read the card names the country.** `scopeCountryCode` is
 *   set where the card's type is known: the publisher's origin where a card
 *   carries one — only the provider directory's does, as
 *   `owner.originCountryCode` — the country a guide is about, and otherwise the
 *   country the row is in, which is a weaker basis. Until RMD-007 this looked
 *   for `originCountry.code` under four publisher names, then `country.code`,
 *   then `location.countryCode`, in whatever the route sent. No search card has
 *   either of the first two shapes, so under a community scope the job and guide
 *   layers were always empty and the provider layer never saw its owner's origin.
 */
function withinCommunityScope(result: MapSearchResult, params: MapSearchParams): boolean {
  const codes = params.communityOriginCountryCodes;
  if (!codes || codes.length === 0) return true;

  const code = result.scopeCountryCode?.toUpperCase();
  if (!code) return false;

  return codes.some((wanted) => wanted.toUpperCase() === code);
}

// ═════════════════════════════════════════════════════════════════════════════
// PER-DOMAIN SEARCH
//
// One function per domain, each returning `MapSearchResult[]`. They are
// deliberately independent: §54 requires the map to degrade rather than fail,
// and `searchMap` below runs them with `Promise.allSettled` so one domain being
// down costs its own pins and nothing else.
// ═════════════════════════════════════════════════════════════════════════════

/**
 * A search route's page, or an error when the body is not one.
 *
 * `readPage` answers a body it cannot read with an empty page, which is the
 * right default for a list screen and the wrong one here: an empty layer is
 * drawn as "nothing here", and a body the map could not read means "could not
 * ask". Raising puts the layer in `allSettled`'s rejected pile, and the filter
 * chip shows a dash instead of a confident nought (§54).
 */
function pageOrThrow<T>(page: Page<T>, layer: DiscoveryCategory): Page<T> {
  if (page.shape === 'unrecognised') {
    throw new Error(`The ${layer} search answered something other than a page.`);
  }
  return page;
}

async function searchHousing(
  params: MapSearchParams,
  origin: GeoCoordinate | null,
  options: RequestOptions
): Promise<MapSearchResult[]> {
  // Remediation Wave A′. `GET /housing` has never existed — the platform's
  // housing search is `GET /api/v1/housing/search`. Three parameter names were
  // wrong with it: the free-text field is `query`, the price bounds are
  // `minRent`/`maxRent` (this is rent, not a sale price), the city is `city`
  // rather than `cityName`, and the sort field is `sort`, not `sortBy`.
  const response = await apiClient.get<Envelope<unknown>>('/housing/search', {
    params: {
      ...geoParams(params),
      ...geoBounds(params),
      query: params.query || undefined,
      minRent: params.minPrice,
      maxRent: params.maxPrice,
      city: params.cityName,
      sort: params.sortBy === 'distance' ? 'Nearest' : undefined,
    },
    signal: options.signal,
  });

  // RMD-007. A page of `HousingListingCardResponse`, read as the Housing tab
  // reads it — `HousingCardWire`, mapped by `toHousingCardListing` — and not
  // cast to `HousingListing`, which it is not. The card has said where the home
  // is since 23 November 2026, exactly as precisely as a stranger may know it;
  // before that no housing pin could be drawn at all.
  const page = pageOrThrow(readPage<HousingCardWire>(response.data), 'housing');

  return page.items.flatMap((card) => {
    if (!card?.id) return [];
    const listing = toHousingCardListing(card);
    const marker = housingMarker(listing, origin);
    if (!marker) return [];
    return [
      {
        marker,
        category: 'housing' as const,
        detail: `${listing.bedrooms} bed · ${listing.furnished}`,
        // A home's cover is a media reference; the image route serves it.
        imageUrl: photoUriOf(listing.coverImage),
        entity: card,
        // The landlord summary carries no origin: where the home is, as a last resort.
        scopeCountryCode: card.location?.countryCode ?? null,
      },
    ];
  });
}

async function searchMarketplace(
  params: MapSearchParams,
  origin: GeoCoordinate | null,
  options: RequestOptions
): Promise<MapSearchResult[]> {
  // Remediation Wave A′. `GET /marketplace` resolves, but to
  // `GetMarketplaceDashboardQuery` — a home surface of `topCategories`,
  // `featured`, `recentlyAdded` and `nearby`. It is not a filtered list, so
  // every filter sent here was ignored and the map drew whatever the dashboard
  // happened to feature. Search is `POST /api/v1/marketplace/search` with a
  // body, which is also why this is the one map layer that is not a GET.
  const response = await apiClient.post<Envelope<unknown>>(
    '/marketplace/search',
    {
      ...geoParams(params),
      ...geoBounds(params),
      text: params.query || undefined,
      minimumPrice: params.minPrice,
      maximumPrice: params.maxPrice,
      city: params.cityName,
      verifiedSellersOnly: params.verifiedOnly === true,
      sort: params.sortBy === 'distance' ? 'Nearest' : undefined,
    },
    { signal: options.signal }
  );

  // RMD-007. A page of `ListingCardResponse`, mapped by `toMarketplaceListing`
  // as the Marketplace tab maps it. Read raw, the card's `listingId` was taken
  // for an `id` it does not have, so every pin opened `/marketplace/undefined`,
  // and its `price` object reached `formatPrice` where a number was expected.
  const page = pageOrThrow(readPage<MarketplaceListingCardResponse>(response.data), 'marketplace');

  return page.items.flatMap((card) => {
    if (!card?.listingId) return [];
    const listing = toMarketplaceListing(card);
    const marker = marketplaceMarker(listing, origin);
    if (!marker) return [];
    return [
      {
        marker,
        category: 'marketplace' as const,
        detail: [listingConditionLine(listing), listingIntentWords(listing.intent)].filter(Boolean).join(' · '),
        // The card carries the cover as `coverMediaId`; the image route serves it.
        imageUrl: photoUriOf(listing.coverImage),
        entity: card,
        // The seller summary carries no origin: where the item is, as a last resort.
        scopeCountryCode: card.location?.countryCode ?? null,
      },
    ];
  });
}

async function searchJobs(
  params: MapSearchParams,
  origin: GeoCoordinate | null,
  options: RequestOptions
): Promise<MapSearchResult[]> {
  // RMD-007. `GET /jobs` binds `q` and `city`. This sent `query` and
  // `cityName`, which the model binder drops without a word, so the layer asked
  // for every posting near the point whatever the member had typed. It binds
  // `bounds` too, answered against each posting's own pin.
  const response = await apiClient.get<Envelope<unknown>>('/jobs', {
    params: {
      ...geoParams(params),
      ...geoBounds(params),
      q: params.query || undefined,
      city: params.cityName,
    },
    signal: options.signal,
  });

  // A page of `JobCardResponse`. It was read as a bare `JobOpportunity[]`, so
  // `.flatMap` on the page threw on every search; the card has carried the
  // posting's pin since 23 November 2026.
  const page = pageOrThrow(readPage<JobCardResponse>(response.data), 'job');

  return page.items.flatMap((card) => {
    const marker = jobMarker(card, origin);
    if (!marker) return [];
    return [
      {
        marker,
        category: 'job' as const,
        detail: marker.subtitle ?? '',
        imageUrl: photoUriOf(card.employerLogoMediaId),
        entity: card,
        // The card names no employer origin: where the job is, as a last resort.
        scopeCountryCode: card.countryCode ?? null,
      },
    ];
  });
}

/**
 * Service providers.
 *
 * **FRONTEND-MAPS-GAP-003 is closed, and it was never true.** The gap recorded
 * that the provider directory "accepts no geographic parameters", so this
 * function fetched an unfiltered page and narrowed it on the device — meaning a
 * provider outside whatever page the server happened to return could not be
 * found at all.
 *
 * The directory has always accepted them. `GET /api/v1/providers` binds
 * `latitude`, `longitude`, `radiusKm` and `bounds`, forwards them to the shared
 * geographic scope resolver, and returns a per-item `location.distanceKm`. The
 * gap was recorded against `/listings` — a path this platform has never served —
 * so the parameters were never sent to the route that reads them.
 *
 * `sort: 'distance'` is passed through where the map asked for it, which is a
 * server-side ordering the client previously had to approximate.
 *
 * One consequence worth stating: unlike the other map layers, this route
 * requires the `providers.read` policy. An anonymous map draws no provider pins.
 */
async function searchProviders(
  params: MapSearchParams,
  origin: GeoCoordinate | null,
  options: RequestOptions
): Promise<MapSearchResult[]> {
  const response = await apiClient.get<Envelope<unknown>>('/providers', {
    params: {
      ...geoParams(params),
      ...geoBounds(params),
      query: params.query || undefined,
      // `cityName` here, where marketplace and housing both say `city`. The
      // platform is not consistent about this and the client must not guess.
      cityName: params.cityName,
      verifiedOnly: params.verifiedOnly === true ? true : undefined,
      sort: params.sortBy === 'distance' ? 'distance' : undefined,
    },
    signal: options.signal,
  });

  // RMD-007. A page of `ProviderSummaryResponse`, read as `ProviderSummary`, the
  // type the directory screens read it as. This read it as a shape of its own
  // that asked for `listingId` and `title`, where the summary sends `providerId`
  // and `name`, so every pin was untitled and opened `/provider/undefined`.
  const page = pageOrThrow(readPage<ProviderSummary>(response.data), 'provider');

  return page.items.flatMap((card) => {
    const marker = providerMarker(card, origin);
    if (!marker) return [];
    return [
      {
        marker,
        category: 'provider' as const,
        detail: card.category?.name ?? '',
        entity: card,
        // The one search card that carries its publisher's origin.
        scopeCountryCode: card.owner?.originCountryCode ?? card.location?.countryCode ?? null,
      },
    ];
  });
}

async function searchEvents(
  params: MapSearchParams,
  origin: GeoCoordinate | null,
  options: RequestOptions
): Promise<MapSearchResult[]> {
  // Remediation Wave J. This sent `query`, `cityName`, `from`, `to` and a
  // point-and-radius; the event route binds none of those five names, so the map
  // was drawing an unfiltered browse under whatever filters the member had set.
  //
  // The mapping is `toEventBrowseQuery`'s — shared with the browse screens so
  // there is one spelling of this route in the codebase. The map is also the one
  // caller entitled to send `bounds`: `MapSearchParams.bounds` is a rectangle the
  // member actually drew by panning, not one derived from a point.
  const response = await apiClient.get<Envelope<unknown>>('/community-life/events', {
    params: toEventBrowseQuery({
      query: params.query,
      cityName: params.cityName,
      ...geoBounds(params),
      startsAfter: params.from,
      startsBefore: params.to,
    }),
    signal: options.signal,
  });

  // RMD-007. A page of `EventSummaryResponse`, read as `EventWire` and mapped by
  // `toEvent`, as the browse screens read it. It was read as a bare `Event[]`,
  // so `.flatMap` on the page threw on every search. The summary has carried the
  // venue's pin in `location` since 23 November 2026; before that, no event
  // could have been placed even once the page was read.
  const page = pageOrThrow(readPage<EventWire>(response.data), 'event');

  return page.items.flatMap((wire) => {
    const event = toEvent(wire);
    if (!event.id) return [];
    const marker = eventMarker(event, origin);
    if (!marker) return [];
    return [
      {
        marker,
        category: 'event' as const,
        detail: [event.date, event.time].filter(Boolean).join(' · '),
        imageUrl: event.coverImage || null,
        entity: wire,
        // An event names no publisher origin: where it is, as a last resort.
        scopeCountryCode: wire.location?.countryCode ?? null,
      },
    ];
  });
}

async function searchOrganizations(
  params: MapSearchParams,
  origin: GeoCoordinate | null,
  options: RequestOptions
): Promise<MapSearchResult[]> {
  // Remediation Wave J — same defect, same fix, same shared mapping as
  // `searchEvents` above.
  const response = await apiClient.get<Envelope<unknown>>('/community-life/organizations', {
    params: toOrganizationBrowseQuery({
      query: params.query,
      cityName: params.cityName,
      ...geoBounds(params),
    }),
    signal: options.signal,
  });

  // RMD-007. A page of `OrganizationSummaryResponse`. It was read as a bare
  // `CommunityOrganization[]`, so `.flatMap` on the page threw on every search;
  // the summary sends `organizationId` and a type key, not `id` and a category.
  const page = pageOrThrow(readPage<OrganizationSearchCard>(response.data), 'organization');

  return page.items.flatMap((card) => {
    const marker = organizationMarker(card, origin);
    if (!marker) return [];
    return [
      {
        marker,
        category: 'organization' as const,
        detail: marker.subtitle ?? '',
        imageUrl: photoUriOf(card.logoMediaId),
        entity: card,
        // An organisation names no publisher origin: where it is, as a last resort.
        scopeCountryCode: card.location?.countryCode ?? null,
      },
    ];
  });
}

/**
 * Guides.
 *
 * Two routes, because the platform splits the question. `GET /guides/nearby`
 * takes a point and a radius and answers the guides pinned around it, and binds
 * no text. A typed query goes to `GET /guides`, which binds `q` and `country`
 * and no geography, and `searchMap`'s bounds filter keeps the pinned matches
 * inside the viewport. This used to send `GET /guides` a `countryCode` it does
 * not bind, and no point at all.
 *
 * Only a guide with a pin is placed, and `guideMarker` labels it as *covering*
 * an area rather than being *at* a point. A guide about a whole town or country
 * has no pin and draws nothing: FRONTEND-MAPS-GAP-004's scope level and area
 * outline are still not on the card.
 */
async function searchGuides(
  params: MapSearchParams,
  origin: GeoCoordinate | null,
  options: RequestOptions
): Promise<MapSearchResult[]> {
  const text = params.query?.trim();

  // Two requests rather than one under a conditional: each body is read by
  // `readPage` in plain sight, which is what `backend-response-field-drift`
  // compares with the contract. Under a conditional it could not see the read,
  // fell back to `Envelope<unknown>`, and compared nothing.
  if (text) {
    const response = await apiClient.get<Envelope<unknown>>('/guides', {
      params: { q: text, country: params.countryCode },
      signal: options.signal,
    });
    return guideResults(pageOrThrow(readPage<GuideCardResponse>(response.data), 'guide'), origin);
  }

  const response = await apiClient.get<Envelope<unknown>>('/guides/nearby', {
    params: { ...geoParams(params), countryCode: params.countryCode },
    signal: options.signal,
  });
  return guideResults(pageOrThrow(readPage<GuideCardResponse>(response.data), 'guide'), origin);
}

/**
 * RMD-007. A page of `GuideCardResponse`, read as the guide screens read it. It
 * was read as a bare `Guide[]`, so `.flatMap` on the page threw on every
 * search; the card has carried the guide's pin since 23 November 2026.
 */
function guideResults(page: Page<GuideCardResponse>, origin: GeoCoordinate | null): MapSearchResult[] {
  return page.items.flatMap((card) => {
    const marker = guideMarker(card, origin);
    if (!marker) return [];
    return [
      {
        marker,
        category: 'guide' as const,
        detail: marker.subtitle ?? '',
        imageUrl: photoUriOf(card.heroMediaId),
        entity: card,
        // A guide names the country it is about.
        scopeCountryCode: card.countryCode ?? null,
      },
    ];
  });
}

/**
 * Community alerts.
 *
 * §27: no second feed. These are B9 Community Updates read through the real
 * `/location/nearby` aggregate — the same records the Knowledge tab shows.
 *
 * **This layer drew nothing until 16 Sep 2026.** The read took `data.updates`;
 * the route answers a `groups` dictionary keyed by resource type, so the layer
 * resolved to `[]` on every pan, on every build, since it shipped. `readNearby`
 * is now the one place that knows the shape, and `nearbyAlert` maps the item
 * the aggregate carries — which is not a whole `CommunityUpdate`, and never was.
 *
 * `alertMarker` still drops anything expired or withdrawn, so §29 holds without
 * a screen having to remember.
 */
async function searchAlerts(
  params: MapSearchParams,
  origin: GeoCoordinate | null,
  options: RequestOptions
): Promise<MapSearchResult[]> {
  const geo = geoParams(params);
  if (typeof geo.latitude !== 'number') return [];

  const response = await apiClient.get('/location/nearby', {
    params: {
      latitude: geo.latitude,
      longitude: geo.longitude,
      radiusKm: typeof geo.radiusKm === 'number' ? nearbyRadiusKm(geo.radiusKm) : undefined,
      resourceTypes: nearbyResourceTypes(['updates']),
    },
    signal: options.signal,
  });

  const nearby = readNearby(response.data);

  // Asked and unanswered. Raising puts this category in `allSettled`'s rejected
  // pile, where the map already knows to leave its count absent rather than
  // draw a confident nought.
  if (nearbyUnavailable(nearby, 'updates')) {
    throw new Error('The community updates near this point could not be read.');
  }

  return nearby.groups.updates.flatMap((item) => {
    const alert = nearbyAlert(item);
    if (!alert) return [];

    const marker = alertMarker(alert, origin);
    if (!marker) return [];

    return [
      {
        marker,
        category: 'alert' as const,
        detail: alert.areaName,
        entity: alert,
      },
    ];
  });
}

const SEARCHERS: Record<
  DiscoveryCategory,
  (
    params: MapSearchParams,
    origin: GeoCoordinate | null,
    options: RequestOptions
  ) => Promise<MapSearchResult[]>
> = {
  housing: searchHousing,
  marketplace: searchMarketplace,
  job: searchJobs,
  provider: searchProviders,
  event: searchEvents,
  organization: searchOrganizations,
  guide: searchGuides,
  alert: searchAlerts,
};

// ═════════════════════════════════════════════════════════════════════════════
// FEDERATED SEARCH
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Searches every requested category and merges the results.
 *
 * `allSettled`, not `all`. §54 requires the map to handle partial failure, and
 * with `all` a single 500 from the jobs route empties the entire map including
 * the housing pins that arrived perfectly well.
 *
 * The merge order is distance where an origin is known and category order
 * otherwise. That is a **client** ordering and is documented as one — there is
 * no federated relevance contract to defer to, which is the same limitation
 * Phase 12 recorded for community search. It is not a ranking and is not
 * presented as one.
 */
export async function searchMap(
  params: MapSearchParams,
  origin: GeoCoordinate | null,
  options: RequestOptions = {}
): Promise<MapSearchResponse> {
  const categories = params.categories.length > 0 ? params.categories : (['housing'] as const);
  const bounds = effectiveBounds(params);

  const settled = await Promise.allSettled(
    categories.map((category) => SEARCHERS[category](params, origin, options))
  );

  const results: MapSearchResult[] = [];
  const counts: Partial<Record<DiscoveryCategory, number>> = {};

  settled.forEach((outcome, index) => {
    const category = categories[index];
    if (outcome.status !== 'fulfilled') {
      // A failed category contributes nothing and is *not* recorded as zero —
      // "no housing here" and "we could not ask about housing" are different
      // facts, and `counts` leaving the key absent is what lets the filter chip
      // show a dash rather than a confident 0.
      return;
    }

    const inBounds = outcome.value.filter((result) => withinBounds(result.marker, bounds));
    // Frontend Phase 13 (§28, §46). The community scope is applied after the
    // bounds filter and before the count, so a filter chip shows the number the
    // member can actually see. Applied client-side because no certified route
    // accepts a community — FRONTEND-PHASE13-GAP-009 — and the map's result list
    // renders `<CommunityScopeNote>` to say so.
    const inScope = inBounds.filter((result) => withinCommunityScope(result, params));
    counts[category] = inScope.length;
    results.push(...inScope);
  });

  if (origin) {
    results.sort(
      (a, b) => (a.marker.distance?.metres ?? Infinity) - (b.marker.distance?.metres ?? Infinity)
    );
  }

  const limited = typeof params.limit === 'number' ? results.slice(0, params.limit) : results;

  return {
    results: limited,
    counts,
    totalCount: results.length,
    hasMore: limited.length < results.length,
    nextCursor: null,
    // Every category above is a certified route. The gap arm sets these.
    hasSimulatedResults: false,
    simulatedCategories: [],
    searchedBounds: bounds ?? undefined,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// SINGLE-PURPOSE READS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * The cross-domain nearby aggregate.
 *
 * The closest thing the platform has to a native map query, and the basis for
 * the nearby rail (§38) and the density estimate the heat-map adapter derives
 * from (FRONTEND-MAPS-GAP-012).
 */
export async function fetchNearby(
  center: GeoCoordinate,
  radiusKm: number,
  options: RequestOptions & { resourceTypes?: readonly NearbyGroupKey[] } = {}
): Promise<NearbyResult> {
  const safe = coordinateForRequest(center, 'search');

  const response = await apiClient.get('/location/nearby', {
    params: {
      latitude: safe.latitude,
      longitude: safe.longitude,
      radiusKm: nearbyRadiusKm(radiusKm),
      resourceTypes: nearbyResourceTypes(options.resourceTypes),
    },
    signal: options.signal,
  });

  // Every group used to be read from the top level of the envelope, typed as
  // the verticals' own objects — a cast, so it compiled and returned nothing.
  // `readNearby` reads `groups`, and the items are what they are: pins with a
  // title, a distance and their owner's payload.
  return readNearby(response.data);
}

/**
 * The `resourceTypes` parameter for `/location/nearby`: one comma-separated
 * string, which is what the route splits. Absent asks every vertical.
 *
 * The alerts reads name theirs. Without it, every alert refresh — once a minute,
 * and on every live signal — asked housing, jobs, the marketplace, events,
 * providers and guides as well, and threw their answers away.
 */
export function nearbyResourceTypes(types: readonly NearbyGroupKey[] | undefined): string | undefined {
  return types && types.length > 0 ? types.join(',') : undefined;
}

/** Active community alerts near a point, as `CommunityAlert`. */
export async function fetchAlertsNear(
  center: GeoCoordinate,
  radiusKm: number,
  options: RequestOptions = {}
): Promise<CommunityAlert[]> {
  const nearby = await fetchNearby(center, radiusKm, { ...options, resourceTypes: ['updates'] });

  if (nearbyUnavailable(nearby, 'updates')) {
    throw new Error('The community updates near this point could not be read.');
  }

  return nearby.groups.updates
    .map((item) => nearbyAlert(item))
    .filter((alert): alert is CommunityAlert => alert !== null)
    .filter((alert) => alert.status !== 'Expired' && alert.status !== 'Withdrawn');
}

/**
 * One alert.
 *
 * ── This was a 404 on every alert the member opened ────────────────────────
 *
 * The path was `/updates/{id}`, and the doc comment above it called that "the
 * real community-update route". **The platform maps no `/updates` route at
 * all**, and no endpoint anywhere mentions `CommunityUpdate` — confirmed
 * against the published OpenAPI contract *and* against backend source, since
 * an absent path in a document is weaker evidence than an absent route.
 *
 * Found by the Wave M-1 contract check, and worth recording why it survived so
 * long: `searchAlerts` immediately above reads **the same objects** out of
 * `/location/nearby`, which does exist. So the list of alerts worked and only
 * the detail failed — the surface looked healthy right up to the tap.
 *
 * A community update *is* a community post. Wave D-2 established that the
 * backend deliberately shaped `CommunityPostResponse` to the client's own
 * field names, to the point of serving the same value twice under two spellings
 * — `postId` and `updateId`, `body` and `description`. Every field
 * `toCommunityAlert` reads (`updateId`, `category`, `status`, `isExpired`,
 * `expiresAt`) is on that response, which is why the type below is honest
 * rather than a cast that happens to compile.
 */
export async function fetchAlert(
  id: string,
  options: RequestOptions = {}
): Promise<CommunityAlert> {
  // Everything a `CommunityUpdate` names but `authorId`: the post names its
  // author `author`, and nothing that draws an alert reads it (RMD-009).
  const response = await apiClient.get<Envelope<Omit<CommunityUpdate, 'authorId'>>>(`/community/posts/${id}`, {
    signal: options.signal,
  });
  return toCommunityAlert(response.data.data);
}

/**
 * The neighbourhood id for a coordinate.
 *
 * Derived by slugifying the name the reverse-geocode route returns, which is
 * the same derivation `/neighborhood/{id}` expects. It is fragile — a rename
 * breaks the link and two cities with the same neighbourhood name collide — and
 * FRONTEND-MAPS-GAP-013 asks for a stable identifier for exactly this reason.
 */
export function neighborhoodIdFor(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, '-');
}

/** Straight-line kilometres, for surfaces that speak the platform's km. */
export { toKm };
