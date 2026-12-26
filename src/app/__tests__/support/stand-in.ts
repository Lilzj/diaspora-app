/**
 * What the stand-ins for the server share: they keep what they are sent, and a test can have one
 * request answered in another way than the server would.
 */
import { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import type MockAdapter from 'axios-mock-adapter';

export type Fields = Record<string, unknown>;
export type Answer = [status: number, body?: unknown];

/** The request is lost on the way there: nothing is done, and no answer comes. */
export const NEVER_ARRIVED = 'never arrived';

/** The answer is lost on the way back: the server did as it was asked, and nobody hears of it. */
export const ANSWER_LOST = 'answer lost';

/** What a request gets in place of its own answer. With a promise, its own once that is over. */
type Instead = Answer | typeof NEVER_ARRIVED | typeof ANSWER_LOST | Promise<unknown>;

const noAnswer = (config: AxiosRequestConfig) =>
  new AxiosError('Network Error', AxiosError.ERR_NETWORK, config as InternalAxiosRequestConfig);

/** Answers these routes. A path is given and kept without the `/community-life/` in front of it. */
export function standIn(
  mock: MockAdapter,
  routes: RegExp,
  answer: (method: string, path: string, body: Fields, params: Fields) => Answer
) {
  /** Every request that would change something, in order: "POST events/event-1/schedule". */
  const sent: { request: string; body: Fields }[] = [];
  const instead: { request: string; answer: Instead }[] = [];

  mock.onAny(routes).reply(async (config) => {
    const method = String(config.method).toUpperCase();
    const path = String(config.url).replace('/community-life/', '');
    const request = `${method} ${path}`;
    const body = config.data ? (JSON.parse(config.data) as Fields) : {};
    if (method !== 'GET') sent.push({ request, body });

    const at = instead.findIndex((one) => one.request === request);
    const other = at < 0 ? undefined : instead.splice(at, 1)[0].answer;
    if (other === NEVER_ARRIVED) throw noAnswer(config);
    if (Array.isArray(other)) return other;
    if (other instanceof Promise) await other;

    const answered = answer(method, path, body, (config.params ?? {}) as Fields);
    if (other === ANSWER_LOST) throw noAnswer(config);
    return answered;
  });

  return {
    sent,
    /** Answers the next such request this way, once. */
    next(request: string, answerInstead: Instead) {
      instead.push({ request, answer: answerInstead });
    },
  };
}
