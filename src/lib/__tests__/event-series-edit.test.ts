/**
 * What the form that edits a repeating event sends — 22 Dec 2026.
 *
 * Every group below is one the running server was seen to need: `lib/api/event-series-edit.ts` says
 * what it does with less.
 */
import type { SeriesWire } from '../api/community-programme-api';
import {
  seriesEditFormFrom,
  seriesEditMissing,
  seriesEditProblem,
  seriesEditQuestion,
  seriesEndNote,
  toSeriesChanges,
  type SeriesEditForm,
} from '../api/event-series-edit';

/** As the server sent it, with a value in everything a form could lose. */
const seriesWire = (over: Partial<SeriesWire> = {}): SeriesWire => ({
  seriesId: '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d01',
  title: 'Tuesday drop-in',
  slug: 'tuesday-drop-in',
  summary: 'Tea, and help with forms.',
  description: 'Tea, and help with forms. Everybody is welcome.',
  categoryKey: 'community-meeting',
  organizerUserId: '615f0ef5-b9f3-4386-9752-4732894183e7',
  isOrganizerVerified: false,
  recurrence: {
    frequency: 'Weekly',
    interval: 1,
    byWeekday: [2],
    byMonthDay: [],
    endKind: 'Never',
    exceptions: [],
    description: 'Every week on Tuesday',
  },
  startDate: '2026-10-27',
  startTime: '19:00:00',
  durationMinutes: 120,
  timeZoneId: 'Europe/London',
  attendanceMode: 'InPerson',
  location: { countryCode: 'GB', regionName: 'Holbeck', cityName: 'Leeds', displayName: 'Leeds' },
  venue: {
    name: 'Civic Hall',
    addressLine1: '1 High Street',
    addressLine2: 'First floor',
    landmark: 'By the bridge',
    postalCode: 'LS1 1AA',
    latitude: 53.8,
    longitude: -1.55,
    onlineUrl: 'https://meet.example.org/drop-in',
  },
  contact: {
    phone: '+447700900123',
    whatsApp: null,
    email: 'host@example.org',
    website: 'https://example.org',
    contactName: 'Ada',
  },
  capacity: 40,
  isFree: true,
  status: 'Published',
  visibility: 'Public',
  nextOccurrence: null,
  occurrenceCount: 34,
  completedCount: 9,
  cancelledOccurrenceCount: 0,
  revision: 7,
  createdAt: '2026-10-20T09:00:00+00:00',
  ...over,
});

/** What is sent after somebody changes this on the form. */
function sent(change: (form: SeriesEditForm) => Partial<SeriesEditForm>, wire = seriesWire()) {
  const form = seriesEditFormFrom(wire);
  return toSeriesChanges(wire, { ...form, ...change(form) });
}

const problem = (change: Partial<SeriesEditForm>, wire = seriesWire(), now?: Date) =>
  seriesEditProblem(wire, { ...seriesEditFormFrom(wire), ...change }, now);

describe('what an edited series sends', () => {
  it('sends nothing when nothing was changed', () => {
    expect(sent(() => ({}))).toEqual({});
    expect(sent((form) => ({ title: ` ${form.title} ` }))).toEqual({});
  });

  it('sends a new title alone', () => {
    expect(sent(() => ({ title: 'Wednesday drop-in ' }))).toEqual({ title: 'Wednesday drop-in' });
  });

  it('sends the summary and the description together, whichever was changed', () => {
    expect(sent(() => ({ summary: 'Tea and forms.' }))).toEqual({
      summary: 'Tea and forms.',
      description: 'Tea, and help with forms. Everybody is welcome.',
    });
    expect(sent(() => ({ description: '' }))).toEqual({
      summary: 'Tea, and help with forms.',
      description: '',
    });
  });

  describe('the time', () => {
    it('sends the start alone when each date lasts as long as before', () => {
      expect(sent(() => ({ starts: '9:30', ends: '11:30' }))).toEqual({ startTime: '09:30' });
    });

    it('sends how long each date lasts when only the end moved', () => {
      expect(sent(() => ({ ends: '20:30' }))).toEqual({ durationMinutes: 90 });
    });

    it('takes an end earlier in the day for the next morning', () => {
      expect(sent(() => ({ ends: '01:00' }))).toEqual({ durationMinutes: 360 });
    });

    it('keeps the days of one that lasts for several', () => {
      // From 19:00 until 12:00 two days later.
      const retreat = seriesWire({ durationMinutes: 41 * 60 });

      expect(seriesEditFormFrom(retreat)).toMatchObject({ starts: '19:00', ends: '12:00' });
      expect(sent(() => ({}), retreat)).toEqual({});
      expect(sent(() => ({ ends: '14:00' }), retreat)).toEqual({ durationMinutes: 43 * 60 });
      expect(sent(() => ({ starts: '18:00' }), retreat)).toEqual({
        startTime: '18:00',
        durationMinutes: 42 * 60,
      });
    });

    it.each([
      ['on the same day', {}, null],
      ['the next morning', { ends: '01:00' }, 'It ends the next day.'],
      ['at a time that is not one', { ends: 'late' }, null],
    ])('says when it ends: %s', (_when, change, note) => {
      const wire = seriesWire();
      expect(seriesEndNote(wire, { ...seriesEditFormFrom(wire), ...change })).toBe(note);
    });

    it('says when it ends: days later', () => {
      const retreat = seriesWire({ durationMinutes: 41 * 60 });
      expect(seriesEndNote(retreat, seriesEditFormFrom(retreat))).toBe('It ends 2 days later.');
    });
  });

  describe('the place', () => {
    it('sends the whole venue when one line of it changed, with what the form does not show', () => {
      expect(sent((form) => ({ venue: { ...form.venue, landmark: 'Opposite the market' } }))).toEqual({
        venue: { ...seriesWire().venue, landmark: 'Opposite the market' },
      });
    });

    it('sends a new town with its country and its own place on the map, and leaves the old area behind', () => {
      const bradford = { cityName: 'Bradford', latitude: 53.79, longitude: -1.75 };

      expect(sent(() => ({ town: bradford, area: '' }))).toEqual({
        countryCode: 'GB',
        cityName: 'Bradford',
        regionName: '',
        venue: { ...seriesWire().venue, latitude: 53.79, longitude: -1.75 },
      });
    });

    it('does not leave a town that was typed in at the last one’s place on the map', () => {
      expect(sent(() => ({ town: { cityName: 'Otley' } })).venue).toMatchObject({
        latitude: null,
        longitude: null,
      });
    });

    it('sends a new area with the town and the country it is in', () => {
      expect(sent(() => ({ area: 'Beeston' }))).toEqual({
        countryCode: 'GB',
        cityName: 'Leeds',
        regionName: 'Beeston',
      });
    });

    it('fills in the area the series page shows, which is the neighbourhood where there is one', () => {
      const filed = seriesWire({ location: { ...seriesWire().location, neighborhoodName: 'Hyde Park' } });
      expect(seriesEditFormFrom(filed).area).toBe('Hyde Park');
      expect(sent(() => ({}), filed)).toEqual({});
    });
  });

  it('sends a new number of places, and nothing for one that is not a number', () => {
    expect(sent(() => ({ capacity: '25' }))).toEqual({ capacity: 25 });
    expect(sent(() => ({ capacity: '' }))).toEqual({});
    expect(sent(() => ({ capacity: '0' }))).toEqual({});
    expect(sent(() => ({ capacity: '12' }), seriesWire({ capacity: null }))).toEqual({ capacity: 12 });
  });

  it('sends every way to reach the organiser when one changed, and the name the form does not show', () => {
    expect(sent((form) => ({ contact: { ...form.contact, website: '' } }))).toEqual({
      contact: {
        phone: '+447700900123',
        whatsApp: null,
        email: 'host@example.org',
        website: null,
        contactName: 'Ada',
      },
    });
  });
});

describe('what the form asks for before it saves', () => {
  it('names what is still needed', () => {
    const wire = seriesWire();
    const form = seriesEditFormFrom(wire);

    expect(seriesEditMissing(wire, form)).toEqual([]);
    expect(seriesEditMissing(wire, { ...form, title: ' ', summary: '', starts: '', ends: '' })).toEqual([
      'Title',
      'Summary',
      'Starts',
      'Ends',
    ]);
  });

  it('needs somewhere to be, unless it is online', () => {
    const nowhere = { name: '', addressLine1: '', addressLine2: '', landmark: '', postalCode: '' };
    const missing = (attendanceMode: string, venue: typeof nowhere) => {
      const wire = seriesWire({ attendanceMode });
      return seriesEditMissing(wire, { ...seriesEditFormFrom(wire), venue });
    };

    expect(missing('InPerson', nowhere)).toEqual(['Address']);
    expect(missing('Hybrid', nowhere)).toEqual(['Address']);
    expect(missing('Online', nowhere)).toEqual([]);
    // Any one of them is enough for the server.
    expect(missing('InPerson', { ...nowhere, landmark: 'By the bridge' })).toEqual([]);
  });

  it('has nothing to say about a series as it is', () => {
    expect(problem({})).toBeNull();
  });

  it.each([
    ['a title of two letters', { title: 'Ab' }, 'The title needs at least 3 characters.'],
    ['a time in words', { starts: 'half nine' }, 'Write the times in hours and minutes, like 18:30.'],
    ['an hour that is not one', { ends: '25:00' }, 'Write the times in hours and minutes, like 18:30.'],
    ['no places', { capacity: '0' }, 'Places must be a whole number above zero.'],
    ['a limit taken away', { capacity: '' }, 'A limit on places can be changed here, but not removed.'],
    [
      'a website with no https',
      { contact: { phone: '', whatsApp: '', email: '', website: 'example.org' } },
      'The website must start with https://',
    ],
    [
      'an email with no @',
      { contact: { phone: '', whatsApp: '', email: 'host', website: '' } },
      'The email address does not look right.',
    ],
  ])('says what is wrong with %s', (_what, change, sentence) => {
    expect(problem(change)).toBe(sentence);
  });

  it('takes a series with no limit on places as one with nothing to remove', () => {
    expect(problem({ capacity: '' }, seriesWire({ capacity: null }))).toBeNull();
  });

  describe('when the next date is today', () => {
    const today = seriesWire({
      nextOccurrence: {
        occurrenceId: '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e',
        startsAt: '2026-06-30T18:00:00+00:00',
        localDate: '2026-06-30',
      } as SeriesWire['nextOccurrence'],
    });
    // 15:20 in London, and 14:20 by the clock the instants are kept in.
    const now = new Date('2026-06-30T14:20:00Z');

    it('does not move it to a time that has passed, where the event is', () => {
      expect(problem({ starts: '15:00', ends: '17:00' }, today, now)).toBe(
        'The next date is today, and 15:00 has already passed. Change the time once it is over.'
      );
    });

    it('moves it to a time still to come', () => {
      expect(problem({ starts: '15:30', ends: '17:00' }, today, now)).toBeNull();
    });

    it('says nothing about a time nobody changed, or about another day', () => {
      expect(problem({ title: 'Renamed' }, today, new Date('2026-06-30T19:20:00Z'))).toBeNull();
      expect(problem({ starts: '08:00', ends: '10:00' }, today, new Date('2026-06-29T14:20:00Z'))).toBeNull();
    });
  });
});

describe('the question asked before a series is saved', () => {
  const HELD = 'Dates already held or called off stay as they are, and so does one you changed with “Just this date”.';
  const PUT_BACK = 'All the rest will match the series.';
  const TOLD = 'Everybody going is told that it has changed.';

  it('says what happens to the dates, and that nobody is told about new words', () => {
    expect(seriesEditQuestion(seriesWire(), { title: 'Renamed', capacity: 12 })).toBe(`${HELD} ${PUT_BACK}`);
  });

  it.each([
    ['time', { startTime: '20:00' }],
    ['length', { durationMinutes: 90 }],
    ['address', { venue: {} }],
    ['area', { countryCode: 'GB', cityName: 'Leeds', regionName: 'Beeston' }],
  ])('says that people are told about a new %s', (_what, changes) => {
    expect(seriesEditQuestion(seriesWire(), changes)).toBe(`${HELD} ${PUT_BACK} ${TOLD}`);
    // Nobody can be going to one that was never announced.
    expect(seriesEditQuestion(seriesWire({ status: 'Draft' }), changes)).not.toContain(TOLD);
  });
});
