// Community Life hooks: series. ./index.ts is the overview of the whole module.

import { useMemo } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { communityGapKeys } from '@/lib/api/community-gap-api';
import * as b18 from '@/lib/api/community-programme-api';
import { communityProgrammeKeys } from '@/lib/api/community-programme-api';
import { updateDate } from '@/lib/api/event-date-edit';
import { isUnanswered } from '@/lib/community/capability-check';
import { shouldRetryQuery, type FinancialError } from '@/lib/transport/financial-errors';
import {
  acquireIdempotencyKey,
  releaseIdempotencyKey,
  type OperationScope,
} from '@/lib/domain/idempotency';
import type { CreateEventSeriesRequest } from '@/types/community-advanced';
import {
  DISCOVERY_STALE_MS,
  LIVE_STALE_MS,
  decideNow,
  fingerprint,
  mutationOptions,
  readOptions,
} from './shared';

// ═════════════════════════════════════════════════════════════════════════════
// RecurringEventsRepository — GAP-004 BACKEND CONNECTED, GAP-005 still a gap
//
// The series half moved to B12's real `/community-life/events/series*` routes
// in Wave C-04. Series expansion is genuinely the server's: nothing in these
// hooks, and nothing downstream, evaluates a recurrence rule — the rule is
// carried so the *editor* can render it, and B12 writes the dates.
//
// **The registration half below is still simulated**, and stays on `gapApi`.
// B12 has RSVP on a single event; an occurrence registration with a waitlist
// position, a guest count and a check-in is COMMUNITY-LIFE-GAP-005 and no route
// serves it. Those hooks keep `isSimulated: true` and their screens keep the
// notice.
// ═════════════════════════════════════════════════════════════════════════════

export function useSeriesList(params: b18.SeriesQueryParams = {}, isActive = true) {
  const query = useInfiniteQuery({
    queryKey: communityProgrammeKeys.seriesList(fingerprint(params)),
    queryFn: ({ pageParam }) =>
      b18.fetchSeriesList({ ...params, cursor: pageParam as string | undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor ?? undefined : undefined),
    enabled: isActive,
    retry: shouldRetryQuery,
    staleTime: DISCOVERY_STALE_MS,
  });

  const series = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);

  return {
    series,
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as FinancialError) ?? null,
    fetchNextPage: query.fetchNextPage,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    refetch: query.refetch,
    isSimulated: false,
    isEnabled: true,
  };
}

export function useSeries(seriesId: string | undefined) {
  const query = useQuery({
    queryKey: communityProgrammeKeys.series(seriesId ?? ''),
    queryFn: () => b18.fetchSeries(seriesId as string),
    enabled: Boolean(seriesId),
    ...readOptions,
  });

  return {
    series: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    /** The read failed and settled nothing: there may well be a series. */
    isUnanswered: isUnanswered(query),
    error: (query.error as FinancialError) ?? null,
    refetch: query.refetch,
    isSimulated: false,
    isEnabled: true,
  };
}

/**
 * A series' occurrences in a window.
 *
 * §10: expansion is the server's. Nothing in this hook, and nothing downstream
 * of it, computes a date from a recurrence rule — the rule is carried for the
 * *editor* to render, not for the client to evaluate.
 */
export function useOccurrences(
  seriesId: string | undefined,
  params: { from?: string; to?: string } = {}
) {
  const query = useInfiniteQuery({
    queryKey: communityProgrammeKeys.occurrences(seriesId ?? '', params.from, params.to),
    queryFn: ({ pageParam }) =>
      b18.fetchOccurrences(seriesId as string, {
        ...params,
        cursor: pageParam as string | undefined,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor ?? undefined : undefined),
    enabled: Boolean(seriesId),
    retry: shouldRetryQuery,
    staleTime: LIVE_STALE_MS,
  });

  const occurrences = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data]
  );

  return {
    occurrences,
    upcoming: occurrences.filter((o) => o.status === 'Scheduled' || o.status === 'Rescheduled'),
    past: occurrences.filter((o) => o.status === 'Completed'),
    cancelled: occurrences.filter((o) => o.status === 'Cancelled'),
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as FinancialError) ?? null,
    fetchNextPage: query.fetchNextPage,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    refetch: query.refetch,
    isSimulated: false,
    isEnabled: true,
  };
}

export function useOccurrence(occurrenceId: string | undefined) {
  const query = useQuery({
    queryKey: communityProgrammeKeys.occurrence(occurrenceId ?? ''),
    queryFn: () => b18.fetchOccurrence(occurrenceId as string),
    enabled: Boolean(occurrenceId),
    ...readOptions,
    staleTime: LIVE_STALE_MS,
  });

  return {
    occurrence: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as FinancialError) ?? null,
    refetch: query.refetch,
    isSimulated: false,
    isEnabled: true,
  };
}

export function useCreateSeries() {
  const queryClient = useQueryClient();

  return useMutation({
    ...mutationOptions,
    mutationFn: async (request: Omit<CreateEventSeriesRequest, 'idempotencyKey'>) => {
      const scope: OperationScope = {
        operation: 'event-series',
        subject: `${request.title}:${request.startDate}`,
      };
      const idempotencyKey = await acquireIdempotencyKey(scope);
      const series = await b18.createEventSeries({ ...request, idempotencyKey });
      await releaseIdempotencyKey(scope);
      return series;
    },
    onSuccess: (series) => {
      queryClient.setQueryData(communityProgrammeKeys.series(series.seriesId), series);
      void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.seriesAll() });
      void queryClient.invalidateQueries({ queryKey: communityGapKeys.hubAll() });
    },
  });
}

export function useUpdateSeries() {
  const queryClient = useQueryClient();

  return useMutation({
    // Sent later, it would tell the people going hours after the organiser gave up on it.
    ...decideNow,
    mutationFn: ({ seriesId, request }: { seriesId: string; request: b18.UpdateEventSeriesRequest }) =>
      b18.updateEventSeries(seriesId, request),
    onSuccess: (series) => {
      queryClient.setQueryData(communityProgrammeKeys.series(series.seriesId), series);
      // Each date is an event too, so what changed is also on its page, in the event lists, on the
      // hub and in somebody's calendar.
      void queryClient.invalidateQueries();
    },
  });
}

/** Changes one date of a series, alone or with every later one. */
export function useUpdateDate() {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: updateDate,
    // As in `useUpdateSeries`: what changed is also on the pages of the event and in the lists.
    onSuccess: () => void queryClient.invalidateQueries(),
  });
}

export function useUpdateOccurrence() {
  const queryClient = useQueryClient();

  return useMutation({
    // As for the series: everybody going to that date is told.
    ...decideNow,
    mutationFn: ({
      occurrenceId,
      request,
    }: {
      occurrenceId: string;
      request: Parameters<typeof b18.updateOccurrence>[1];
    }) => b18.updateOccurrence(occurrenceId, request),
    onSuccess: (occurrence) => {
      queryClient.setQueryData(communityProgrammeKeys.occurrence(occurrence.occurrenceId), occurrence);
      // As for the series: it is an event too, and shown as one in many places.
      void queryClient.invalidateQueries();
    },
    // It may have gone through with no answer, or somebody else was first. Its page shows which, and
    // so does the page of its series.
    onError: (_cause, { occurrenceId }) => {
      void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.occurrence(occurrenceId) });
      void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.seriesAll() });
    },
  });
}

export function useCancelSeries() {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: ({ seriesId, reason }: { seriesId: string; reason?: string }) =>
      b18.cancelEventSeries(seriesId, reason),
    onSuccess: (series) => {
      queryClient.setQueryData(communityProgrammeKeys.series(series.seriesId), series);
      // Every date goes with it, and each is an event too.
      void queryClient.invalidateQueries();
    },
    onError: (_cause, { seriesId }) => {
      void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.series(seriesId) });
    },
  });
}
