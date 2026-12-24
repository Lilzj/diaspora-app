/**
 * An employer's newest jobs on the hiring page, whatever has become of each (24 Dec 2026).
 *
 * A job that ran out, was closed, was removed or was never published was on no list, so the page that puts it back on
 * offer could not be found. The older ones are on a page of their own, `job/mine`.
 */
import React from 'react';
import { router } from 'expo-router';

import { ListGroup, ListRow } from '@/components/ListRow';
import { ownJobLine } from '@/lib/domain/job-offer';
import type { JobCardResponse } from '@/types/jobs-hiring';

/** How many the dashboard sends (`GetEmployerDashboardQueryHandler.RecentJobCount`). Fewer are all there are. */
const RECENT_JOBS = 5;

/** One of an employer's own jobs: its title and where it stands. It opens the job's page. */
export function OwnJobRow({ job }: { job: JobCardResponse }) {
  return (
    <ListRow
      icon="briefcase-outline"
      title={job.title}
      subtitle={ownJobLine(job)}
      onPress={() => router.push(`/job/${job.jobId}`)}
    />
  );
}

export function EmployerJobs({ recent }: { recent: JobCardResponse[] }) {
  if (recent.length === 0) return null;

  return (
    <ListGroup title="Your jobs" className="mt-3">
      {recent.map((job) => (
        <OwnJobRow key={job.jobId} job={job} />
      ))}
      {recent.length >= RECENT_JOBS ? (
        <ListRow icon="list-outline" title="All your jobs" onPress={() => router.push('/job/mine')} />
      ) : null}
    </ListGroup>
  );
}
