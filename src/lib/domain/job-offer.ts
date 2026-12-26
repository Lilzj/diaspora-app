/**
 * Putting a job on offer from its own page, and until when it stays open (24 Dec 2026).
 *
 * Only a draft could be published. One whose closing date had passed, one its employer had closed and one that was
 * removed stayed off the market, with everybody who had applied to it. Which jobs can come back is `ownerActionsFor`
 * in `job-detail-api.ts`; this is what the button asks, says and sends, and where a job stands in its employer's list.
 *
 * A closing date that has passed does not come along and one still ahead is kept. That is the server's rule
 * (`JobPosting.Publish`), read here so that the employer is told until when before they press.
 */
import { closingLabel, hasClosingDatePassed, jobStanding, lastOpenDay } from '@/lib/api/job-detail-api';
import type { JobOpeningDates } from '@/lib/api/job-postings-api';
import type { MoveWords } from '@/lib/domain/back-on-offer';
import { dateWords } from '@/lib/domain/date-words';
import { simpleJobClosingAt } from '@/lib/domain/simple-job-posting';
import type { JobCardResponse, JobResponse } from '@/types/jobs-hiring';

export interface JobOpening {
  /** The day of the work has passed, so the job needs another one first. */
  needsDay: boolean;
  /** What is sent. */
  dates: JobOpeningDates;
  /** "until 7 Nov", or "until you close it". */
  until: string;
}

function untilWords(closingAt: string | null | undefined, now: Date): string {
  const day = dateWords(lastOpenDay(closingAt), { now });
  return day ? `until ${day}` : 'until you close it';
}

/**
 * How long a job stays open when it is put on offer now.
 *
 * A simple job closes when its work is over, on the poster's own clock, so that time is sent whenever it opens. Once
 * the day has passed it needs `day`, the new one (YYYY-MM-DD) its employer picked.
 */
export function jobOpening(
  job: Pick<JobResponse, 'postingMode' | 'startsOn' | 'lengthAmount' | 'lengthUnit' | 'closingAt'>,
  day: string | null,
  now: Date = new Date()
): JobOpening {
  const { startsOn, lengthAmount, lengthUnit } = job;

  if (job.postingMode === 'Simple' && startsOn && lengthAmount && lengthUnit) {
    const length = { lengthAmount: String(lengthAmount), lengthUnit };
    const closingAt = simpleJobClosingAt({ ...length, startsOn });
    if (!hasClosingDatePassed(closingAt, now)) {
      return { needsDay: false, dates: { closingAt }, until: untilWords(closingAt, now) };
    }
    const moved = day ? simpleJobClosingAt({ ...length, startsOn: day }) : null;
    return {
      needsDay: true,
      dates: moved ? { startsOn: day, closingAt: moved } : {},
      until: untilWords(moved, now),
    };
  }

  const closingAt = hasClosingDatePassed(job.closingAt, now) ? null : job.closingAt;
  return { needsDay: false, dates: {}, until: untilWords(closingAt, now) };
}

/** What the button says, asks and answers. */
export function jobOfferWords(
  job: Pick<JobResponse, 'title' | 'status' | 'publishedAt' | 'postingMode' | 'engagement'>,
  until: string
): MoveWords {
  const { title } = job;
  const answer = job.postingMode === 'Simple' ? 'say they are interested' : 'apply';

  // One that is `Published` is shown, but was never open.
  if (!job.publishedAt || job.status === 'Published') {
    return {
      label: 'Publish',
      question: 'Publish this job?',
      message: `Everyone on Diaspora will be able to see "${title}" and ${answer} ${until}.`,
      confirm: 'Publish',
      done: { title: 'Job published', message: `"${title}" is open ${until}.` },
      refused: 'Not published',
    };
  }

  const kept = job.engagement.applicationCount > 0 ? ' The applications you have are kept.' : '';
  return {
    label: 'Put back on offer',
    question: 'Put this job back on offer?',
    message: `Everyone on Diaspora will be able to see "${title}" again and ${answer} ${until}.${kept}`,
    confirm: 'Put back',
    done: { title: 'Back on offer', message: `"${title}" is open again ${until}.` },
    refused: 'Not put back on offer',
  };
}

/** What closing it means. One that our team has hidden takes nobody's application already, and waits for them. */
export function closingWords(job: Pick<JobResponse, 'isHeldByStaff'>): string {
  return job.isHeldByStaff
    ? 'Our team has hidden this job, so nobody can apply now. If you close it, it stays closed when it is shown again.'
    : 'It stops taking applications and leaves search. Anyone who opens it will see it is closed. You can put it back on offer from this page, unless someone was hired.';
}

/** What removing it means. A way back is promised only where there is one. */
export function removalWords(job: Pick<JobResponse, 'status' | 'isHeldByStaff'>): string {
  const canComeBack = job.status !== 'Filled' && !job.isHeldByStaff;
  return `It comes off every public part of Diaspora. Your team can still open this page${canComeBack ? ' and put it back on offer' : ''}.`;
}

/** Where one of an employer's own jobs stands, in a line: "Taking applications · Closes 7 Nov", "Closed 3 Dec". */
export function ownJobLine(
  job: Pick<JobCardResponse, 'status' | 'closingAt' | 'remainingVacancies' | 'isHeldByStaff'>,
  now: Date = new Date()
): string {
  // A card carries neither the server's `canApply` nor why a job was closed.
  const remainingVacancies = job.remainingVacancies ?? 1;
  const hasPassed = hasClosingDatePassed(job.closingAt, now);
  const { label, tone } = jobStanding(
    {
      status: job.status,
      closingAt: job.closingAt,
      remainingVacancies,
      canApply: remainingVacancies > 0 && !hasPassed,
      canManage: true,
      closureReason: null,
      isHeldByStaff: job.isHeldByStaff,
    },
    now
  );

  const closing = closingLabel(job.closingAt, now);
  if (label === 'Closed' && hasPassed) return closing;
  return tone === 'open' && closing ? `${label} · ${closing}` : label;
}
