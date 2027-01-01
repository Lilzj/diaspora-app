// Financial hooks: what an organisation was paid, and taking it out. ./index.ts is the overview of the whole module.

import { useMemo } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '@/lib/api/financial-api';
import { financialKeys } from '@/lib/api/financial-api';
import { toRequestAmount } from '@/lib/domain/money';
import { shouldRetryQuery } from '@/lib/transport/financial-errors';
import type { Money, OrganizationTransaction } from '@/types/financial';
import { withKey } from './direct-payments';
import { invalidateAfterMoneyMoved } from './payments';
import { mutationOptions } from './shared';
import { useFinancialAccess } from './wallet';

/** What an organisation has. The server answers only the people who run it. */
export function useOrganizationWallet(organizationId: string | undefined) {
  const access = useFinancialAccess();

  return useQuery({
    queryKey: financialKeys.organizationWallet(organizationId ?? 'none'),
    queryFn: () => api.fetchOrganizationWallet(organizationId!),
    enabled: Boolean(organizationId) && access.canReadWallet,
    retry: shouldRetryQuery,
    // Others pay into it and take out of it while this page is open.
    staleTime: 0,
  });
}

const PAGE_SIZE = 25;

/** As many ids as still fit into an address. */
const MAX_CARRIED_IDS = 100;

interface Cursor {
  before: string;
  excludeIds: string[];
}

/**
 * Where the next page starts, or nothing when this was the last.
 *
 * The server's `before` includes that moment itself, so what was shown at it has to be named. Those
 * names add up for as long as the moment stays the same, which is when more than a page happened at once.
 */
export function nextPageAfter(
  page: OrganizationTransaction[],
  cursor: Cursor | undefined,
  pageSize = PAGE_SIZE
): Cursor | undefined {
  const before = page[page.length - 1]?.transaction.occurredAt;
  if (page.length < pageSize || before === undefined) return undefined;

  const excludeIds = [
    ...(cursor?.before === before ? cursor.excludeIds : []),
    ...page.filter((row) => row.transaction.occurredAt === before).map((row) => row.transaction.transactionId),
  ];

  return excludeIds.length <= MAX_CARRIED_IDS ? { before, excludeIds } : undefined;
}

/** What changed an organisation's wallet, newest first, a page at a time. */
export function useOrganizationTransactions(organizationId: string | undefined) {
  const access = useFinancialAccess();

  const query = useInfiniteQuery({
    queryKey: financialKeys.organizationTransactions(organizationId ?? 'none'),
    queryFn: ({ pageParam }) =>
      api.fetchOrganizationTransactions(organizationId!, { ...pageParam, pageSize: PAGE_SIZE }),
    initialPageParam: undefined as Cursor | undefined,
    getNextPageParam: (last, _pages, cursor) => nextPageAfter(last, cursor),
    enabled: Boolean(organizationId) && access.canReadWallet,
    retry: shouldRetryQuery,
    staleTime: 0,
  });

  const rows = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);

  return { ...query, rows };
}

/** Moves money from an organisation's wallet into the member's own. */
export function useTakeOutOfOrganizationWallet(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...mutationOptions,
    mutationFn: (amount: Money) =>
      withKey(
        // The amount too: taking out another sum is another act, not the first one again.
        {
          operation: 'organization-take-out',
          subject: organizationId,
          discriminator: `${amount.minorUnits}${amount.currency}`,
        },
        (idempotencyKey) =>
          api.takeOutOfOrganizationWallet(organizationId, {
            amount: toRequestAmount(amount),
            currency: amount.currency,
            idempotencyKey,
          })
      ),
    onSuccess: () => invalidateAfterMoneyMoved(queryClient),
    // Another owner may have been quicker, or the organisation was suspended.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: financialKeys.organizationWallet(organizationId) }),
  });
}
