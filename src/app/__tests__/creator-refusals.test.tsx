/**
 * What a creator is told when the server refuses what they press, on the pages as they are drawn.
 *
 * Until 24 Dec 2026 every one of these was told in the words of the payment pages. "This has
 * already been handled" stood for a reward that costs more points than the person has, and a
 * suspended creator was offered a verification that "unlocks payments".
 *
 * The pages are the real ones, on the certified fixture. The refusals are ones the server sends:
 * `creator-refusals-drift.test.ts` holds them to its source.
 */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MockAdapter from 'axios-mock-adapter';
import { router, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import LessonScreen from '../creator/academy/lesson/[id]';
import ChallengeScreen from '../creator/challenges/[id]';
import GrantScreen from '../creator/grants/[id]';
import MilestonesScreen from '../creator/milestones';
import RewardsScreen from '../creator/rewards';
import SignupBonusScreen from '../creator/signup-bonus';
import VerificationScreen from '../creator/verification';
import { apiClient } from '@/lib/transport/apiClient';
import { MOCK_CHALLENGES, MOCK_GRANT_FORMS, MOCK_LESSONS, MOCK_SIGNUP_BONUS } from '@/mocks/creator-economy-data';
import { refuseCreator, type CREATOR_REFUSALS } from '@/mocks/creator-refusals';
import { creatorVerificationDesk } from '@/mocks/creator-verification';
import { setupCreatorCertifiedMocks } from '@/mocks/handlers/creator-certified';
import { platformProblem } from '@/mocks/platform-problem';
import { newClient, resetSession, signIn, Surroundings } from './support/community-life';

jest.setTimeout(30_000);

type Refusal = keyof typeof CREATOR_REFUSALS;

interface Press {
  page: React.ComponentType;
  /** The address the page is opened with. */
  params?: Record<string, string>;
  /** What the server holds, where the fixture holds something else. */
  held?: Record<string, unknown>;
  /** Everything it takes to ask the server, by the names a screen reader gives the controls. */
  press: () => Promise<void>;
  /** Where it asks. */
  route: string;
}

const tap = async (name: string) => fireEvent.press(await screen.findByLabelText(name));
const type = async (name: string, text: string) => fireEvent.changeText(await screen.findByLabelText(name), text);

const POINTS = { balance: 3240, lifetimeEarned: 4100, lifetimeConverted: 0, canConvert: false, resolvedAt: '2026-12-23T09:00:00Z' };
const GRANT_FORM = MOCK_GRANT_FORMS['grant-translation'];
const QUIZ = MOCK_LESSONS.find(({ lessonId }) => lessonId === 'lesson-craft-5')!.quiz!;

const openTheForm = async () => {
  await tap('Apply for Translation fund');
  for (const { label } of GRANT_FORM.fields) await type(label, 'French, from home.');
  for (const { text } of GRANT_FORM.declarations) await tap(`Accept: ${text}`);
};

const redeem: Press = {
  page: RewardsScreen,
  held: { '/financial/rewards/me': POINTS },
  press: () => tap('Redeem Feature a guide for 7 days'),
  route: '/rewards/redemptions',
};
const claimMilestone: Press = {
  page: MilestonesScreen,
  press: () => tap('Claim 500 points for Ten guides'),
  route: '/creators/me/milestones/milestone-ten-guides/claim',
};
const acceptBonus: Press = {
  page: SignupBonusScreen,
  held: { '/rewards/signup-bonus/me': { ...MOCK_SIGNUP_BONUS, state: 'Eligible', requirements: [] } },
  press: () => tap('Accept your welcome bonus of 250 points'),
  route: '/rewards/signup-bonus/acknowledge',
};
const joinChallenge: Press = {
  page: ChallengeScreen,
  params: { id: 'challenge-help-newcomers' },
  press: () => tap('Join Help five newcomers'),
  route: '/challenges/challenge-help-newcomers/join',
};
const claimChallenge: Press = {
  page: ChallengeScreen,
  params: { id: 'challenge-refer-three' },
  press: () => tap('Claim 600 points'),
  route: '/challenges/challenge-refer-three/claim',
};
const submitGrant: Press = {
  page: GrantScreen,
  params: { id: 'grant-translation' },
  held: { '/grants/applications/me': [] },
  press: async () => {
    await openTheForm();
    await tap('Submit your grant application');
  },
  route: '/grants/grant-translation/applications/submit',
};
const saveGrant: Press = {
  ...submitGrant,
  press: async () => {
    await openTheForm();
    await tap('Save this application as a draft');
  },
  route: '/grants/grant-translation/applications',
};
const withdrawGrant: Press = {
  ...submitGrant,
  held: undefined,
  press: async () => {
    await tap('Withdraw this application');
    await tap('Withdraw');
  },
  route: '/grants/applications/grant-application-1/withdraw',
};
const finishLesson: Press = {
  page: LessonScreen,
  params: { id: 'lesson-craft-4' },
  press: () => tap('Mark this lesson done and go to the next one'),
  route: '/academy/lessons/lesson-craft-4/complete',
};
const sendQuiz: Press = {
  page: LessonScreen,
  params: { id: 'lesson-craft-5' },
  press: async () => {
    for (const { options } of QUIZ.questions) await tap(options[0].label);
    await tap('Submit your answers');
  },
  route: `/academy/quizzes/${QUIZ.quizId}/submit`,
};
const sendAppeal: Press = {
  page: VerificationScreen,
  press: async () => {
    await tap('Appeal this decision');
    await type('Why are you appealing?', 'Both guides are my own work, written in 2024.');
    await tap('Send your appeal');
  },
  route: '/creators/me/verification/appeal',
};

let mock: MockAdapter;
let queries: ReturnType<typeof newClient>;

beforeEach(async () => {
  await AsyncStorage.clear();
  signIn({ accountState: 'DiasporaVerified' });
  mock = new MockAdapter(apiClient);
});

afterEach(() => {
  mock.restore();
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  resetSession();
});

/** That address, as a pattern: the fixture's own answer replaces one that is stubbed for the same words. */
const at = (route: string) => new RegExp(`^${route}$`);

/** Opens the page. An answer that a test stubs before this one comes first. */
function open({ page: Page, params = {}, held = {} }: Press) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  for (const [route, data] of Object.entries(held)) mock.onGet(at(route)).reply(200, { data });
  setupCreatorCertifiedMocks(mock, creatorVerificationDesk('Rejected'));
  mock.onAny().reply(404, {});
  queries = newClient();
  render(
    <Surroundings queries={queries}>
      <Page />
    </Surroundings>
  );
}

/** Presses it, and the server answers with this. */
async function pressAndGet(press: Press, answer: [number, unknown]) {
  mock.onPost(at(press.route)).reply(...answer);
  open(press);
  await press.press();
}

/** What the payment pages say of a refusal. None of it is true of a creator's. */
function expectNoWordsForPayments() {
  expect(screen.queryByText(/already been handled|payments/i)).toBeNull();
  expect(screen.queryByText('Start verification')).toBeNull();
}

describe('a creator who is refused is told what is wrong and what to do', () => {
  it.each<[string, Press, Refusal, string, string]>([
    [
      'a reward that costs more points than there are',
      redeem,
      'RewardInsufficientPoints',
      'You do not have enough points for this reward.',
      'No points were taken. "How to earn" shows what pays points.',
    ],
    [
      'a milestone that ran out',
      claimMilestone,
      'MilestoneExpired',
      'This milestone has expired, so it can no longer be claimed.',
      'Pull down to see which ones you can still claim.',
    ],
    [
      'a bonus that is not for this account',
      acceptBonus,
      'SignupBonusNotEligible',
      'This bonus is not available on your account.',
      'If you think this is wrong, support can look into it.',
    ],
    [
      'a challenge that has closed',
      joinChallenge,
      'ChallengeNotOpen',
      'This challenge is not open to join at the moment.',
      'Go back to see the ones that are.',
    ],
    [
      'a challenge that is not finished',
      claimChallenge,
      'ChallengeNotComplete',
      'This challenge is not complete yet.',
      'Go back and open it again to see what is left to do.',
    ],
    [
      'a grant that has closed',
      submitGrant,
      'GrantNotOpen',
      'This grant is not taking applications at the moment.',
      'Go back to see the ones that are.',
    ],
    [
      'an application that was never saved',
      submitGrant,
      'GrantApplicationNotFound',
      'We have no saved application from you for this grant.',
      'If you are applying now, press Save draft first, then Submit.',
    ],
    [
      'a draft that can no longer be changed',
      saveGrant,
      'GrantApplicationNotEditable',
      'This application can no longer be changed.',
      'Go back and open it again to see where it is now.',
    ],
    [
      'an application that has been decided since',
      withdrawGrant,
      'GrantApplicationInvalidTransition',
      'This application has moved on since you opened this page.',
      'Go back and open it again to see where it is now.',
    ],
    [
      'a lesson that has a quiz now',
      finishLesson,
      'LessonQuizRequired',
      'This lesson is finished by passing its quiz.',
      'Go back and open it again to take the quiz.',
    ],
    [
      'a quiz taken again too soon',
      sendQuiz,
      'QuizRetryNotAvailable',
      'You cannot take this quiz again yet.',
      'There is a short wait between tries. Read the lesson again, then send your answers.',
    ],
    [
      'an appeal that was made already',
      sendAppeal,
      'VerificationCannotAppeal',
      'There is nothing to appeal at the moment.',
      'Go back and open this page again to see where your application is now.',
    ],
  ])('%s', async (_what, press, refusal, wrong, next) => {
    await pressAndGet(press, refuseCreator(refusal));

    expect(await screen.findByText(wrong)).toBeTruthy();
    expect(screen.getByText(next)).toBeTruthy();
    expectNoWordsForPayments();
  });
});

describe('an account that may not do this', () => {
  it('is told it is suspended, and is not sent to be verified', async () => {
    await pressAndGet(claimMilestone, refuseCreator('CreatorSuspended'));

    expect(await screen.findByText('Your creator account is suspended, so this is paused.')).toBeTruthy();
    expectNoWordsForPayments();
  });

  it('is sent to the Trust Centre, which says why, when the server names no reason', async () => {
    await pressAndGet(finishLesson, platformProblem(403));

    expect(await screen.findByText('This is not available on your account at the moment.')).toBeTruthy();
    expectNoWordsForPayments();
    await tap('Open Trust Centre');
    expect(router.push).toHaveBeenCalledWith('/profile/trust-center');
  });
});

describe('what the app has no words for', () => {
  it('is said in general, and is not called handled', async () => {
    await pressAndGet(claimMilestone, platformProblem(409, 'That milestone is on holiday.', 'creator.milestone.on-holiday'));

    expect(await screen.findByText('This cannot be done at the moment.')).toBeTruthy();
    expectNoWordsForPayments();
  });

  it('does not promise that somebody is checking, when no answer came', async () => {
    mock.onPost(at(redeem.route)).networkError();
    open(redeem);
    await redeem.press();

    expect(await screen.findByText('No answer came back, so we cannot tell whether this went through.')).toBeTruthy();
    expect(screen.queryByText(/checking whether/)).toBeNull();
  });

  it('is not about payments when a page cannot be read', async () => {
    mock.onGet(at('/financial/rewards/me')).reply(...platformProblem(503));
    open({ ...redeem, held: {} });

    expect(await screen.findByText('This is briefly unavailable.')).toBeTruthy();
    expectNoWordsForPayments();
  });
});

describe('the refusal that is drawn', () => {
  it('goes once a later press has worked', async () => {
    await pressAndGet(submitGrant, refuseCreator('GrantApplicationNotFound'));
    expect(await screen.findByText('We have no saved application from you for this grant.')).toBeTruthy();

    await tap('Save this application as a draft');

    expect(await screen.findByText('Your draft is saved. You can come back to it.')).toBeTruthy();
    expect(screen.queryByText('We have no saved application from you for this grant.')).toBeNull();
  });

  it('is of the button that is drawn, not of the one before it', async () => {
    const { params } = joinChallenge;
    const challenge = MOCK_CHALLENGES.find(({ challengeId }) => challengeId === params?.id);
    const read = '/challenges/challenge-help-newcomers';
    mock.onGet(at(read)).replyOnce(200, { data: challenge });
    mock.onGet(at(read)).reply(200, { data: { ...challenge, state: 'Completed' } });
    mock.onPost(at(`${read}/claim`)).reply(...refuseCreator('ChallengeAlreadyClaimed'));
    await pressAndGet(joinChallenge, refuseCreator('ChallengeNotEligible'));
    expect(await screen.findByText('You cannot join this challenge at the moment.')).toBeTruthy();

    // They joined on another phone, did all of it, and come back to this page.
    await act(() => queries.refetchQueries());
    await tap('Claim 500 points');

    expect(await screen.findByText('You have already claimed this reward.')).toBeTruthy();
    expect(screen.queryByText('You cannot join this challenge at the moment.')).toBeNull();
  });
});
