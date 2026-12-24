/**
 * All of an employer's own jobs, each with where it stands (24 Dec 2026).
 *
 * The hiring page names the newest few, and a job that ran out is seldom among them. This is where its employer finds
 * it, to put it back on offer from its own page.
 *
 * Two reads make the list. The dashboard's newest few are the only ones that include drafts and removed jobs. The job
 * search has every other job, a page at a time.
 */
import React from 'react';
import { View } from 'react-native';
import type { ListRenderItemInfo } from '@shopify/flash-list';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ListState } from '@/components/ListState';
import { Notice } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ScrollEndFlashList } from '@/components/ScrollEndNavigationMenu';
import { OwnJobRow } from '@/components/jobs/EmployerJobs';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useScreenGutter } from '@/components/layout/gutter';
import { useEmployerJobs } from '@/hooks/employer-profile';
import { useEmployerDashboard } from '@/hooks/jobs-hiring';
import { useRefreshControl } from '@/hooks/usePullToRefresh';
import type { JobCardResponse } from '@/types/jobs-hiring';

/** One job. Module-level, so the list keeps a row until its job changes. */
function renderJob({ item: job }: ListRenderItemInfo<JobCardResponse>) {
  return (
    <Card padding="none" className="mb-2 overflow-hidden">
      <OwnJobRow job={job} />
    </Card>
  );
}

export default function YourJobsScreen() {
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();
  const hiring = useEmployerDashboard();
  const older = useEmployerJobs(hiring.dashboard?.employerId, { includeClosed: true });
  const refreshControl = useRefreshControl([hiring.refresh, older.refresh]);

  const recent = hiring.dashboard?.recentJobs ?? [];
  const named = new Set(recent.map((job) => job.jobId));
  const jobs = [...recent, ...older.jobs.filter((job) => !named.has(job.jobId))];

  // Only the server's 404 says that somebody has no employer. Anything else is no answer.
  const isUnread = !hiring.dashboard && !hiring.isNotFound;
  const failed = isUnread ? (hiring.error ?? 'You are offline.') : older.error;
  const isLoading = hiring.isLoading || older.isLoading;
  const retry = () => (isUnread ? hiring.refresh() : void older.refresh());

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Your jobs" />
      <ScrollEndFlashList
        // The jobs page, so the list recycles its rows (FARCH-004, 27 Nov 2026).
        data={jobs}
        keyExtractor={(job) => job.jobId}
        renderItem={renderJob}
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 16, paddingHorizontal: gutter, paddingBottom: bottomInset }}
        ListEmptyComponent={
          <ListState
            loading={isLoading}
            loadingLabel="Loading your jobs"
            error={failed ? { title: 'We could not load your jobs', message: failed } : null}
            onRetry={retry}
            isEmpty
            empty={{
              icon: 'briefcase-outline',
              title: 'No jobs yet',
              message: 'Every job you post appears here, whatever has become of it.',
            }}
          />
        }
        ListFooterComponent={
          jobs.length > 0 ? (
            <>
              {/* What did load stays, with the reason beside it. */}
              {failed ? <Notice tone="error">{failed}</Notice> : null}
              {failed || older.hasMore || older.isLoading ? (
                <Button
                  label={failed ? 'Try again' : 'Show more jobs'}
                  variant="outline"
                  className="mt-2"
                  isLoading={older.isLoading || older.isFetchingMore}
                  onPress={failed ? retry : older.loadMore}
                />
              ) : null}
            </>
          ) : null
        }
      />
    </View>
  );
}
