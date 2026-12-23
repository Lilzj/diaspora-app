// ─────────────────────────────────────────────────────────────────────────────
// The platform's side of the builder's save, kept in memory — 23 Dec 2026
//
// It works in the order the platform does (`CreateAutomationCommandHandler`, in
// `Diaspora.Modules.Automation/Application/Registry/AutomationRegistryHandlers.cs`):
//
//   1. the key is looked up. An automation that key already made is returned as
//      it is, whatever was sent with it this time.
//   2. only then the role, the rule and the limit, each a refusal that saves
//      nothing.
//   3. it is saved, and is on from the start when it was sent as `ACTIVE`.
//
// Deleting removes the row and its key with it, and deleting it again is a
// success. What a test chooses is what becomes of each request on the way.
// ─────────────────────────────────────────────────────────────────────────────

import { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import type MockAdapter from 'axios-mock-adapter';

export interface SentAutomation {
  name: string;
  status?: string;
  idempotencyKey: string;
  schedule: unknown;
  trigger: { key: string; parameters: string };
  conditions: unknown[];
  actions: { key: string }[];
}

export interface SavedAutomation {
  id: string;
  status: string;
  sent: SentAutomation;
}

type Refusal = [status: number, code: string];

/**
 * `unsent` never reaches the platform. `unconfirmed` does, and its reply is lost.
 * `broken` does too, and a server on the way back answers 502 in its place.
 * A refusal here is given on the way there, such as too many requests.
 */
export type Fate = 'answered' | 'unsent' | 'unconfirmed' | 'broken' | Refusal;

export interface StandInPlatform {
  saved: SavedAutomation[];
  /** Every request that reached it, such as `POST /automations`. */
  reached: string[];
  /** What becomes of the next requests, in order. The rest are answered. */
  fates: Fate[];
  /** What it says to an automation no key has made yet. */
  refuses: (sent: SentAutomation) => Refusal | null;
}

export const atTheLimit = (sent: { status?: string }): Refusal | null =>
  sent.status === 'ACTIVE' ? [400, 'automation.too_many_active'] : null;

export function standInPlatform(mock: MockAdapter): StandInPlatform {
  const platform: StandInPlatform = { saved: [], reached: [], fates: [], refuses: () => null };
  let made = 0;

  const answer = ({ id, status, sent }: SavedAutomation) => ({
    id,
    status,
    name: sent.name,
    trigger: { key: sent.trigger.key, parameters: {} },
    support: 'CONNECTED',
    gapIds: [],
  });

  const travels =
    (work: (config: AxiosRequestConfig) => [number, unknown]) =>
    async (config: AxiosRequestConfig): Promise<[number, unknown?]> => {
      const fate = platform.fates.shift() ?? 'answered';
      const lost = new AxiosError('Network Error', AxiosError.ERR_NETWORK, config as InternalAxiosRequestConfig);
      if (fate === 'unsent') throw lost;
      if (Array.isArray(fate)) return [fate[0], { code: fate[1] }];

      platform.reached.push(`${config.method?.toUpperCase()} ${config.url}`);
      const reply = work(config);
      if (fate === 'unconfirmed') throw lost;
      return fate === 'broken' ? [502] : reply;
    };

  mock.onPost('/automations').reply(
    travels((config) => {
      const sent = JSON.parse(config.data) as SentAutomation;
      const earlier = platform.saved.find((one) => one.sent.idempotencyKey === sent.idempotencyKey);
      if (earlier) return [201, { data: answer(earlier) }];

      const refusal = platform.refuses(sent);
      if (refusal) return [refusal[0], { code: refusal[1] }];

      const one = { id: `made-${(made += 1)}`, status: sent.status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT', sent };
      platform.saved.push(one);
      return [201, { data: answer(one) }];
    })
  );

  mock.onPatch(/^\/automations\/[^/]+\/status$/).reply(
    travels((config) => {
      const one = platform.saved.find(({ id }) => config.url === `/automations/${id}/status`);
      if (!one) return [404, { code: 'automation.not_found' }];

      const { status } = JSON.parse(config.data) as { status: string };
      const refusal = platform.refuses({ ...one.sent, status });
      if (refusal) return [refusal[0], { code: refusal[1] }];

      one.status = status;
      return [200, { data: { automation: answer(one), cancelledRuns: 0 } }];
    })
  );

  mock.onDelete(/^\/automations\/[^/]+$/).reply(
    travels((config) => {
      platform.saved = platform.saved.filter(({ id }) => config.url !== `/automations/${id}`);
      return [200, { data: { deleted: true, cancelledRuns: 0 } }];
    })
  );

  return platform;
}
