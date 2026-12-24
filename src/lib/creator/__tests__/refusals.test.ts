// What a creator is told of each kind of answer. `creator-refusals.test.tsx` draws the ones that
// the presses meet, and `creator-refusals-drift.test.ts` holds the codes to the server's.

import { AxiosError, AxiosHeaders } from 'axios';
import { toFinancialError, type RequestSafety } from '../../transport/financial-errors';
import { CREATOR_REFUSAL_WORDS, toCreatorError } from '../refusals';
import { platformProblem } from '@/mocks/platform-problem';

const FOR_AN_OPERATOR = 'Row 7 of the ledger is on holiday.';

/** The server's answer. Without a status, none came. */
function failure(status?: number, code?: string): AxiosError {
  const error = new AxiosError('Request failed');
  if (status) {
    const [, data] = platformProblem(status, FOR_AN_OPERATOR, code);
    error.response = { status, data, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } };
  }
  return error;
}

const said = (cause: unknown, safety: RequestSafety = 'mutating') => {
  const { message, hint } = toCreatorError(cause, safety);
  return `${message} ${hint ?? ''}`;
};

/** What is only true of a payment, or of nothing here. */
const UNTRUE = /payment|already been handled|checking whether/i;

describe('what a creator is told', () => {
  it.each([401, 403, 404, 409, 429, 500, 503])('is true of a %i that the app has never seen', (status) => {
    expect(said(failure(status, 'creator.ledger.on-holiday'))).not.toMatch(UNTRUE);
    expect(said(failure(status, 'creator.ledger.on-holiday'))).not.toContain(FOR_AN_OPERATOR);
  });

  it("is the server's sentence for a 400 that the app has no words for, which is written for them", () => {
    expect(said(failure(400, 'creator.analytics.range_incomplete'))).toContain(FOR_AN_OPERATOR);
  });

  it('is that nobody knows, when a press was not answered', () => {
    expect(said(failure())).toMatch(/^No answer came back/);
    expect(said(failure(), 'read')).toMatch(/^No connection/);
  });

  it('is not about payments when what failed was read as a payment is', () => {
    const read = toFinancialError(failure(503), 'read');

    expect(read.message).toMatch(/payment/i);
    expect(said(read, 'read')).not.toMatch(UNTRUE);
  });

  it('changes the words and nothing else', () => {
    const cause = failure(409, 'creator.reward.cooldown');

    expect(toCreatorError(cause, 'mutating')).toMatchObject({
      ...toFinancialError(cause, 'mutating'),
      ...CREATOR_REFUSAL_WORDS['creator.reward.cooldown'],
      step: null,
    });
  });

  it.each(Object.entries(CREATOR_REFUSAL_WORDS))('of %s says what is wrong, and what to do', (_code, words) => {
    expect(words?.message).toMatch(/^[A-Z].*\.$/);
    expect(words?.hint).toMatch(/^[A-Z].*\.$/);
    expect(`${words?.message} ${words?.hint}`).not.toMatch(UNTRUE);
  });
});
