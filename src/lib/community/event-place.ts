// ─────────────────────────────────────────────────────────────────────────────
// Where an event is, as a form holds it
//
// The server keeps a place and its venue as they are sent, whole. What a form does not show has to
// go back with the rest, or moving an event across the road would take away its postcode.
// ─────────────────────────────────────────────────────────────────────────────

import type { RelocateEventRequest } from '@/lib/api/community-life-api';
import type { EventWire } from '@/lib/api/event-wire';
import { coordinatesOf } from '@/lib/platform/place-coordinates';

/** Where an event is, on the form that creates one and on the one that changes it. */
export interface EventPlace {
  cityName: string;
  /** The part of the town, as somebody would say it. */
  areaName: string;
  addressLine: string;
  landmark?: string;
  /** The map's pin. Both or neither: see `coordinatesOf`. */
  latitude?: number | null;
  longitude?: number | null;
  /** Only an event that has one of these is asked for it. The form that creates one has none. */
  venueName?: string;
  addressLine2?: string;
  postalCode?: string;
}

type Place = NonNullable<EventWire['location']>;

const orNull = (text = ''): string | null => text.trim() || null;

/** A neighbourhood is picked from a list the app has no picker for, so it is shown by its name. */
const areaOf = ({ neighborhoodName, regionName }: Place) => neighborhoodName ?? regionName ?? '';

/** Where the event is now. Null for one that is online, which has no address. */
export function placeFrom({ attendanceMode, location, venue }: EventWire): EventPlace | null {
  if (attendanceMode === 'Online') return null;
  return {
    cityName: location?.cityName ?? '',
    areaName: areaOf(location ?? {}),
    addressLine: venue?.addressLine1 ?? '',
    landmark: venue?.landmark ?? '',
    ...coordinatesOf(venue),
    ...(venue?.name ? { venueName: venue.name } : {}),
    ...(venue?.addressLine2 ? { addressLine2: venue.addressLine2 } : {}),
    ...(venue?.postalCode ? { postalCode: venue.postalCode } : {}),
  };
}

/**
 * The place with this part of it changed. An area is part of its town, so it is not taken along to
 * another one, unless it was typed for that.
 */
export function changePlace(place: EventPlace, part: Partial<EventPlace>, asItWas: EventPlace): EventPlace {
  const changed = { ...place, ...part };
  const isLeftBehind = changed.cityName !== place.cityName && place.areaName === asItWas.areaName;
  return isLeftBehind ? { ...changed, areaName: '' } : changed;
}

/** Whether it says where people have to be. The server asks for one of these three. */
export const isSomewhere = ({ venueName, addressLine, landmark }: EventPlace): boolean =>
  [venueName, addressLine, landmark].some((line) => orNull(line) !== null);

/** The whole place, with what the event says now and the form does not show. */
export function toRelocation(place: EventPlace, { location, venue }: EventWire): RelocateEventRequest {
  const isThere =
    place.cityName.trim() === (location?.cityName ?? '') && place.areaName.trim() === areaOf(location ?? {});

  return {
    // The one it is in. Whoever moves it may live in another.
    countryCode: location?.countryCode ?? '',
    cityName: orNull(place.cityName),
    regionName: isThere ? (location?.regionName ?? null) : orNull(place.areaName),
    neighborhoodAreaId: isThere ? (location?.neighborhoodAreaId ?? null) : null,
    venue: {
      name: orNull(place.venueName),
      addressLine1: orNull(place.addressLine),
      addressLine2: orNull(place.addressLine2),
      landmark: orNull(place.landmark),
      postalCode: orNull(place.postalCode),
      ...coordinatesOf(place),
      onlineUrl: venue?.onlineUrl ?? null,
    },
  };
}
