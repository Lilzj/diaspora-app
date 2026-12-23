/**
 * Applying for creator verification, on the page as it is drawn — 23 Dec 2026.
 *
 * The server wants two calls. One opens an application, or opens one again after an approval has
 * ended, and the next hands it in. The page made only the second, so no creator could apply, and
 * none whose approval had ended could apply again. The fixtures took a submission in every state,
 * and no test drew the page.
 *
 * This runs the real page, hooks and API client against the certified fixture, which refuses what
 * the server refuses.
 */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { onlineManager } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react-native';
import CreatorVerificationScreen from '../creator/verification';
import { trackCreatorEvent } from '@/lib/platform/creator-analytics';
import { acquireIdempotencyKey } from '@/lib/domain/idempotency';
import { apiClient } from '@/lib/transport/apiClient';
import {
  CREATOR_REQUIREMENTS,
  CREATOR_REQUIREMENTS_SHORT,
  creatorVerificationDesk,
  type CreatorVerificationDesk,
} from '@/mocks/creator-verification';
import { setupCreatorCertifiedMocks } from '@/mocks/handlers/creator-certified';
import { renderScreen, resetSession, signIn } from './support/community-life';

jest.mock('@/lib/platform/creator-analytics', () => ({
  ...jest.requireActual('@/lib/platform/creator-analytics'),
  trackCreatorEvent: jest.fn(),
}));

jest.setTimeout(30_000);

const APPLICATION = '/creators/me/verification';
const SUBMIT = `${APPLICATION}/submit`;

const RECEIVED = 'Your application has been received.';
const NOT_SENT = 'Your application was not sent';

let mock: MockAdapter;
/** The application as the server holds it. */
let desk: CreatorVerificationDesk;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.mocked(trackCreatorEvent).mockClear();
  signIn({ accountState: 'DiasporaVerified' });
  mock = new MockAdapter(apiClient);
});

afterEach(() => {
  mock.restore();
  onlineManager.setOnline(true);
  resetSession();
});

/** Opens the page on what the server holds. An answer that a test stubs before this one comes first. */
async function openPage(from: Parameters<typeof creatorVerificationDesk>[0] | CreatorVerificationDesk) {
  desk = typeof from === 'object' ? from : creatorVerificationDesk(from);
  setupCreatorCertifiedMocks(mock, desk);
  mock.onAny().reply(404, {});
  renderScreen(<CreatorVerificationScreen />);
  await screen.findByText('Requirements');
}

/** Confirms every requirement, as a creator has to before the button works, and applies. */
function apply() {
  for (const { label } of CREATOR_REQUIREMENTS) fireEvent.press(screen.getByLabelText(`Confirm: ${label}`));
  send();
}

const send = () =>
  fireEvent.press(screen.getByRole('button', { name: 'Submit your creator verification application' }));

/** What was asked of the server, in order. */
const asked = () => mock.history.post.map(({ url }) => url);

/** The key each submission was made with. */
const keys = () =>
  mock.history.post.filter(({ url }) => url === SUBMIT).map(({ headers }) => headers?.['Idempotency-Key']);

/** The server takes the submission, and its answer never arrives. */
const loseTheAnswer = () =>
  mock.onPost(SUBMIT).replyOnce((config) => {
    desk.submit(config);
    return Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK', config as InternalAxiosRequestConfig));
  });

describe('a creator who can apply', () => {
  it.each([
    ['has never applied', 'Eligible', []],
    ['had an approval that has ended', 'Expired', ['evidence-1']],
  ] as const)('and %s: one press opens an application and hands it in', async (_who, state, evidenceIds) => {
    await openPage(state);
    apply();

    expect(await screen.findByText(RECEIVED)).toBeTruthy();
    expect(asked()).toEqual([APPLICATION, SUBMIT]);
    expect(JSON.parse(mock.history.post[1].data)).toMatchObject({
      acknowledgedRequirements: CREATOR_REQUIREMENTS.map(({ key }) => key),
      evidenceIds,
    });
    expect(trackCreatorEvent).toHaveBeenCalledWith('creator.verification.submitted');

    // What the round before left on it is not drawn as part of this one.
    expect(screen.getByText('Just now')).toBeTruthy();
    for (const old of ['Review started', 'Decided', 'What the reviewer said']) {
      expect(screen.queryByText(old)).toBeNull();
    }
  });

  it('applies once, however quickly the button is pressed again', async () => {
    await openPage('Eligible');
    apply();
    send();

    expect(await screen.findByText(RECEIVED)).toBeTruthy();
    expect(asked()).toEqual([APPLICATION, SUBMIT]);
  });

  it('answers a reviewer who asked for more', async () => {
    await openPage('MoreInformationRequired');
    expect(screen.getByText('What the reviewer needs')).toBeTruthy();
    expect(screen.getByText('Resubmit')).toBeTruthy();
    apply();

    expect(await screen.findByText(RECEIVED)).toBeTruthy();
    expect(asked()).toEqual([SUBMIT]);
    expect(screen.queryByText('What the reviewer needs')).toBeNull();
    expect(trackCreatorEvent).toHaveBeenCalledWith('creator.verification.resubmitted');
  });
});

describe('an application that was not sent', () => {
  it('says so when only the first call worked, and carries on from the draft', async () => {
    mock.onPost(SUBMIT).replyOnce(500, {});
    await openPage('Expired');
    apply();

    expect(await screen.findByText(NOT_SENT)).toBeTruthy();
    expect(screen.getByText('Something went wrong on our side. Try again in a moment.')).toBeTruthy();
    expect(screen.getByText('Your application is saved but not submitted.')).toBeTruthy();
    expect(trackCreatorEvent).not.toHaveBeenCalledWith('creator.verification.submitted');
    // The draft still carries the dates and the praise of the approval that ended.
    for (const old of ['Submitted', 'Decided', 'What the reviewer said']) {
      expect(screen.queryByText(old)).toBeNull();
    }

    send();

    expect(await screen.findByText(RECEIVED)).toBeTruthy();
    expect(screen.queryByText(NOT_SENT)).toBeNull();
    expect(asked()).toEqual([APPLICATION, SUBMIT, SUBMIT]);
  });

  it('says so when it could not be opened, and is sent while the app still believes it is offline', async () => {
    mock.onPost(APPLICATION).networkErrorOnce();
    await openPage('Eligible');
    apply();

    expect(await screen.findByText(NOT_SENT)).toBeTruthy();
    expect(screen.getByText('No answer came back. Check your connection and try again.')).toBeTruthy();

    onlineManager.setOnline(false);
    send();

    expect(await screen.findByText(RECEIVED)).toBeTruthy();
    expect(asked()).toEqual([APPLICATION, APPLICATION, SUBMIT]);
  });

  it.each([
    ['before it was opened', 'Eligible', 'Not eligible yet'],
    ['after it was opened', 'Draft', 'Draft saved'],
  ] as const)('says so when a requirement stopped being met %s', async (_when, state, label) => {
    await openPage(state);
    desk.setRequirements(CREATOR_REQUIREMENTS_SHORT);
    apply();

    expect(await screen.findByText(NOT_SENT)).toBeTruthy();
    expect(screen.getByText('One of the requirements is no longer met. The list shows which.')).toBeTruthy();
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Submit your creator verification application' })).toBeNull();
  });

  it('says so when it had moved on since the page was opened', async () => {
    await openPage('Draft');
    desk.review('Suspended');
    apply();

    expect(await screen.findByText(NOT_SENT)).toBeTruthy();
    expect(screen.getByText('It has changed since you opened this page. This is where it is now.')).toBeTruthy();
    expect(screen.getByText('Your creator verification is suspended.')).toBeTruthy();
  });

  it('says so when the server repeats its last answer, and takes the next one', async () => {
    // The answer to an earlier submission was lost. A reviewer has asked for more since, and the
    // app still has the key it was made with.
    const key = await acquireIdempotencyKey({ operation: 'creator-verification-submit', subject: 'me' });
    const from = creatorVerificationDesk('Draft');
    from.submit({ headers: { 'Idempotency-Key': key } });
    from.review('MoreInformationRequired');

    await openPage(from);
    apply();
    expect(await screen.findByText(NOT_SENT)).toBeTruthy();
    expect(trackCreatorEvent).not.toHaveBeenCalledWith('creator.verification.resubmitted');

    send();
    expect(await screen.findByText(RECEIVED)).toBeTruthy();
    const [first, second] = keys();
    expect(first).toBe(key);
    expect(second).not.toBe(key);
  });
});

describe('an application nobody answered', () => {
  it('was sent, when the server says it has it', async () => {
    loseTheAnswer();
    await openPage('Eligible');
    apply();

    expect(await screen.findByText(RECEIVED)).toBeTruthy();
    expect(screen.queryByText(NOT_SENT)).toBeNull();
    expect(trackCreatorEvent).toHaveBeenCalledWith('creator.verification.submitted');
  });

  it('may have been sent, when the server cannot be asked, and pressing again does not send two', async () => {
    loseTheAnswer();
    await openPage('Draft');
    mock.onGet(APPLICATION).networkError();
    apply();

    expect(await screen.findByText('Your application may not have been sent')).toBeTruthy();
    expect(screen.queryByText(NOT_SENT)).toBeNull();
    expect(screen.getByText('Requirements')).toBeTruthy();

    send();

    expect(await screen.findByText(RECEIVED)).toBeTruthy();
    const [first, second, ...more] = keys();
    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(more).toEqual([]);
  });
});

describe('an application that was refused', () => {
  it('can be appealed, and not sent again', async () => {
    await openPage('Rejected');
    expect(screen.getByText('Two of the guides copy another site.')).toBeTruthy();
    expect(screen.queryByText('Resubmit')).toBeNull();
    expect(screen.queryByText('Before you apply')).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Appeal this decision' }));
    fireEvent.changeText(screen.getByLabelText('Why are you appealing?'), 'I wrote both of those guides myself.');
    fireEvent.press(screen.getByRole('button', { name: 'Send your appeal' }));

    expect(await screen.findByText('Your appeal is being considered.')).toBeTruthy();
    expect(asked()).toEqual([`${APPLICATION}/appeal`]);
  });
});

describe('what an approval says of its end', () => {
  it('says when it ends, and does not say that it renews', async () => {
    await openPage('Approved');
    expect(screen.getByText('Approval ends')).toBeTruthy();
    expect(screen.queryByText(/renew/i)).toBeNull();
    expect(screen.getByText('Clear and useful guides.')).toBeTruthy();
  });

  it('says that the creator can apply again once it has, without the old praise as a refusal', async () => {
    await openPage('Expired');
    expect(screen.getByText('Your creator verification has ended. You can apply again.')).toBeTruthy();
    expect(screen.queryByText('What the reviewer said')).toBeNull();
  });
});

describe('a creator who cannot apply yet', () => {
  const check = () => fireEvent.press(screen.getByRole('button', { name: 'Check whether you can apply now' }));

  it('is told what the server says now, not what it said when the page was opened', async () => {
    await openPage('NotEligible');
    check();
    expect(await screen.findByText('You still have 1 requirement to complete.')).toBeTruthy();

    desk.setRequirements(CREATOR_REQUIREMENTS);
    check();
    expect(await screen.findByText('Ready to apply')).toBeTruthy();
    apply();
    expect(await screen.findByText(RECEIVED)).toBeTruthy();
  });

  it('is told when the server could not be asked', async () => {
    await openPage('NotEligible');
    mock.onGet(APPLICATION).networkError();
    check();
    expect(await screen.findByText('We could not check')).toBeTruthy();
    expect(screen.getByText('Not eligible yet')).toBeTruthy();
  });
});
