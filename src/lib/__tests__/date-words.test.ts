// ─────────────────────────────────────────────────────────────────────────────
// Dates in words: the house style (owner, 18 Dec 2026)
//
// Until then a date was drawn six ways. The same day was "12/23/2026" on an
// American phone and "23/12/2026" on a British one, "23 déc. 2026" inside an
// English screen on a French one, "2026-12-23" on an event and "29d ago" in a
// feed. These tests pin the one way it is drawn now.
//
// The zones are real ones either side of UTC. A test suite that only ever runs
// in UTC cannot see a date move by a day (see the events series of 10 Sep 2026).
// ─────────────────────────────────────────────────────────────────────────────

import {
  MONTH_NAMES,
  dateRangeWords,
  dateTimeWords,
  dateWords,
  monthWords,
  monthYearWords,
  relativeWords,
  spokenDate,
  timeWords,
  weekdayWords,
} from '../domain/date-words';

/** Noon on 18 Dec 2026 on this machine's clock, whatever zone it is in. */
const NOW = new Date(2026, 11, 18, 12, 0);

const ZONES = ['Pacific/Kiritimati', 'Indian/Mauritius', 'Africa/Lagos', 'Europe/London', 'America/New_York', 'Pacific/Pago_Pago'];

describe('a date in words', () => {
  it('is day first, a short month, and the year only when it is not this one', () => {
    expect(dateWords('2026-12-16', { now: NOW })).toBe('16 Dec');
    expect(dateWords('2025-12-16', { now: NOW })).toBe('16 Dec 2025');
    expect(dateWords('2027-01-05', { now: NOW })).toBe('5 Jan 2027');
  });

  it('spells every month in three letters, September included', () => {
    // 'en-GB' says "Sept" on newer locale data and "Sep" on older Android: the phone decided.
    const firsts = MONTH_NAMES.map((_, month) => dateWords(`2026-${String(month + 1).padStart(2, '0')}-01`, { now: NOW }));
    expect(firsts).toEqual(['1 Jan', '1 Feb', '1 Mar', '1 Apr', '1 May', '1 Jun', '1 Jul', '1 Aug', '1 Sep', '1 Oct', '1 Nov', '1 Dec']);
  });

  it('adds the weekday for something a member plans around', () => {
    expect(dateWords('2026-12-23', { weekday: true, now: NOW })).toBe('Wed 23 Dec');
    expect(dateWords('2027-01-04', { weekday: true, now: NOW })).toBe('Mon 4 Jan 2027');
  });

  it.each(ZONES)('never moves a calendar date, read in %s', (timeZone) => {
    expect(dateWords('2026-12-23', { timeZone, now: NOW })).toBe('23 Dec');
    expect(spokenDate('2026-12-23', { timeZone })).toBe('23 December 2026');
  });

  it('reads an instant on the phone’s clock', () => {
    expect(dateWords(new Date(2026, 11, 23, 23, 30), { now: NOW })).toBe('23 Dec');
    expect(dateWords(new Date(2026, 11, 23, 0, 10).toISOString(), { now: NOW })).toBe('23 Dec');
    expect(dateWords(new Date(2026, 11, 23).getTime(), { now: NOW })).toBe('23 Dec');
  });

  it('reads an instant in a named zone when one is given', () => {
    // 23:30 UTC on 23 Dec is already the 24th in Lagos and Port Louis, and still the 23rd in New York.
    const instant = '2026-12-23T23:30:00Z';
    expect(dateWords(instant, { timeZone: 'UTC', now: NOW })).toBe('23 Dec');
    expect(dateWords(instant, { timeZone: 'Africa/Lagos', now: NOW })).toBe('24 Dec');
    expect(dateWords(instant, { timeZone: 'Indian/Mauritius', now: NOW })).toBe('24 Dec');
    expect(dateWords(instant, { timeZone: 'America/New_York', now: NOW })).toBe('23 Dec');
    expect(dateWords(instant, { timeZone: 'Pacific/Kiritimati', weekday: true, now: NOW })).toBe('Thu 24 Dec');
  });

  it('reads a day sent as midnight UTC as that day, given UTC', () => {
    expect(dateWords('2026-12-23T00:00:00Z', { timeZone: 'UTC', now: NOW })).toBe('23 Dec');
  });

  it('falls back to the phone’s clock for a zone the phone does not know', () => {
    expect(dateWords(new Date(2026, 11, 23, 12), { timeZone: 'Mars/Olympus_Mons', now: NOW })).toBe('23 Dec');
  });

  it('answers empty for nothing and for what is not a date', () => {
    for (const value of [null, undefined, '', '   ', 'soon', '2026-02-31', Number.NaN, new Date('x')]) {
      expect(dateWords(value)).toBe('');
      expect(spokenDate(value)).toBe('');
      expect(dateTimeWords(value)).toBe('');
    }
  });

  it('takes today from Date.now, so a test that fixes the clock fixes the year rule', () => {
    jest.spyOn(Date, 'now').mockReturnValue(new Date(2027, 0, 2, 9).getTime());
    try {
      expect(dateWords('2026-12-16')).toBe('16 Dec 2026');
      expect(dateWords('2027-01-02')).toBe('2 Jan');
    } finally {
      jest.restoreAllMocks();
    }
  });
});

describe('a time', () => {
  it('is the 24-hour clock where the phone’s setting cannot be read, as under Jest', () => {
    expect(timeWords('18:00')).toBe('18:00');
    expect(timeWords('9:05')).toBe('09:05');
    expect(timeWords('18:00:00')).toBe('18:00');
    expect(timeWords(new Date(2026, 11, 23, 18, 0))).toBe('18:00');
    expect(timeWords('2026-12-23T18:00:00Z', { timeZone: 'UTC' })).toBe('18:00');
    expect(timeWords('2026-12-23T18:00:00Z', { timeZone: 'Africa/Lagos' })).toBe('19:00');
    expect(timeWords('2026-12-23T18:00:00Z', { timeZone: 'Indian/Mauritius' })).toBe('22:00');
  });

  it('follows a phone set to the 12-hour clock', () => {
    jest.isolateModules(() => {
      jest.doMock('expo-localization', () => ({ getCalendars: () => [{ uses24hourClock: false }] }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const words = require('../domain/date-words') as typeof import('../domain/date-words');
      expect(words.timeWords('18:00')).toBe('6:00 pm');
      expect(words.timeWords('00:15')).toBe('12:15 am');
      expect(words.timeWords('12:00')).toBe('12:00 pm');
      expect(words.timeWords('09:05')).toBe('9:05 am');
      expect(words.dateTimeWords(new Date(2026, 11, 23, 18, 0), { weekday: true, now: NOW })).toBe('Wed 23 Dec · 6:00 pm');
    });
  });

  it('follows a phone set to the 24-hour clock', () => {
    jest.isolateModules(() => {
      jest.doMock('expo-localization', () => ({ getCalendars: () => [{ uses24hourClock: true }] }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const words = require('../domain/date-words') as typeof import('../domain/date-words');
      expect(words.timeWords('06:00')).toBe('06:00');
    });
  });

  it('has no time for a calendar date, for nothing, or for a time that is not one', () => {
    expect(timeWords('2026-12-23')).toBe('');
    expect(timeWords(null)).toBe('');
    expect(timeWords('25:00')).toBe('');
    expect(timeWords('18:60')).toBe('');
  });
});

describe('a date with its time', () => {
  it('joins them with a middle dot', () => {
    expect(dateTimeWords(new Date(2026, 11, 16, 18, 0), { now: NOW })).toBe('16 Dec · 18:00');
    expect(dateTimeWords(new Date(2026, 11, 23, 9, 5), { weekday: true, now: NOW })).toBe('Wed 23 Dec · 09:05');
    expect(dateTimeWords('2026-12-23T18:00:00Z', { timeZone: 'Indian/Mauritius', now: NOW })).toBe('23 Dec · 22:00');
  });

  it('is the date alone for a calendar date', () => {
    expect(dateTimeWords('2026-12-23', { now: NOW })).toBe('23 Dec');
  });
});

describe('a range', () => {
  it('names the month once when both ends share it', () => {
    expect(dateRangeWords('2026-12-23', '2026-12-25', { now: NOW })).toBe('23–25 Dec');
    expect(dateRangeWords('2027-12-23', '2027-12-25', { now: NOW })).toBe('23–25 Dec 2027');
  });

  it('names both months, and the year once, across a month', () => {
    expect(dateRangeWords('2026-11-30', '2026-12-02', { now: NOW })).toBe('30 Nov – 2 Dec');
    expect(dateRangeWords('2025-11-30', '2025-12-02', { now: NOW })).toBe('30 Nov – 2 Dec 2025');
  });

  it('names both years across a year', () => {
    expect(dateRangeWords('2026-12-30', '2027-01-02', { now: NOW })).toBe('30 Dec 2026 – 2 Jan 2027');
  });

  it('is one day for a range within a day, and the end it has for a range missing one', () => {
    expect(dateRangeWords(new Date(2026, 11, 23, 9), new Date(2026, 11, 23, 17), { now: NOW })).toBe('23 Dec');
    expect(dateRangeWords('2026-12-23', null, { now: NOW })).toBe('23 Dec');
    expect(dateRangeWords('2026-12-23', '2026-12-23', { weekday: true, now: NOW })).toBe('Wed 23 Dec');
    expect(dateRangeWords('2026-12-23', '', { weekday: true, now: NOW })).toBe('Wed 23 Dec');
    expect(dateRangeWords('2026-12-23', '2026-12-25', { weekday: true, now: NOW })).toBe('23–25 Dec');
    expect(dateRangeWords(undefined, '2026-12-25', { now: NOW })).toBe('25 Dec');
    expect(dateRangeWords(null, null)).toBe('');
  });
});

describe('the parts on their own', () => {
  it('names a weekday, a month, and a month with its year', () => {
    expect(weekdayWords('2026-12-23')).toBe('Wed');
    expect(weekdayWords('2026-12-23', { long: true })).toBe('Wednesday');
    expect(monthWords('2026-09-01')).toBe('Sep');
    expect(monthWords('2026-09-01', { long: true })).toBe('September');
    expect(monthYearWords('2026-12-01')).toBe('Dec 2026');
    expect(monthYearWords('2026-12-01', { long: true })).toBe('December 2026');
  });
});

describe('what a screen reader says', () => {
  it('is in full, with the year always', () => {
    expect(spokenDate('2026-12-23')).toBe('23 December 2026');
    expect(spokenDate('2026-12-23', { weekday: true })).toBe('Wednesday 23 December 2026');
  });
});

describe('how long ago, or how long until', () => {
  const at = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);

  it('counts back in minutes, hours and calendar days, then gives the date', () => {
    expect(relativeWords(new Date(NOW.getTime() - 20_000), { now: NOW })).toBe('Just now');
    expect(relativeWords(new Date(NOW.getTime() - 120_000), { now: NOW })).toBe('2 mins ago');
    expect(relativeWords(at(-1), { now: NOW })).toBe('1 hour ago');
    expect(relativeWords(at(-3), { now: NOW })).toBe('3 hours ago');
    expect(relativeWords(at(-25), { now: NOW })).toBe('Yesterday');
    expect(relativeWords(at(-3 * 24), { now: NOW })).toBe('3 days ago');
    expect(relativeWords(at(-30 * 24), { now: NOW })).toBe('18 Nov');
    expect(relativeWords(new Date(2025, 11, 16, 12), { now: NOW })).toBe('16 Dec 2025');
  });

  it('says Yesterday for the day before today, not for any time 24 to 48 hours ago', () => {
    // Noon on the 18th, less 47 hours, is 13:00 on the 16th: two days ago, not yesterday.
    expect(relativeWords(at(-47), { now: NOW })).toBe('2 days ago');
  });

  it('reads the future as a wait, in the caller’s sentence', () => {
    expect(relativeWords(new Date(NOW.getTime() + 20_000), { now: NOW })).toBe('in a moment');
    expect(relativeWords(at(2), { now: NOW })).toBe('in 2 hours');
    expect(relativeWords(at(25), { now: NOW })).toBe('tomorrow');
    expect(relativeWords(at(3 * 24), { now: NOW })).toBe('in 3 days');
    expect(relativeWords(at(30 * 24), { now: NOW })).toBe('on 17 Jan 2027');
  });

  it('counts a calendar date in days, since it has no time', () => {
    expect(relativeWords('2026-12-18', { now: NOW })).toBe('Today');
    expect(relativeWords('2026-12-17', { now: NOW })).toBe('Yesterday');
    expect(relativeWords('2026-12-19', { now: NOW })).toBe('tomorrow');
    expect(relativeWords('2026-12-15', { now: NOW })).toBe('3 days ago');
    expect(relativeWords('2026-12-21', { now: NOW })).toBe('in 3 days');
    expect(relativeWords('2026-11-01', { now: NOW })).toBe('1 Nov');
    expect(relativeWords('2027-02-01', { now: NOW })).toBe('on 1 Feb 2027');
  });

  it('counts an instant in calendar days when asked, for freshness not known to the hour', () => {
    const days = { now: NOW, inDays: true };
    expect(relativeWords(new Date(2026, 11, 18, 11, 59), days)).toBe('Today');
    expect(relativeWords(new Date(2026, 11, 17, 23, 30), days)).toBe('Yesterday');
    expect(relativeWords(new Date(2026, 11, 17, 23, 30), { ...days, inSentence: true })).toBe('yesterday');
    expect(relativeWords(new Date(2026, 11, 15, 8, 0), days)).toBe('3 days ago');
    expect(relativeWords(new Date(2026, 11, 11, 8, 0), days)).toBe('11 Dec');
    expect(relativeWords(new Date(2026, 11, 19, 8, 0), days)).toBe('tomorrow');
    expect(relativeWords(new Date(NOW.getTime() - 20_000), days)).toBe('Today');
  });

  it('answers empty for nothing and for what is not a date', () => {
    expect(relativeWords(null)).toBe('');
    expect(relativeWords('10 mins ago')).toBe('');
  });
});
