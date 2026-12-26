/**
 * What the form that edits one date of a repeating event asks and sends — 24 Dec 2026.
 *
 * `lib/api/event-date-edit.ts` says what the running server does with each of these.
 */
import type { SeriesWire } from '../api/community-programme-api';
import {
  dateEditLock,
  dateEditProblem,
  dateEditQuestion,
  toDateRequest,
  toOpenedDate,
  type OpenedDate,
} from '../api/event-date-edit';
import { seriesEditFormFrom, type SeriesEditForm } from '../api/event-series-edit';
import type { EventWire } from '../api/event-wire';

const DATE_ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e';

const both = {
  title: 'Tuesday drop-in',
  slug: 'tuesday-drop-in',
  summary: 'Tea, and help with forms.',
  description: 'Tea, and help with forms. Everybody is welcome.',
  categoryKey: 'community-meeting',
  organizerUserId: '615f0ef5-b9f3-4386-9752-4732894183e7',
  isOrganizerVerified: false,
  attendanceMode: 'InPerson',
  location: { countryCode: 'GB', regionName: 'Holbeck', cityName: 'Leeds', displayName: 'Leeds' },
  venue: { addressLine1: '1 High Street', landmark: 'By the bridge', latitude: 53.8, longitude: -1.55 },
  contact: { phone: '+447700900123', whatsApp: null, email: 'host@example.org', website: null, contactName: 'Ada' },
  status: 'Published',
  visibility: 'Public',
  createdAt: '2026-10-20T09:00:00+00:00',
};

const aSeries: SeriesWire = {
  ...both,
  seriesId: '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d01',
  recurrence: {
    frequency: 'Weekly',
    interval: 1,
    byWeekday: [2],
    byMonthDay: [],
    endKind: 'Never',
    exceptions: [],
    description: 'Every week on Tuesday',
  },
  startDate: '2026-05-05',
  startTime: '19:00:00',
  durationMinutes: 120,
  timeZoneId: 'Europe/London',
  capacity: 40,
  nextOccurrence: null,
  occurrenceCount: 34,
  completedCount: 9,
  cancelledOccurrenceCount: 0,
  revision: 7,
};

/** In summer, so an hour is lost by whoever reads the instant as a clock time. */
const aDate: EventWire = {
  ...both,
  eventId: DATE_ID,
  seriesId: aSeries.seriesId,
  schedule: {
    startsAt: '2026-06-30T18:00:00+00:00',
    endsAt: '2026-06-30T20:00:00+00:00',
    timeZoneId: 'Europe/London',
  },
  originalStartsAt: null,
  capacity: { maximum: 40, goingCount: 12 },
  occurrenceStatus: 'Scheduled',
  revision: 3,
};

const open = (date: Partial<EventWire> = {}, series: Partial<SeriesWire> = {}) =>
  toOpenedDate({ ...aDate, ...date }, { ...aSeries, ...series });

const BEFORE = new Date('2026-06-29T09:00:00Z');

const problem = (change: Partial<SeriesEditForm>, opened = open(), now = BEFORE) =>
  dateEditProblem(opened, { ...seriesEditFormFrom(opened.source), ...change }, now);

const question = (opened: OpenedDate, changes = {}) => dateEditQuestion(opened, changes);

describe('a date in the shape of its series', () => {
  it('says what the series says, on a date nobody has changed', () => {
    const { source, day } = open();

    expect(seriesEditFormFrom(source)).toEqual(seriesEditFormFrom(aSeries));
    expect(day).toBe('2026-06-30');
  });

  it('has its own time and length, by the clock where it is', () => {
    const { source } = open({
      schedule: {
        startsAt: '2026-06-30T19:30:00+00:00',
        endsAt: '2026-07-01T00:30:00+00:00',
        timeZoneId: 'Europe/London',
      },
    });

    expect(source).toMatchObject({ startTime: '20:30', durationMinutes: 300 });
    expect(seriesEditFormFrom(source)).toMatchObject({ starts: '20:30', ends: '01:30' });
  });
});

describe('which dates a change can be for', () => {
  it('can be for the later ones while the date says what the series says', () => {
    expect(question(open())).toMatchObject({ canChangeLater: true, title: 'Which dates is this for?' });
  });

  it.each([
    ['another title', { title: 'Drop-in with a solicitor' }],
    ['another place', { venue: { ...both.venue, landmark: 'Opposite the market' } }],
    ['another limit', { capacity: { maximum: 25, goingCount: 12 } }],
    ['no limit', { capacity: { maximum: null, goingCount: 12 } }],
    ['another way to attend', { attendanceMode: 'Hybrid' }],
    // Moved and moved back. The server still counts it as one changed on its own.
    ['a start it was moved from', { originalStartsAt: '2026-06-30T18:00:00+00:00' }],
  ])('is for this one alone when it has %s', (_what, date) => {
    const { canChangeLater, title, message } = question(open(date));

    expect({ canChangeLater, title }).toEqual({ canChangeLater: false, title: 'Change just this date?' });
    expect(message).toContain('already differs from the rest of the series');
  });

  it.each(['Completed', 'Cancelled'])('is for this one alone when its series is %s', (status) => {
    const { canChangeLater, message } = question(open({}, { status }));

    expect(canChangeLater).toBe(false);
    expect(message).toContain('only this date can be changed');
  });

  it('mentions earlier dates, unless this is the next one', () => {
    const next = { occurrenceId: DATE_ID } as SeriesWire['nextOccurrence'];

    expect(question(open()).message).toContain('Earlier dates stay as they are until the series is next edited.');
    expect(question(open({}, { nextOccurrence: next })).message).not.toContain('Earlier dates');
  });

  it('says which dates a new limit leaves alone, when there is one', () => {
    const LEFT_ALONE = 'A date with more people going than the new limit keeps its old one.';

    expect(question(open(), { capacity: 10 }).message).toContain(LEFT_ALONE);
    expect(question(open(), { title: 'Another' }).message).not.toContain(LEFT_ALONE);
  });
});

describe('who is told', () => {
  const TOLD = 'Everybody going is told that it has changed.';

  it.each([
    ['time', { startTime: '20:00' }],
    ['length', { durationMinutes: 90 }],
    ['address', { venue: {} }],
    ['area', { countryCode: 'GB', cityName: 'Leeds', regionName: 'Beeston' }],
  ])('says that people are told about a new %s', (_what, changes) => {
    expect(question(open(), changes).message).toContain(TOLD);
    expect(question(open({ title: 'Another' }), changes).message).toContain(TOLD);
    // Nobody can be going to one that was never announced.
    expect(question(open({ status: 'Draft' }), changes).message).toContain('Nobody is told');
  });

  it('says that nobody is told about new words, a new limit or a new phone', () => {
    const { message } = question(open(), { title: 'Another', capacity: 50, contact: both.contact });
    expect(message).toContain('Nobody is told, because the time and the place stay the same.');
  });
});

describe('what is sent', () => {
  const THIS = { scope: 'ThisOccurrence', occurrenceId: DATE_ID };

  it.each([
    ['words', { title: 'Another' }, { baseRevision: 3 }],
    ['a time alone', { startTime: '20:00', durationMinutes: 90 }, { baseRevision: 3 }],
    // Counted from the start the series has, if it went alone.
    ['a length alone', { durationMinutes: 90 }, { baseRevision: 3, startTime: '19:00' }],
    // The server would check the version twice, and refuse the second time.
    ['a time beside words', { startTime: '20:00', title: 'Another' }, {}],
    ['a length beside a limit', { durationMinutes: 90, capacity: 50 }, { startTime: '19:00' }],
  ])('for this date: %s', (_what, changes, beside) => {
    expect(toDateRequest(open(), changes, 'ThisOccurrence')).toEqual({ ...THIS, ...changes, ...beside });
  });

  it('for the later ones too: what changed, against the version of the series', () => {
    const changes = { title: 'Another', durationMinutes: 90 };

    expect(toDateRequest(open(), changes, 'ThisAndFuture')).toEqual({
      scope: 'ThisAndFuture',
      occurrenceId: DATE_ID,
      baseRevision: 7,
      ...changes,
    });
  });
});

describe('what the form asks for before it saves', () => {
  it('has nothing to say about a date as it is', () => {
    expect(problem({})).toBeNull();
  });

  it('asks for what a series is asked for', () => {
    expect(problem({ title: 'Ab' })).toBe('The title needs at least 3 characters.');
  });

  it('needs a place for everybody already going', () => {
    expect(problem({ capacity: '11' })).toBe('12 people are already going, so it needs at least 12 places.');
    expect(problem({ capacity: '12' })).toBeNull();
  });

  it('does not take a time that has passed today, where the event is', () => {
    // 15:20 in London, and 14:20 by the clock the instants are kept in.
    const now = new Date('2026-06-30T14:20:00Z');

    expect(problem({ starts: '15:00' }, open(), now)).toBe('This date is today, and 15:00 has already passed.');
    expect(problem({ starts: '15:30' }, open(), now)).toBeNull();
    // Left as it was, on a form still open when the date began.
    expect(problem({}, open(), new Date('2026-06-30T18:05:00Z'))).toBe(
      'This date is today, and 19:00 has already passed.'
    );
  });
});

describe('a date that cannot be changed', () => {
  it('is one that was called off, or has begun', () => {
    expect(dateEditLock(open(), BEFORE)).toBeNull();
    expect(dateEditLock(open({ occurrenceStatus: 'Cancelled' }), BEFORE)).toContain('was called off');
    expect(dateEditLock(open(), new Date('2026-06-30T18:00:00Z'))).toContain('already begun');
  });

  it('is one whose start cannot be read', () => {
    expect(dateEditLock(open({ schedule: {} }), BEFORE)).toContain('already begun');
  });
});
