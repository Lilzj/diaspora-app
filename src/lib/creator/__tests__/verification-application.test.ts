/**
 * What the creator is told about an application that did not go — 23 Dec 2026.
 *
 * `creator-verification-application.test.tsx` draws the page, and the server's own refusals of an
 * application with it. These are the rest: what any route may answer, and when the words go away.
 */
import { AxiosError } from 'axios';
import { creatorVerificationIn } from '@/mocks/creator-verification';
import { toFinancialError } from '../../transport/financial-errors';
import { describeUnsent } from '../verification-application';

const draft = creatorVerificationIn('Draft');

/** The refusal as the client raises it. */
const answered = (status: number, code?: string) =>
  toFinancialError(
    new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
      status,
      data: { code },
      statusText: '',
      headers: {},
      config: {} as never,
    }),
    'mutating'
  );

it.each([
  [403, 'creator.profile.restricted', 'Your account cannot apply at the moment.'],
  [429, undefined, 'That was too many tries in a short time. Wait a moment and try again.'],
  [503, undefined, 'Something went wrong on our side. Try again in a moment.'],
])('answers a %s in words about the application', (status, code, message) => {
  expect(describeUnsent({ kind: 'not-sent', verification: draft, reason: answered(status, code) }, draft)).toEqual({
    tone: 'error',
    title: 'Your application was not sent',
    message,
  });
});

it('says nothing more once the page shows the application somewhere else', () => {
  const refused = { kind: 'not-sent', verification: creatorVerificationIn('Rejected') } as const;
  expect(describeUnsent(refused, refused.verification)).not.toBeNull();
  expect(describeUnsent(refused, creatorVerificationIn('AppealPending'))).toBeNull();

  const unanswered = { kind: 'unknown', verification: draft } as const;
  expect(describeUnsent(unanswered, draft)).not.toBeNull();
  expect(describeUnsent(unanswered, creatorVerificationIn('Submitted'))).toBeNull();
});
