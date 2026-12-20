// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — asking the API whether it can be reached
//
// The question `startReachabilityProbe` (lib/platform/connectivity.ts) asks while
// the app believes it is offline. Any answer, even an error status, means the API
// was reached; no answer means it was not. It is recorded the way the API client
// records any request (`recordSuccess`, `recordNetworkFailure`).
//
// A plain `fetch`, not the API client: nothing in the answer is read. It is a
// question about the connection, not a read of the API's data, and the client's
// checks are about the data (`backend-response-field-drift` counts every path it
// cannot hold against the contract, and `/health/live` is outside the contract
// on purpose).
// ─────────────────────────────────────────────────────────────────────────────

import { useConnectivityStore } from '../platform/connectivity';
import { API_BASE_URL } from './apiClient';

/**
 * The API's own liveness check: anonymous, cheap, and outside the versioned
 * routes, so the base URL loses its `/v1`.
 */
export const LIVENESS_URL = `${API_BASE_URL.replace(/\/v\d+\/?$/, '')}/health/live`;

/** Long enough for a slow mobile network; a captive portal that never answers is no answer. */
export const PROBE_TIMEOUT_MS = 10_000;

/** One small request, signed by nobody, and what its outcome says about the connection. */
export async function askTheApi(): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    await fetch(LIVENESS_URL, { method: 'GET', signal: controller.signal });
    useConnectivityStore.getState().recordSuccess();
  } catch {
    useConnectivityStore.getState().recordNetworkFailure();
  } finally {
    clearTimeout(timer);
  }
}
