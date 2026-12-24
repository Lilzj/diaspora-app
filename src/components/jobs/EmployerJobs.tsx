/**
 * An employer's own jobs on the hiring page, whatever has become of each (24 Dec 2026).
 *
 * A job that ran out, was closed, was removed or was never published was on no list, so the page that puts it back on
 * offer could not be found. The newest few come with the dashboard, drafts and removed ones among them. "Show more"
 * asks the job search for the others, which has every job but those two kinds.
 */
import React, { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { ListGroup, ListRow } from '@/components/ListRow';
import { useEmployerJobs } from '@/hooks/employer-profile';
import { ownJobLine } from '@/lib/domain/job-offer';
import type { JobCardResponse } from '@/types/jobs-hiring';

/** How many the dashboard sends (`GetEmployerDashboardQueryHandler.RecentJobCount`). Fewer are all there are. */
const RECENT_JOBS = 5;

export function EmployerJobs({ employerId, recent }: { employerId: string; recent: JobCardResponse[] }) {
  const [wantsAll, setWantsAll] = useState(false);
  const all = useEmployerJobs(wantsAll ? employerId : null, { includeClosed: true });

  const shown = new Set(recent.map((job) => job.jobId));
  const jobs = [...recent, ...all.jobs.filter((job) => !shown.has(job.jobId))];
  if (jobs.length === 0) return null;

  const hasMore = wantsAll ? all.hasMore || all.isLoading || Boolean(all.error) : recent.length >= RECENT_JOBS;

  const showMore = () => {
    if (!wantsAll) setWantsAll(true);
    else if (all.error) void all.refresh();
    else all.loadMore();
  };

  return (
    <>
      <ListGroup title="Your jobs" className="mt-3">
        {jobs.map((job) => (
          <ListRow
            key={job.jobId}
            icon="briefcase-outline"
            title={job.title}
            subtitle={ownJobLine(job)}
            onPress={() => router.push(`/job/${job.jobId}`)}
          />
        ))}
      </ListGroup>
      {all.error ? <Text className="text-sm text-content-muted mt-2">{all.error}</Text> : null}
      {hasMore ? (
        <Button
          label={all.error ? 'Try again' : 'Show more jobs'}
          variant="outline"
          size="sm"
          className="mt-2"
          isLoading={all.isLoading || all.isFetchingMore}
          onPress={showMore}
        />
      ) : null}
    </>
  );
}
