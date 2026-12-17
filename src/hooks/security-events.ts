/**
 * The member's own security activity, from `GET /auth/security-events` (VI-045).
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchSecurityEvents } from '@/lib/api/auth-api';
import { memberSecurityEvents, SECURITY_EVENTS_LIMIT } from '@/lib/domain/security-events';

export const securityEventKeys = {
  all: ['identity', 'security-events'] as const,
};

/** A refusal is an answer; asking again changes nothing. Anything else is tried once more. */
function shouldRetry(failureCount: number, cause: unknown): boolean {
  const status = (cause as { response?: { status?: number } })?.response?.status;
  if (status === 401 || status === 403 || status === 404) return false;
  return failureCount < 1;
}

export function useSecurityEvents() {
  const query = useQuery({
    queryKey: securityEventKeys.all,
    // The server's most, because most of any account's history is token renewals the
    // screen leaves out (see `memberSecurityEvents`).
    queryFn: () => fetchSecurityEvents(SECURITY_EVENTS_LIMIT),
    retry: shouldRetry,
  });

  const events = useMemo(() => memberSecurityEvents(query.data ?? []), [query.data]);

  return {
    events,
    isLoading: query.isLoading,
    // An offline read pauses rather than failing. Neither is an empty history, so
    // both read as "could not be loaded", never as "nothing has happened".
    isUnread: query.isError || query.isPaused,
    isEmpty: query.isSuccess && events.length === 0,
    refresh: () => void query.refetch(),
  };
}
