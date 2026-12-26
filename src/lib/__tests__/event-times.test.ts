/**
 * From what the clock says where an event is to the instants the server keeps, and back.
 *
 * Every zone here is another than the one the tests run in, and the nights in London are the ones
 * on which its clocks change: a day is 23 hours long on 28 March 2027, and 25 on 31 October.
 */
import {
  changeTimes,
  minutesLong,
  timesFrom,
  timesProblem,
  toInstants,
  type EventTimes,
} from '../community/event-times';

const LUNCH: EventTimes = {
  date: '2027-03-12',
  endDate: '',
  time: '12:00',
  endTime: '15:00',
  timezone: 'Indian/Mauritius',
};
const london = (over: Partial<EventTimes>): EventTimes => ({ ...LUNCH, timezone: 'Europe/London', ...over });

describe('to the instants', () => {
  it.each<[string, EventTimes, string, string]>([
    ['on the clock where it is', LUNCH, '2027-03-12T08:00:00.000Z', '2027-03-12T11:00:00.000Z'],
    ['with one digit for the hour', { ...LUNCH, time: '9:30' }, '2027-03-12T05:30:00.000Z', '2027-03-12T11:00:00.000Z'],
    [
      'into the night after',
      { ...LUNCH, time: '22:00', endTime: '01:00' },
      '2027-03-12T18:00:00.000Z',
      '2027-03-12T21:00:00.000Z',
    ],
    [
      'to the last day that was chosen',
      { ...LUNCH, endDate: '2027-03-14' },
      '2027-03-12T08:00:00.000Z',
      '2027-03-14T11:00:00.000Z',
    ],
    [
      'through the night the clocks go forward',
      london({ date: '2027-03-27', time: '22:00', endTime: '03:00' }),
      '2027-03-27T22:00:00.000Z',
      '2027-03-28T02:00:00.000Z',
    ],
    [
      'through the night they go back',
      london({ date: '2027-10-30', time: '22:00', endTime: '03:00' }),
      '2027-10-30T21:00:00.000Z',
      '2027-10-31T03:00:00.000Z',
    ],
  ])('goes %s', (_, when, startsAt, endsAt) => {
    expect(toInstants(when)).toEqual({ startsAt, endsAt });
  });

  it('keeps an end of it that says the same as before, on the hour that comes twice', () => {
    const kept = { startsAt: '2027-10-31T00:30:00+00:00', endsAt: '2027-10-31T05:00:00+00:00' };
    const when = london({ date: '2027-10-31', time: '01:30', endTime: '06:00' });

    expect(toInstants(when, kept)?.startsAt).toBe('2027-10-31T00:30:00.000Z');
    expect(toInstants({ ...when, time: '01:15' }, kept)?.startsAt).toBe('2027-10-31T01:15:00.000Z');
  });

  it.each(['25:00', '12:60', '16h', '9:5', ''])('has no instant for a time of "%s"', (time) => {
    expect(toInstants({ ...LUNCH, time })).toBeNull();
  });
});

it('counts the length by the clock, for a series whose first date is on such a night', () => {
  expect(minutesLong(london({ date: '2027-03-27', time: '22:00', endTime: '03:00' }))).toBe(300);
  expect(minutesLong({ ...LUNCH, endDate: '2027-03-14' })).toBe(2 * 24 * 60 + 180);
});

describe('from the instants', () => {
  const read = (startsAt: string, endsAt: string, timeZoneId: string) => timesFrom({ startsAt, endsAt, timeZoneId });

  it('says what the clock says where the event is', () => {
    expect(read('2027-03-12T08:00:00+00:00', '2027-03-12T11:00:00+00:00', 'Indian/Mauritius')).toEqual(LUNCH);
  });

  it.each([
    ['nothing of the last day of a night', '2027-03-12T18:00:00+00:00', '2027-03-12T21:00:00+00:00', ''],
    ['the last day of an event of two', '2027-03-12T08:00:00+00:00', '2027-03-13T11:00:00+00:00', '2027-03-13'],
    ['the last day of one of 24 hours and more', '2027-03-12T08:00:00+00:00', '2027-03-13T09:00:00+00:00', '2027-03-13'],
  ])('says %s', (_, startsAt, endsAt, endDate) => {
    expect(read(startsAt, endsAt, 'Indian/Mauritius')?.endDate).toBe(endDate);
  });

  it('says nothing in a timezone that this device does not know', () => {
    expect(read('2027-03-12T08:00:00+00:00', '2027-03-12T11:00:00+00:00', 'Mars/Olympus_Mons')).toBeNull();
    expect(timesFrom(null)).toBeNull();
  });
});

describe('what is wrong with the times', () => {
  it.each([
    [LUNCH, null],
    [{ ...LUNCH, time: '22:00', endTime: '01:00' }, null],
    [{ ...LUNCH, time: '16h' }, 'Write the times in hours and minutes, like 18:30.'],
    [{ ...LUNCH, endDate: '2027-03-11' }, 'The end has to be after the start.'],
    [{ ...LUNCH, endDate: '2027-03-12', endTime: '12:00' }, 'The end has to be after the start.'],
    [{ ...LUNCH, date: '' }, 'Choose a date.'],
  ])('is said of %j', (when, words) => {
    expect(timesProblem(when)).toBe(words);
  });
});

describe('another first day', () => {
  const FESTIVAL = { ...LUNCH, endDate: '2027-03-14' };

  it('takes the last one along, over the end of a month too', () => {
    expect(changeTimes(FESTIVAL, { date: '2027-03-30' }, FESTIVAL).endDate).toBe('2027-04-01');
  });

  it('leaves the last one alone once somebody has chosen it', () => {
    const longer = changeTimes(FESTIVAL, { endDate: '2027-03-16' }, FESTIVAL);
    expect(changeTimes(longer, { date: '2027-03-11' }, FESTIVAL).endDate).toBe('2027-03-16');
  });

  it('gives no last day to an event that had none', () => {
    expect(changeTimes(LUNCH, { date: '2027-03-19' }, LUNCH)).toEqual({ ...LUNCH, date: '2027-03-19' });
  });
});
