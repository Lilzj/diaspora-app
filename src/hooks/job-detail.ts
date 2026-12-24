// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — one job's hooks: read it, and manage it if it is yours
//
// Over `lib/job-detail-api.ts`. The job is cached under the hiring module's root
// (`jobsHiringKeys.job`), so applying or withdrawing — which invalidate that root
// — refresh the page's "you applied" without the page asking.
// ─────────────────────────────────────────────────────────────────────────────

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  archiveJob,
  fillJobPlace,
  closeJob,
  fetchJob,
  fetchSimilarJobs,
  isOnEmployerTeam,
  jobManagementErrorMessage,
  type CloseOutcome,
} from '@/lib/api/job-detail-api';
import { publishJobPosting, type JobOpeningDates } from '@/lib/api/job-postings-api';
import { expressInterest } from '@/lib/domain/job-interest';
import { jobsHiringErrorMessage, jobsHiringKeys } from '@/lib/api/jobs-hiring-api';
import type { JobCardResponse, JobResponse } from '@/types/jobs-hiring';

/** Refusals are answers; only a failure that might pass is worth a second try. */
function shouldRetry(failureCount: number, cause: unknown): boolean {
  const status = (cause as { response?: { status?: number } })?.response?.status;
  if (status === 401 || status === 403 || status === 404 || status === 409) return false;
  return failureCount < 1;
}

export interface UseJobResult {
  job: JobResponse | null;
  /** True until the first answer. */
  isLoading: boolean;
  /** The platform answered that this job is not there for this reader. */
  isNotFound: boolean;
  /** Why the read failed, or null. **Not** set for a job that is not there. */
  loadError: string | null;
  refresh: () => Promise<unknown>;
}

/** `GET /jobs/{jobId}`, keeping "not there" and "could not ask" apart. */
export function useJob(jobId: string | null | undefined): UseJobResult {
  const query = useQuery({
    queryKey: jobsHiringKeys.job(jobId ?? ''),
    queryFn: () => fetchJob(jobId as string),
    enabled: Boolean(jobId),
    staleTime: 30 * 1000,
    retry: shouldRetry,
  });

  return {
    job: query.data ?? null,
    isLoading: Boolean(jobId) && query.isLoading,
    isNotFound: !jobId || (query.isSuccess && query.data === null),
    loadError: query.isError ? jobsHiringErrorMessage(query.error) : null,
    refresh: () => query.refetch(),
  };
}

/** Other jobs like this one. A failure here costs a section, never the page. */
export function useSimilarJobs(job: JobResponse | null): JobCardResponse[] {
  const query = useQuery({
    queryKey: [...jobsHiringKeys.job(job?.jobId ?? ''), 'similar'],
    queryFn: () => fetchSimilarJobs(job as JobResponse),
    // Not for the employer's own team. Staff see the page as a member does.
    enabled: Boolean(job) && !isOnEmployerTeam(job as JobResponse),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  return query.data ?? [];
}

/** Without a connection the default keeps a press and sends it later, and its owner is told nothing until then. */
const sendNow = { retry: false, networkMode: 'always' } as const;

export interface UseManageJobResult {
  /** Open it to applications: the first time, or again after it ran out, was closed or was removed. */
  publish: (dates?: JobOpeningDates) => Promise<void>;
  close: (outcome: CloseOutcome) => Promise<void>;
  archive: () => Promise<void>;
  /** Count one place off a simple job; the last one fills it. */
  fillPlace: () => Promise<void>;
  isWorking: boolean;
  /** A sentence for a refused change. */
  errorMessage: (cause: unknown) => string;
}

/**
 * Publish, close and remove a job — for the employer's team only.
 *
 * Nothing is optimistic. Each write waits for the server, then the hiring root is
 * invalidated: the job, the employer dashboard's open roles and the applicant
 * lists all read differently once a job closes.
 */
export function useManageJob(jobId: string | null | undefined): UseManageJobResult {
  const client = useQueryClient();

  const settle = () => client.invalidateQueries({ queryKey: jobsHiringKeys.all });

  const publishMutation = useMutation({
    mutationFn: (dates: JobOpeningDates | undefined) => publishJobPosting(jobId as string, dates),
    onSuccess: settle,
    // A refusal means that the job does not stand as the page says. No answer says nothing, and a read would fail too.
    onError: (cause) => {
      if ((cause as { response?: unknown }).response) void settle();
    },
    ...sendNow,
  });

  const closeMutation = useMutation({
    mutationFn: (outcome: CloseOutcome) => closeJob(jobId as string, { outcome }),
    onSuccess: (job) => {
      client.setQueryData(jobsHiringKeys.job(job.jobId), (previous: JobResponse | null | undefined) =>
        // The close answer carries no viewer state; keep what the read said.
        previous ? { ...job, hasApplied: previous.hasApplied, isSaved: previous.isSaved } : job
      );
      return settle();
    },
    ...sendNow,
  });

  const archiveMutation = useMutation({
    mutationFn: () => archiveJob(jobId as string),
    onSuccess: settle,
    ...sendNow,
  });

  // A simple job's poster counts places off as people are taken (5 Nov 2026).
  const fillPlaceMutation = useMutation({
    mutationFn: () => fillJobPlace(jobId as string),
    onSuccess: (job) => {
      client.setQueryData(jobsHiringKeys.job(job.jobId), (previous: JobResponse | null | undefined) =>
        previous ? { ...job, hasApplied: previous.hasApplied, isSaved: previous.isSaved } : job
      );
      return settle();
    },
    ...sendNow,
  });

  const guard = <T,>(run: () => Promise<T>): Promise<T> =>
    jobId ? run() : Promise.reject(new Error('Cannot manage a job without its identifier.'));

  return {
    publish: (dates) => guard(async () => void (await publishMutation.mutateAsync(dates))),
    close: (outcome) => guard(async () => void (await closeMutation.mutateAsync(outcome))),
    archive: () => guard(() => archiveMutation.mutateAsync()),
    fillPlace: () => guard(async () => void (await fillPlaceMutation.mutateAsync())),
    isWorking:
      publishMutation.isPending ||
      closeMutation.isPending ||
      archiveMutation.isPending ||
      fillPlaceMutation.isPending,
    errorMessage: jobManagementErrorMessage,
  };
}

/**
 * "I'm interested" on a simple job (5 Nov 2026): records the interest on the
 * job, messages the poster and opens the conversation. The job is read again
 * afterwards, so the screen says the member already said it.
 */
export function useExpressInterest(job: JobResponse | null | undefined) {
  const client = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => expressInterest(job as JobResponse),
    onSettled: () => client.invalidateQueries({ queryKey: jobsHiringKeys.all }),
    retry: false,
  });

  return {
    express: () =>
      job ? mutation.mutateAsync() : Promise.reject(new Error('Cannot answer a job that has not loaded.')),
    isSending: mutation.isPending,
  };
}
