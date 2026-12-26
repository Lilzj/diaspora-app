/**
 * A server that holds one event, for the form that changes it. It keeps what it is sent, so a test
 * can look at what the event says in the end, and refuses what the real one refuses.
 *
 * Its rules are the backend's, from the handlers of Community Life that change an event:
 *
 * - every change raises the revision, and one written against an older revision is refused;
 * - the date and the place are replaced whole, so what is not sent back is gone;
 * - a repeat of what the event already says is taken, and changes nothing;
 * - no event is moved to where it would already be over, and none ends before it starts;
 * - one that people come to needs somewhere to be, and one that is online has no address;
 * - one `PATCH` checks the revision again for each thing it changes.
 */
import type MockAdapter from 'axios-mock-adapter';
import { ME, refusal } from './community-life';
import { NOWHERE } from './drafts';
import { standIn, type Answer, type Fields } from './stand-in';

export const EVENT_ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e';
/** Where it is read and changed. */
export const EVENT = `events/${EVENT_ID}`;

/** The server's own clock, or the days in these tests would one day be in the past. */
const NOW = Date.parse('2027-01-04T09:00:00Z');

/** Friday 12 March 2027, from 12:00 to 15:00 in Rose Hill. Three people are going. */
const LUNCH = {
  eventId: EVENT_ID,
  title: 'Independence Day lunch',
  summary: 'Lunch for everybody from home',
  description: 'Bring a dish.',
  categoryKey: 'networking',
  categoryName: 'Networking',
  organizerUserId: ME,
  organizationId: null,
  seriesId: null,
  schedule: {
    startsAt: '2027-03-12T08:00:00+00:00',
    endsAt: '2027-03-12T11:00:00+00:00',
    timeZoneId: 'Indian/Mauritius',
    registrationDeadline: null as string | null,
    checkInOpensAt: null as string | null,
  },
  attendanceMode: 'InPerson',
  location: {
    countryCode: 'MU',
    regionName: 'Plaines Wilhems' as string | null,
    cityName: 'Rose Hill' as string | null,
    neighborhoodName: null as string | null,
    neighborhoodAreaId: null as string | null,
  },
  venue: {
    name: null as string | null,
    addressLine1: '12 Royal Road' as string | null,
    addressLine2: null as string | null,
    landmark: 'Opposite the bus station' as string | null,
    postalCode: null as string | null,
    latitude: -20.24 as number | null,
    longitude: 57.47 as number | null,
    onlineUrl: null as string | null,
  },
  capacity: { maximum: 40 as number | null, goingCount: 3, interestedCount: 0, waitlistCount: 0, isFull: false },
  contact: { phone: null, whatsApp: null, email: 'host@example.org', website: null, contactName: 'Priya' },
  media: [] as { mediaId: string; role: string; order: number }[],
  isFree: true,
  status: 'Published',
  visibility: 'Public',
  revision: 4,
};

export type HeldEvent = typeof LUNCH;

/** How the server writes an instant. */
const told = (instant: unknown) =>
  typeof instant === 'string' ? new Date(instant).toISOString().replace('.000Z', '+00:00') : null;

const refuse = (status: number, code: string, detail: string): Answer => [
  status,
  refusal(`community-life.${code}`, detail),
];

const LOCKED: Record<string, Answer> = {
  Cancelled: refuse(409, 'event.cancelled', 'That event has been cancelled.'),
  Completed: refuse(409, 'event.completed', 'That event is over.'),
};

/** Only what was sent. */
const given = (fields: Fields) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));

export function serveEvent(mock: MockAdapter, over: Partial<HeldEvent> = {}) {
  let event: HeldEvent = { ...LUNCH, ...over };

  /** Changes one thing. Answers why not, or nothing. */
  const change = (part: Fields, baseRevision: unknown): Answer | null => {
    if (LOCKED[event.status]) return LOCKED[event.status];
    if (typeof baseRevision === 'number' && baseRevision !== event.revision) {
      return refuse(
        409,
        'revision.conflict',
        'Somebody else changed this while you were editing. Reload and try again.'
      );
    }
    const next = { ...event, ...part };
    if (JSON.stringify(next) !== JSON.stringify(event)) event = { ...next, revision: event.revision + 1 };
    return null;
  };

  const reschedule = ({ startsAt, endsAt, timeZoneId, registrationDeadline, checkInOpensAt, baseRevision }: Fields) => {
    const [start, end] = [Date.parse(String(startsAt)), Date.parse(String(endsAt))];
    if (end <= start) return refuse(400, 'schedule.invalid', 'The end time has to be after the start time.');
    if (end <= NOW) return refuse(400, 'schedule.in-past', 'That event would already be over.');
    if (Date.parse(String(registrationDeadline)) > end) {
      return refuse(400, 'schedule.deadline-invalid', 'The registration deadline has to fall before the event ends.');
    }
    const schedule = {
      startsAt: told(startsAt),
      endsAt: told(endsAt),
      timeZoneId: timeZoneId ?? event.schedule.timeZoneId,
      registrationDeadline: told(registrationDeadline),
      checkInOpensAt: told(checkInOpensAt),
    };
    return change({ schedule }, baseRevision);
  };

  const relocate = ({ countryCode, regionName, cityName, neighborhoodAreaId, venue, baseRevision }: Fields) => {
    const at = { ...LUNCH.venue, addressLine1: null, landmark: null, latitude: null, longitude: null, ...(venue as Fields) };
    const isSomewhere = Boolean(at.name || at.addressLine1 || at.landmark);
    if (event.attendanceMode === 'Online') {
      if (isSomewhere) return refuse(400, 'venue.not-permitted', 'An online-only event has no venue.');
    } else if (!isSomewhere) {
      return NOWHERE;
    }
    const location = {
      countryCode,
      regionName: regionName ?? null,
      cityName: cityName ?? null,
      neighborhoodName: neighborhoodAreaId ? event.location.neighborhoodName : null,
      neighborhoodAreaId: neighborhoodAreaId ?? null,
    };
    return change({ location, venue: at }, baseRevision);
  };

  const answer = (method: string, path: string, body: Fields): Answer => {
    const [, , part, mediaId] = path.split('/');
    const { baseRevision, capacity, categoryKey, title, summary, description, isFree, contact } = body;
    const before = event;

    const changes: Record<string, () => (Answer | null)[]> = {
      'POST schedule': () => [reschedule(body)],
      'POST location': () => [relocate(body)],
      'PUT capacity': () => [change({ capacity: { ...event.capacity, maximum: capacity } }, baseRevision)],
      'POST media': () => [
        change({ media: [...event.media, { mediaId: body.mediaId, role: body.role, order: event.media.length }] }, null),
      ],
      'DELETE media': () => [change({ media: event.media.filter((one) => one.mediaId !== mediaId) }, null)],
      PATCH: () => [
        change(given({ title, summary, description, isFree, contact }), baseRevision),
        capacity === undefined ? null : change({ capacity: { ...event.capacity, maximum: capacity } }, baseRevision),
        categoryKey === undefined ? null : change({ categoryKey }, baseRevision),
      ],
      GET: () => [],
    };

    const refused = changes[part ? `${method} ${part}` : method]().find((why) => why !== null);
    if (!refused) return [200, { data: event }];
    // Nothing of a request that is refused is kept.
    event = before;
    return refused;
  };

  return {
    /** What it says now. */
    held: () => event,
    /** Somebody else changes it. */
    change: (part: Partial<HeldEvent>) => void change(part, null),
    ...standIn(mock, new RegExp(`^/community-life/${EVENT}`), answer),
  };
}
