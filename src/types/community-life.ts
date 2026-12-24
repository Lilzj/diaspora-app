// ─────────────────────────────────────────────────────────────────────────────
// Community Life Module — Types and Interfaces
// ─────────────────────────────────────────────────────────────────────────────

export type EventCategory =
  | 'Wedding'
  | 'Naming Ceremony'
  | 'Birthday'
  | 'Graduation'
  | 'Football Match'
  | 'Basketball'
  | 'Concert'
  | 'Comedy Show'
  | 'Networking'
  | 'Career Fair'
  | 'Job Fair'
  | 'Business Seminar'
  | 'Conference'
  | 'Training'
  | 'Workshop'
  | 'Church Program'
  | 'Mosque Event'
  | 'Bible Study'
  | 'Prayer Meeting'
  | 'Youth Program'
  | 'Cultural Festival'
  | 'Independence Celebration'
  | 'Food Festival'
  | 'Picnic'
  | 'Volunteer Activity'
  | 'Charity Event'
  | 'Embassy Event'
  | 'Student Orientation'
  | 'Other';

export type OrgCategory =
  | 'Churches'
  | 'Mosques'
  | 'Associations'
  | 'Embassies'
  | 'Student Associations'
  | 'Professional Associations'
  | 'Community Centres'
  | 'NGOs'
  | 'Doctors'
  | 'Lawyers'
  | 'Accountants'
  | 'Immigration Consultants'
  | 'Cultural Organizations'
  | 'Sports Clubs'
  | 'Business Associations'
  | 'Volunteer Organizations'
  | 'Restaurants' // future-ready
  | 'Other';

/**
 * The server's `RsvpStatus`, plus `null` for "no RSVP".
 *
 * **Remediation Wave A′ — `'Maybe'` was never a platform value.** The backend
 * enum has seven members and none of them is `Maybe`, so a member who tapped it
 * was choosing a state the server could not store. It is replaced by
 * `Interested`, which is what it meant.
 *
 * Only `Interested` and `Going` may be *sent*. The remaining four are lifecycle
 * states the server assigns and the client renders: `Waitlisted` when an event
 * is full, `CheckedIn` and `Attended` afterwards, `NoShow` when somebody did not
 * arrive, `Cancelled` when the RSVP was withdrawn or the event was called off.
 */
export type RSVPStatus =
  | 'Interested'
  | 'Going'
  | 'Waitlisted'
  | 'CheckedIn'
  | 'Attended'
  | 'Cancelled'
  | 'NoShow'
  | null;

/**
 * `RsvpResponse` — what the RSVP routes return.
 *
 * `waitlistPosition` is the field that closes COMMUNITY-LIFE-GAP-005's "event
 * full" half: it is 1-based and non-null only while `status` is `Waitlisted`.
 */
export interface RsvpRecord {
  rsvpId: string;
  eventId: string;
  organizationId?: string | null;
  attendeeUserId: string;
  status: Exclude<RSVPStatus, null>;
  partySize: number;
  note?: string | null;
  /** Never null. `None` while the RSVP is live. */
  declineReason: string;
  respondedAt: string;
  checkedInAt?: string | null;
  checkInMethod?: string | null;
  revision: number;
  waitlistPosition?: number | null;
  seriesId?: string | null;
}

/**
 * `EventSummaryResponse`. Enough of an event to render a row.
 *
 * Served alongside the RSVPs on `/rsvps/mine` so a list of ten events is one
 * request rather than eleven.
 */
export interface EventSummary {
  eventId: string;
  title: string;
  slug: string;
  categoryKey: string;
  summary: string;
  organizationId?: string | null;
  organizationName?: string | null;
  startsAt: string;
  endsAt: string;
  timeZoneId: string;
  attendanceMode: string;
  venueName?: string | null;
  /**
   * As `LocationResponse` sends it. This was `EventLocation`, whose `areaName`,
   * `addressLine`, `landmark` and `distanceKm` the RSVP page never sends; no
   * screen read them from it (RMD-009).
   */
  location: CommunityLifePlace;
  coverMediaId?: string | null;
  isFree: boolean;
  isFamilyFriendly: boolean;
}

/**
 * Where an event or organisation is, as `LocationResponse` sends it.
 *
 * Narrower than `EventLocation`, which declares an `areaName` and an
 * `addressLine` no community-life route sends: this is the server's shape and
 * nothing else.
 */
export interface CommunityLifePlace {
  countryCode?: string | null;
  regionName?: string | null;
  cityName?: string | null;
  neighborhoodName?: string | null;
  displayName?: string | null;
  /** The organisation's own pin, or an event's venue's. Null when none was given. */
  latitude?: number | null;
  longitude?: number | null;
}

/**
 * `OrganizationSummaryResponse` — one row of an organisation search page.
 *
 * The map's organisation layer has read this since RMD-007, and the Directory
 * and Community search since RMD-009. Each read the rows as the full
 * `CommunityOrganization` before that, which the summary is not: it sends
 * `organizationId` and a type key where that type has `id` and a category, so
 * every Directory card and every organisation in search opened
 * `/community-life/org/undefined`.
 */
export interface OrganizationSearchCard {
  organizationId: string;
  name: string;
  organizationTypeKey?: string | null;
  location?: CommunityLifePlace | null;
  logoMediaId?: string | null;
  isVerified?: boolean;
  /** The row's one count of people. It has no follower count. */
  memberCount?: number | null;
}

/**
 * `RsvpPageResponse`. The caller's own RSVPs, and the events they are for.
 *
 * **Two arrays, joined on `eventId`.** The server sends the RSVPs and the event
 * summaries side by side rather than nesting one in the other, which keeps a
 * page of ten to a single request. The join is the client's to make — see
 * `joinRsvpsToEvents`, which is where it is made once rather than in every
 * screen that reads this.
 */
export interface MyRsvpPage {
  items: RsvpRecord[];
  events: EventSummary[];
  nextCursor?: string | null;
  hasMore: boolean;
}

/**
 * One row of "what am I going to": an RSVP with the event it belongs to.
 *
 * `event` is nullable because the join can miss. The server sends both arrays
 * from the same query and they should always agree, but a row whose event is
 * absent must render as an RSVP with an unknown event rather than disappear —
 * silently dropping somebody's commitment is the worse failure.
 */
export interface MyRsvp {
  rsvp: RsvpRecord;
  event: EventSummary | null;
}

export interface EventLocation {
  cityName: string;
  areaName: string;
  addressLine: string;
  landmark?: string;
  latitude?: number;
  longitude?: number;
  distanceKm?: number;
  /**
   * The country the event or organisation **is in** — the server's
   * `Location.CountryCode`, which is what `GET /community-life/events?countryCode=`
   * and `?…organizations?countryCode=` filter on
   * (`CommunityEventRepository.cs:619`, `OrganizationRepository.cs:291`).
   *
   * Added by Remediation Wave J because the browse routes bind that filter and
   * this type had no field for it, so a caller could send the filter and never
   * be able to read the value back.
   *
   * **Not the organiser's country of origin**, and therefore not a community
   * marker. `lib/community/scope.ts` projects a community onto a *heritage*
   * country; the two are different questions and conflating them would put a
   * Nigerian-community event in London outside a Nigerian-community scope.
   */
  countryCode?: string;
}

export interface EventContact {
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
}

export interface AgendaItem {
  id: string;
  time: string;
  title: string;
  description?: string;
}

export interface EventHost {
  id: string;
  name: string;
  avatarUrl?: string;
  type: 'Organization' | 'User';
  isVerified: boolean;
}

/**
 * `EventCapacityResponse`. How many can come, and how many said they would.
 *
 * **Served on every event and read by nothing until now.** `EventResponse.
 * Capacity` is a *required* field on the wire — seven values arriving with
 * every event — and the client modelled none of it. So a member saw no sign an
 * event was filling up, and none that it was already full: they tapped "Going"
 * and were told afterwards they were fourth on a waitlist. The information to
 * say so beforehand arrived with the event.
 *
 * **Totals only, deliberately.** Who is coming is the most socially sensitive
 * thing the module holds and is served from the attendee endpoint under the
 * organisation's own visibility rules, so nothing here names anybody.
 */
export interface EventCapacity {
  /** Null means uncapped — not zero, which would read as "no places". */
  maximum?: number | null;
  goingCount: number;
  interestedCount: number;
  waitlistCount: number;
  /** Organisers only: a live attendance figure at the door. */
  checkedInCount?: number | null;
  remainingPlaces?: number | null;
  /** The server's answer, never derived here — see `isEventFull`. */
  isFull: boolean;
}

/**
 * Where an event is in its life.
 *
 * `Draft` is the one that matters to a screen: an event nobody but its
 * organisers can see. The sweep sets `InProgress` and `Completed` from the
 * clock, so a client never writes those.
 */
export type EventLifecycle =
  | 'Draft'
  | 'Published'
  | 'InProgress'
  | 'Completed'
  | 'Cancelled'
  | 'Archived';

export interface Event {
  id: string;
  title: string;
  description: string;
  coverImage: string;
  /** The pictures on its page, the cover first: media identifiers, which `PagePhoto` draws. Addresses in mocks. */
  gallery: string[];
  category: EventCategory;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  endTime: string; // HH:MM
  /**
   * The day it ends, in the event's own zone, only when that is not `date`: a
   * two-day conference, or an evening running past midnight. Absent for a
   * same-day event, so a screen that ignores it is still right for those.
   */
  endDate?: string; // YYYY-MM-DD
  timezone: string;
  location: EventLocation;
  /**
   * The entry fee, when one is known.
   *
   * **The platform sends no amount.** `EventResponse` says only `isFree`, so
   * this is 0 for a free event and `undefined` for a paid one — read
   * `isFree`, not the absence of a price, or you relabel every paid event FREE.
   */
  price?: number;
  currency?: string; // GBP, USD, NGN, etc.

  /**
   * Draft, Published, Cancelled — the platform's own word for it.
   *
   * Nothing read this, so no screen could tell a draft from an announced
   * event, and the organiser had no way to see that their event was still
   * invisible to everyone.
   */
  status?: EventLifecycle;

  /** Who can see it once published. The platform's word, unmapped. */
  visibility?: string | null;

  /** What the platform says about money: the only field it actually sends. */
  isFree?: boolean;

  /** Where it is being held, when the platform names a venue. */
  venueName?: string | null;
  /**
   * **The server sends no such object.** `EventResponse` carries `hostName`,
   * `organizerUserId`, `organizationId`, `organizationName` and
   * `isOrganizerVerified` — five flat fields, no nesting — and this was
   * declared required. The event screen read `event.host.type` and killed the
   * process on every real event with `Cannot read property 'type' of
   * undefined`.
   *
   * It survived because the mock catalogue does supply a nested host, so every
   * development build worked, and because the deployment had no events at all,
   * so nobody could open one.
   *
   * Optional now, and populated only by mocks and older cached events. Read it
   * through `eventHost`, which prefers the fields the server actually sends.
   */
  host?: EventHost;

  /** The organiser's display name, flat, as the server sends it. */
  hostName?: string | null;
  organizerUserId?: string | null;
  organizationId?: string | null;
  organizationName?: string | null;
  /**
   * The community the host posted it in — `EventResponse.communityId`, set at
   * creation only (21 Oct 2026). Null for an event posted in no community.
   */
  communityId?: string | null;
  isOrganizerVerified?: boolean;
  agenda?: AgendaItem[];
  contact?: EventContact;
  rsvpStatus: RSVPStatus;
  /**
   * How full it is. Optional on the type and required on the wire: a cached
   * event stored before this field was read back has none, and a screen that
   * assumed it would crash on somebody's saved list.
   */
  capacity?: EventCapacity | null;
  isSaved?: boolean;
  viewCount: number;
  shareCount: number;
  saveCount: number;
  createdAt: string;
}

export interface OrgContact {
  phone?: string;
  email?: string;
  website?: string;
  facebook?: string;
  instagram?: string;
}

export interface OrgLeader {
  name: string;
  role: string;
}

export interface OpeningHour {
  day: string; // Monday, Tuesday, etc.
  hours: string; // e.g. "09:00 - 17:00" or "Closed"
}

/**
 * An organisation as the platform sends it.
 *
 * **Not `CommunityOrganization`.** That type is the mock catalogue's shape and
 * disagrees with the wire on almost every name — `id`/`organizationId`,
 * `logo`/`logoMediaId`, `coverImage`/`coverMediaId`, `category`/
 * `organizationTypeKey`, `openingHours`/`operatingHours` — and it carries
 * `rating`, `reputationLevel`, `followersCount` and `isFollowing`, none of
 * which the platform sends at all.
 *
 * The organisation screen reads the wire's names, so this is the type it
 * should have been holding. It held `any`, which is why three of those reads
 * were wrong and nothing said so.
 */
export interface OrganizationWire {
  organizationId: string;
  name: string;
  shortName?: string | null;
  slug?: string;
  organizationTypeKey?: string;
  organizationTypeName?: string | null;
  summary?: string;
  description?: string | null;
  mission?: string | null;
  vision?: string | null;

  location?: {
    countryCode?: string;
    regionName?: string | null;
    cityName?: string | null;
    neighborhoodName?: string | null;
    /** The platform's one-line rendering of the place. There is no address. */
    displayName?: string;
  } | null;

  /** Ways to reach the organisation. **Social links are not in here.** */
  contact?: {
    phone?: string | null;
    whatsApp?: string | null;
    email?: string | null;
    website?: string | null;
    contactName?: string | null;
  } | null;

  /**
   * Its social channels, in their own object.
   *
   * `youTube` and not `youtube`: the property is `YouTube` on the wire and the
   * camel-case policy lowercases only the leading run.
   */
  socialLinks?: {
    facebook?: string | null;
    instagram?: string | null;
    twitter?: string | null;
    youTube?: string | null;
    linkedIn?: string | null;
    tikTok?: string | null;
  } | null;

  /** Plain strings. What the organisation says it offers. */
  services?: string[];
  leaders?: Array<{
    id?: string;
    name?: string;
    role?: string;
    memberUserId?: string | null;
    photoMediaId?: string | null;
    order?: number;
  }>;
  /**
   * The same rows `OperatingHourWire` describes in
   * `lib/api/community-life-api.ts`, which documents `day` and `isClosed`
   * as always present. They were optional only here, and the organisation
   * screen's `any[]` is what kept the two declarations from meeting.
   */
  operatingHours?: Array<{
    id?: string;
    day: string;
    opensAt?: string | null;
    closesAt?: string | null;
    isClosed: boolean;
    note?: string | null;
  }>;
  media?: Array<{ mediaId?: string; role?: string; order?: number; caption?: string | null }>;
  guides?: Array<{ guideId?: string; title?: string; slug?: string }>;

  /**
   * Optimistic concurrency. `OrganizationResponse.Revision` is required on the
   * wire and was never declared here, so no write could send it back — and
   * `EnsureEditable(baseRevision)` skips the check when it is absent. Two
   * administrators editing the same profile silently overwrote each other.
   */
  revision?: number;

  logoMediaId?: string | null;
  coverMediaId?: string | null;
  isVerified?: boolean;
  verificationBadge?: string | null;
  statistics?: {
    memberCount?: number;
    publishedEventCount?: number;
    completedEventCount?: number;
    administratorCount?: number;
    volunteerCount?: number;
    pendingRequestCount?: number;
  } | null;
  status?: string;
  visibility?: string | null;
  providerId?: string | null;
  /**
   * The member who owns the organisation, and therefore who a message to it reaches.
   *
   * An organisation is not a user and cannot be the other party in a conversation. This screen
   * used to address the organisation's own identifier, and the platform accepted it — storing a
   * conversation nothing could deliver to. It refuses that now, so the message goes to the person
   * who runs the organisation.
   */
  ownerUserId?: string | null;
  /**
   * The viewer's own role in this organisation, or null when they have none.
   *
   * `Administrator` and `Owner` are the two the platform describes as managing
   * the page, so they are what gates the publish control — a capability the
   * server states rather than one the client infers from an id.
   */
  viewerMembershipRole?: string | null;
  /**
   * `Active`, or absent. A request or an invitation still waiting is absent too: the server fills
   * this for current members only, so `fetchMyOrganizationMembership` is what knows about those.
   */
  viewerMembershipStatus?: string | null;

  /**
   * How this organisation takes members.
   *
   * `Open` — anyone joins immediately. `RequestToJoin` — anyone may ask and an
   * administrator decides. `InviteOnly` — only people an administrator invites.
   * `Closed` — nobody, for now; the page stays and the door is shut.
   *
   * All four arrive on every organisation and the client modelled none of them,
   * which is how a card promising "discounts at partner businesses" came to sit
   * on every profile with a Join button that opened "Coming Soon".
   */
  membershipPolicy?: string | null;
  /** What the organisation asks of a member, in its own words. */
  membershipRequirements?: string | null;
  /** Whether the door is open at all. False for `Closed`, and for an archived body. */
  acceptsMembership?: boolean;

  createdAt?: string;
}

/** What somebody may do in an organisation, least to most. */
export type OrganizationMembershipRole =
  | 'Member'
  | 'Volunteer'
  | 'Moderator'
  | 'Organizer'
  | 'Administrator'
  | 'Owner';

/** Where somebody stands with an organisation. `Requested` and `Invited` wait on an answer. */
export type OrganizationMembershipStatus =
  | 'Requested'
  | 'Invited'
  | 'Active'
  | 'Rejected'
  | 'Left'
  | 'Removed'
  | 'Lapsed';

/**
 * One person's membership of one organisation, as the platform sends it.
 *
 * Not `OrganizationMember` in `community-advanced.ts`, which is somebody in an organisation's paid
 * programme. The two are separate records on the server.
 */
export interface OrganizationMembershipWire {
  membershipId: string;
  organizationId: string;
  memberUserId: string;
  /** On the member list, for whoever runs it. Not for an account waiting to be deleted. */
  displayName?: string | null;
  status: OrganizationMembershipStatus;
  /** On an invitation, the role being offered. */
  role: OrganizationMembershipRole;
  /** What the person asking wrote. On an invitation, what the inviter wrote. */
  requestMessage?: string | null;
  requestedAt: string;
  joinedAt?: string | null;
  /** When they left or were removed. Null for anybody who belongs. */
  endedAt?: string | null;
}

/**
 * An owner's offer to hand an organisation to one of its members, as the platform sends it to the
 * owners and to the member who was asked. Everybody else is told that there is none.
 */
export interface OwnershipOfferWire {
  offerId: string;
  organizationId: string;
  /** Whoever was asked may not be able to open the organisation's page, so its name comes with it. */
  organizationName: string;
  /** `Offered` while it can be answered. One that was accepted or taken back is not sent. */
  status: 'Offered' | 'Declined' | 'Expired';
  /** Whether the reader is the member who was asked. */
  isForYou: boolean;
  offeredByName?: string | null;
  offeredToName?: string | null;
  /** What the owner wrote to them. */
  message?: string | null;
  /** Why they said no, if they said. */
  declineReason?: string | null;
  offeredAt: string;
  expiresAt: string;
  /** When they said no. */
  answeredAt?: string | null;
}

/**
 * The development fixtures' organisation, and nothing the server sends: no
 * organisation route has an `id`, a `category`, a `logo` address or a follower
 * count. The browse mock turns each fixture into the row the route does send
 * (`toOrganizationSummaryRow`), and the screens read that row,
 * `OrganizationSearchCard`, or the whole body, `OrganizationWire` (RMD-009).
 */
export interface CommunityOrganization {
  id: string;
  name: string;
  logo: string;
  coverImage: string;
  category: OrgCategory;
  description: string;
  mission: string;
  services: string[];
  location: EventLocation;
  contact: OrgContact;
  isVerified: boolean;
  rating?: number;
  followersCount: number;
  leaders?: OrgLeader[];
  createdAt: string;
}

export interface Holiday {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  type: 'National' | 'Community';
  countryCode: string;
  description?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  type: 'Event' | 'Holiday' | 'Reminder';
  associatedId?: string; // event id or holiday id
  color?: string;
}

/**
 * `CalendarEntryResponse` — one row of `GET /community-life/calendar`.
 *
 * Not the `CalendarEvent` the screen draws, and never was: the screen's type
 * is a date string and a time, and this is an instant, the zone it is local
 * to, and the source that contributed it. `toCalendarEvent` is the one place
 * that turns one into the other (RMD-008).
 */
export interface CalendarEntryWire {
  id: string;
  title: string;
  startsAt: string;
  endsAt?: string | null;
  /** The IANA zone the times are local to: an event's venue's. Null when the source has none. */
  timeZoneId?: string | null;
  isAllDay: boolean;
  /** The source's own word for the row. For an event it is the category key, never "Event". */
  entryType: string;
  description?: string | null;
  countryCode?: string | null;
  /** Set when the row is one of the platform's events, so a tap can open it. */
  eventId?: string | null;
  sourceKey: string;
}

/**
 * `CommunityCalendarResponse`. The entries sit inside it, beside the window
 * and the sources that answered; it is not a list.
 */
export interface CommunityCalendarWire {
  from: string;
  to: string;
  countryCode?: string | null;
  neighborhoodAreaId?: string | null;
  entries: CalendarEntryWire[];
  sources: string[];
}

// Creation Wizard Form states
/**
 * The event wizard's local state.
 *
 * ── Remediation: this form could not create an event ────────────────────────
 *
 * `CreateEventRequest` declares six `required` members — `Title`, `Summary`,
 * `CategoryKey`, `StartsAt`, `EndsAt`, `CountryCode` — and this form supplied
 * exactly one of them. C# `required` means System.Text.Json **refuses the body
 * before any handler runs**, so every publish and every draft-save 400'd.
 *
 * It was invisible to every earlier wave because those verified *responses*, and
 * there was no response to inspect. It took the request-binding check, which
 * compares what leaves the device against the DTO the route binds.
 *
 * Three fields below are new and each answers a `required` member that had no
 * source at all: `summary`, `countryCode`, and the IANA `timeZoneId` that
 * replaces an abbreviation the server cannot parse.
 */
export interface EventFormState {
  /**
   * Where the town picked in `TownPicker` is (Google). The form has no venue
   * pin, so these go out as the venue's coordinates, which the event is filed
   * by (14 Oct 2026). Absent when the town was typed with no match.
   */
  latitude?: number | null;
  longitude?: number | null;
  /** A server event-category key (`networking`), from `/community-life/catalogue`. */
  category: string;
  title: string;
  /**
   * The one-line blurb. **Required by the server**, and genuinely distinct from
   * `description` — the DTO declares `Summary` required and `Description`
   * optional, so a list card can show the short form without loading the long
   * one. Deriving it by truncating `description` was rejected: a sentence cut at
   * 140 characters reads as a mistake, and the member is the only one who knows
   * what the short version should say.
   */
  summary: string;
  description: string;
  /**
   * Null when the member clears the picker, which is what
   * `ImagePickerInput.onChangeImage` hands back. This was `string`, and the
   * generic `updateField` is what made the difference visible; every reader
   * already tests it for truth before using it.
   */
  coverImage: string | null;
  gallery: string[];
  date: string;
  time: string;
  endTime: string;
  /**
   * The last day, for an event that runs over several days (a two-day conference,
   * a weekend festival). Empty means the event ends on `date`, or past midnight
   * into the next day when `endTime` is before `time`.
   */
  endDate: string;
  /**
   * The event's IANA zone — `Europe/London`, `Africa/Lagos`.
   *
   * Was an abbreviation (`'BST'`), which `TimeZoneId` cannot parse and which is
   * ambiguous anyway: `BST` is British Summer Time for half the year and
   * Bangladesh Standard Time all of it. `startsAt`/`endsAt` are computed *in*
   * this zone, so getting it wrong moves the event by hours.
   */
  timezone: string;
  /**
   * ISO-3166-1 alpha-2, **required by the server**.
   *
   * Defaulted from the member's `countryOfResidence` — required at registration
   * since Wave A — but **editable**, because where an event is need not be where
   * its organiser lives, and a diaspora platform is the last place to assume
   * otherwise. Not silently defaulted: Wave A had to remove `|| 'GB'` fallbacks
   * from the registration flow for the same reason, and a listing filed under
   * the wrong country is worse than a form with one more question.
   */
  countryCode: string;
  cityName: string;
  areaName: string;
  addressLine: string;
  landmark?: string;
  organizerName: string;
  phone?: string;
  whatsapp?: string;
  website?: string;
  email?: string;
  /**
   * Whether there is anything to pay at the door.
   *
   * Replaces `price` and `currency`. The server has **no price field** and says
   * why: *"paid events and ticketing are explicitly out of scope, and a price
   * field would be the first half of a payment system."* So the amount a member
   * typed was collected, shown back to them on the confirm step, and dropped —
   * and an event advertised at £15 in the preview would have published as free.
   */
  isFree: boolean;
  /**
   * Recurrence is a **separate contract** — `POST /community-life/events/series`
   * with its own occurrence model. `CreateEventRequest` has no recurrence field
   * of any kind, so these two were collected and discarded.
   *
   * Kept in the form state, and the UI now says plainly that a repeating event
   * has to be created as a series, rather than offering a toggle that does
   * nothing. Removing them outright would lose the member's intent silently,
   * which is the same failure one layer down.
   */
  isRecurring?: boolean;
  recurrencePattern?: string;
  neighborhood?: string;
}

export interface OrgFormState {
  /**
   * Where the town picked in `TownPicker` is (Google), which the organisation
   * is filed by (14 Oct 2026). Absent when the town was typed with no match, or
   * filled from the discovery location.
   */
  latitude?: number | null;
  longitude?: number | null;

  /** A server organisation-type key (`charity`), from `/community-life/catalogue`. */
  category: string;
  name: string;
  /**
   * The one line people see in a list. `CreateOrganizationRequest.Summary` is
   * **required**, and the form never had a field for it — so every attempt to
   * register an organisation was refused before it left the building.
   */
  summary: string;
  description: string;
  mission: string;
  /**
   * Null when the member clears the picker, which is what
   * `ImagePickerInput.onChangeImage` hands back. This was `string`, and the
   * generic `updateField` is what made the difference visible; every reader
   * already tests it for truth before using it.
   */
  logo: string | null;
  coverImage: string | null;
  services: string[];
  cityName: string;
  areaName: string;
  addressLine: string;
  /** ISO-3166 alpha-2. Required by the create route; defaulted from residence. */
  countryCode: string;
  phone?: string;
  whatsapp?: string;
  /**
   * The organisation's social channels.
   *
   * The form had inputs for these with **no `value` and no `onChangeText`** —
   * a member typed a Facebook link and it went nowhere, not even into state.
   * `CreateOrganizationRequest.SocialLinks` has accepted them all along.
   */
  facebook?: string;
  instagram?: string;
  twitter?: string;
  email?: string;
  website?: string;
  /*
   * **`openingHours` is gone from the register form.**
   *
   * It was three hardcoded rows with no editor behind them and no payload in
   * front of them: `CreateOrganizationRequest` has never accepted opening
   * hours, so `buildPayload` correctly dropped them and the form was carrying
   * a constant nobody could change and nothing could send.
   *
   * Hours are set afterwards, on the organisation's own profile, against
   * `PUT /organizations/{id}/operating-hours` — in the structured shape the
   * platform actually uses, which this free-text `{ day, hours }` pair could
   * not have expressed anyway.
   */
  verificationDocument?: string;
  /*
   * **`hasMembershipPlans` is gone.** It backed a toggle offering to "enable
   * members to subscribe or buy membership plans" — a paid tier this platform
   * does not have — and `CreateOrganizationRequest` has never declared such a
   * field, so it was never sent.
   */
  /** `Open`, `RequestToJoin`, `InviteOnly` or `Closed`. Accepted by the create request. */
  membershipPolicy: string;
  /** What this body asks of a member, in its own words. Optional. */
  membershipRequirements?: string;
}
