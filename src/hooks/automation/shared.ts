// Automation hooks: what more than one file in this directory needs. ./index.ts does not
// re-export it, so nothing here is part of the module's public surface unless index.ts names it.

import { queryOptions } from '@tanstack/react-query';
import { isMissingItsGroup } from '@/lib/automation/authority';
import * as automationApi from '@/lib/automation/certified-client';
import { shouldRetryAutomation } from '@/lib/automation/errors';
import { automationKeys, scopeTokenFor } from '@/lib/automation/query-keys';
import { useAuthStore } from '@/store/auth';
import type { AutomationAccess, AutomationScope } from '@/types/automation';

/** The signed-in member, for the member-scoped cache keys — §58. */
export function useMemberId(): string | null {
  return useAuthStore((state) => state.user?.userId ?? null);
}

/**
 * A press is sent now or not at all, and the member is told which.
 *
 * The default holds a write made with no connection and sends it when there is one. The button
 * went on spinning, and an automation was paused minutes after whoever pressed it had left
 * (23 Dec 2026). Each write here checks for a connection and says that nothing was sent, and
 * only with this does the check run.
 */
export const sendNow = { networkMode: 'always' } as const;

/** What the server says this member may do for a scope. One answer, shared by everything that asks. */
export function accessQuery(userId: string | null, scope: AutomationScope) {
  return queryOptions({
    queryKey: automationKeys.capabilities(userId, scopeTokenFor(scope)),
    queryFn: (): Promise<AutomationAccess> => automationApi.fetchAccess(scope),
    // Five minutes, and always refetched on scope change because the key
    // carries the scope. A stale capability set is the input to what the
    // builder offers, and offering something that 403s is worse than a spinner.
    staleTime: 5 * 60 * 1000,
    retry: shouldRetryAutomation,
    enabled: !isMissingItsGroup(scope),
  });
}
