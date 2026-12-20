// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — how every read behaves, above all while offline
//
// ── The defect (held reads, audited 7 Dec 2026) ─────────────────────────────
//
// React Query's default network mode, `'online'`, holds a read while the app
// believes it is offline. A held read is not loading and has not failed, and it
// has no data: `isLoading` and `isError` are both false. So a screen that asks
// "loading? failed? otherwise draw the data" drew its answer from nothing.
// 140 of 283 screens then said something no read had established: a list was
// empty, a page had been removed, the member had no access, a wallet was locked.
// (`docs/audits/held-reads-audit.md`, a local file.)
//
// It was not only airplane mode. One request with no response calls
// `recordNetworkFailure()`, which marks the app offline, and the app then held
// every read until some other request was answered: 2 min 44 s on a phone on
// 7 Dec, with the network fine the whole time.
//
// ── The fix ──────────────────────────────────────────────────────────────────
//
// - **Reads are sent anyway (`networkMode: 'always'`).** With no connection a
//   read fails, and the screen's failure branch says so (FARCH-007 gave every
//   list one). Any answer marks the app online again (`apiClient.ts`,
//   `recordSuccess`), so a false "offline" now ends at the next read rather than
//   lasting until something outside React Query is answered. The audit measured
//   this setting on every screen: 113 of 145 claims became a message that the
//   read could not be done. The other 31 make their claim on a failed read too,
//   and need their own changes.
// - **A screen with something to show keeps it (`refetchOnMount`).** Offline, a
//   screen opened with cached data does not read again, so its rows are not
//   swapped for an error. It reads again when the connection returns
//   (`refetchOnReconnect`). A screen with nothing cached reads either way.
// - **Writes are unchanged.** A write made while offline is still held and sent
//   when the connection returns.
//
// ── The rest, chosen for the financial surfaces ─────────────────────────────
//
// They have a cost to getting it wrong:
//
// - **Writes never retry.** Re-sending a payment automatically is the client
//   deciding to charge twice. Idempotency keys make a *member's* retry safe; they
//   are not a licence for the app to retry on its own.
// - **Reads retry only when the failure says they should.** A 403 or a
//   `financial.wallet.frozen` will not succeed on the second attempt, and
//   retrying it only delays the explanation the member needs.
// - **Refetch on reconnect, not on every focus.** A wallet screen that refetched
//   every time the app came forward would refetch when the member returns from
//   the payment sheet, the one moment the screen is already reconciling.
// ─────────────────────────────────────────────────────────────────────────────

import { onlineManager, type DefaultOptions } from '@tanstack/react-query';
import { shouldRetryQuery } from '@/lib/transport/financial-errors';

export const queryDefaults = {
  queries: {
    networkMode: 'always',
    retry: shouldRetryQuery,
    refetchOnMount: () => onlineManager.isOnline(),
    refetchOnReconnect: true,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  },
  mutations: {
    retry: 0,
  },
} satisfies DefaultOptions;
