/**
 * Putting a job on offer from its own page (24 Dec 2026).
 *
 * Only a draft could be published. A job past its closing date, one its employer had closed and one that was removed
 * stayed off the market, with everybody who had applied to it.
 */
import { ownerActionsFor } from '@/lib/api/job-detail-api';
import { jobOfferWords, jobOpening, ownJobLine } from '@/lib/domain/job-offer';
import type { JobResponse, JobStatus } from '@/types/jobs-hiring';

// Local time throughout: a simple job closes at midnight on the poster's own clock.
const NOW = new Date(2026, 11, 24, 10);
const at = (year: number, month: number, day: number, hour = 0) => new Date(year, month - 1, day, hour).toISOString();

describe('which jobs can be put on offer', () => {
  const canPublish = (
    status: JobStatus,
    closingAt: string | null = null,
    remainingVacancies = 1,
    more: Partial<JobResponse> = {}
  ) => ownerActionsFor({ status, canManage: true, closingAt, remainingVacancies, ...more }, NOW).canPublish;

  it('a draft, one that ran out or was closed, one that was removed and one that is shown but not open', () => {
    expect((['Draft', 'Expired', 'Archived', 'Published'] as const).map((status) => canPublish(status))).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it('one past its closing date that the server has not closed yet, and none that is still open', () => {
    for (const status of ['Open', 'ReceivingApplications', 'Interviewing', 'OfferMade'] as const) {
      expect(canPublish(status, at(2026, 12, 20))).toBe(true);
      expect(canPublish(status, at(2026, 12, 31))).toBe(false);
      expect(canPublish(status)).toBe(false);
    }
  });

  it('none that was filled or has no place left', () => {
    expect(canPublish('Filled')).toBe(false);
    for (const status of ['Expired', 'Archived', 'Open'] as const) {
      expect(canPublish(status, at(2026, 12, 20), 0)).toBe(false);
    }
    // Removing one does not undo that somebody was hired, whatever number of places it still names.
    expect(canPublish('Archived', null, 1, { filledAt: at(2026, 12, 3) })).toBe(false);
  });

  it('none that our team has hidden', () => {
    for (const status of ['Draft', 'Expired', 'Archived', 'Published', 'Open'] as const) {
      expect(canPublish(status, at(2026, 12, 20), 1, { isHeldByStaff: true })).toBe(false);
    }
  });
});

describe('until when it stays open', () => {
  const standard = (closingAt: string | null) => ({ postingMode: 'Standard' as const, closingAt });

  it('keeps a closing date that is still ahead, and drops one that has passed', () => {
    expect(jobOpening(standard(at(2027, 1, 15, 17)), null, NOW)).toEqual({
      needsDay: false,
      dates: {},
      until: 'until 15 Jan 2027',
    });
    expect(jobOpening(standard(at(2026, 12, 20, 17)), null, NOW).until).toBe('until you close it');
    expect(jobOpening(standard(null), null, NOW).until).toBe('until you close it');
  });

  const simple = (startsOn: string, lengthAmount = 1, lengthUnit: 'Days' | 'Hours' = 'Days') => ({
    postingMode: 'Simple' as const,
    startsOn,
    lengthAmount,
    lengthUnit,
    closingAt: null,
  });

  it('closes a simple job when its work is over, on this phone’s clock', () => {
    expect(jobOpening(simple('2026-12-30', 2), null, NOW)).toEqual({
      needsDay: false,
      dates: { closingAt: at(2027, 1, 1) },
      until: 'until 31 Dec',
    });
    // Work that is on today has not passed.
    expect(jobOpening(simple('2026-12-24', 3, 'Hours'), null, NOW)).toEqual({
      needsDay: false,
      dates: { closingAt: at(2026, 12, 25) },
      until: 'until 24 Dec',
    });
  });

  it('asks a simple job whose day has passed for another one, and moves its closing with it', () => {
    expect(jobOpening(simple('2026-12-23'), null, NOW)).toMatchObject({ needsDay: true, dates: {} });
    expect(jobOpening(simple('2026-12-23'), '2026-12-28', NOW)).toEqual({
      needsDay: true,
      dates: { startsOn: '2026-12-28', closingAt: at(2026, 12, 29) },
      until: 'until 28 Dec',
    });
  });
});

describe('what the button says', () => {
  const job = (overrides: Partial<JobResponse>) =>
    ({
      title: 'Kitchen porter',
      status: 'Expired',
      publishedAt: at(2026, 11, 1),
      postingMode: 'Standard',
      engagement: { viewCount: 0, applicationCount: 0, saveCount: 0 },
      ...overrides,
    }) as JobResponse;

  it('"Put back on offer" for one that has been, and that the applications are kept', () => {
    const words = jobOfferWords(job({ engagement: { viewCount: 0, applicationCount: 3, saveCount: 0 } }), 'until you close it');
    expect(words.label).toBe('Put back on offer');
    expect(words.message).toBe(
      'Everyone on Diaspora will be able to see "Kitchen porter" again and apply until you close it. The applications you have are kept.'
    );
    expect(words.done).toEqual({ title: 'Back on offer', message: '"Kitchen porter" is open again until you close it.' });
    // Nobody applied, so nothing is promised about it.
    expect(jobOfferWords(job({}), 'until 15 Jan 2027').message).not.toMatch(/kept/);
  });

  it('"Publish" for one that never was, also after it was removed', () => {
    expect(jobOfferWords(job({ status: 'Draft', publishedAt: null }), 'until you close it').label).toBe('Publish');
    expect(jobOfferWords(job({ status: 'Archived', publishedAt: null }), 'until you close it').label).toBe('Publish');
    expect(jobOfferWords(job({ status: 'Published' }), 'until you close it').label).toBe('Publish');
  });

  it('names what people do with a simple job', () => {
    expect(jobOfferWords(job({ postingMode: 'Simple', title: 'Two cleaners' }), 'until 28 Dec').message).toBe(
      'Everyone on Diaspora will be able to see "Two cleaners" again and say they are interested until 28 Dec.'
    );
  });
});

describe('a job in its employer’s own list', () => {
  const line = (status: JobStatus, closingAt: string | null = null, remainingVacancies = 1) =>
    ownJobLine({ status, closingAt, remainingVacancies }, NOW);

  it('says where it stands, with the day it closes or closed', () => {
    expect(line('Open', at(2027, 1, 15, 17))).toBe('Taking applications · Closes 15 Jan 2027');
    expect(line('ReceivingApplications')).toBe('Taking applications');
    expect(line('Expired', at(2026, 12, 3, 17))).toBe('Closed 3 Dec');
    expect(line('Open', at(2026, 12, 3, 17))).toBe('Closed 3 Dec');
    expect(line('Draft')).toBe('Draft');
    expect(line('Archived', at(2026, 12, 3, 17))).toBe('Removed');
    expect(line('Filled', at(2026, 12, 3, 17))).toBe('Position filled');
  });

  it('says that our team has hidden one, whatever has become of it', () => {
    for (const status of ['Draft', 'Open', 'Expired', 'Archived'] as const) {
      expect(ownJobLine({ status, closingAt: null, remainingVacancies: 1, isHeldByStaff: true }, NOW)).toBe('Hidden by Diaspora');
    }
  });

  it('says no day for one its employer closed before that day came', () => {
    expect(line('Expired', at(2027, 1, 15, 17))).toBe('Closed');
  });
});
