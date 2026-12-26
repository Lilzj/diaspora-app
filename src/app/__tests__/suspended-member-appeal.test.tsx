/**
 * An appeal against a suspension: its photos, 24 Dec 2026, and that it was sent at all, 26 Dec 2026.
 *
 * A suspended member has this one page, and could upload nothing, so an appeal was words alone. The page learns that the
 * server has an upload for appeals from the answer that renews the session, so that answer is the server's here too.
 *
 * And the page knew only of an appeal it had just sent. Once the app was closed it offered the empty form again, and the
 * member learned from a refusal, after writing it all once more, that theirs was still being looked at.
 *
 * Only the network is stubbed, and it keeps what the app sent.
 */
// First, to keep the stand-in `jest.setup.js` has for it. The router's test helper would put an
// empty module there, and no toast can be drawn with that.
import 'react-native-reanimated';
import type { QueryClient } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { authTransport } from '@/lib/api/auth-api';
import { apiClient } from '@/lib/transport/apiClient';
import { buildAuthenticationResult } from '@/mocks/auth-session';
import { __setSessionForTests, useAuthStore } from '@/store/auth';
import type { AppealStatus, SubmitAppealBody, WireAppeal } from '@/types/trust';
import { ME, newClient, refusal, resetSession, signIn, Surroundings } from './support/community-life';
import AccessGatewayScreen from '../access-gateway';

jest.unmock('expo-router');

// The phone's own part: its gallery, and what keeps a screen out of screenshots.
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => undefined),
  allowScreenCaptureAsync: jest.fn(async () => undefined),
}));

// The first render draws a whole screen through real hooks.
jest.setTimeout(60000);

const HOUR = 60 * 60 * 1000;
const REASON = 'I posted nothing that breaks the rules. Please look again at my account.';
const EARLIER = 'Somebody else had my phone that week, and I have changed my password.';
const EXPLANATION = 'The messages were sent from your own phone.';
const ADD = 'Photos (optional). Tap to add a photo';
const APPEAL = 'Appeal this suspension';
const UNKNOWN = 'We could not check whether you have appealed already';
/** Those that the server takes no second appeal beside. */
const OPEN: AppealStatus[] = ['Pending', 'UnderReview', 'Escalated'];

let queries: QueryClient;

const routes = {
  _layout: () => (
    <Surroundings queries={queries}>
      <Stack screenOptions={{ headerShown: false }} />
    </Surroundings>
  ),
  'access-gateway': AccessGatewayScreen,
};

let mock: MockAdapter;
let auth: MockAdapter;
let consoleError: jest.SpyInstance;
/** What this server lets a suspended member do. */
let permissions: string[];
/** What came with each photo it was sent for an appeal. The first of them is "photo 1" from then on. */
let photos: string[][];
/** The appeals it took. */
let appeals: SubmitAppealBody[];
/** Every appeal of the member's that it holds, the newest first, which is how it lists them. */
let held: WireAppeal[];
/** Its answer to a photo, to an appeal, and to the question which there are, while a test wants it to refuse. */
let refusesPhotos: [status: number, body: object] | null;
let refusesAppeals: [status: number, body: object] | null;
let refusesList: [status: number, body: object] | null;
/** What a photo, and the list, wait for before the server answers about them. */
let photoArrives: Promise<void>;
let listArrives: Promise<void>;

/** One of the member's appeals. Against the suspension, unless a test says otherwise. */
const appeal = (status: AppealStatus, over: Partial<WireAppeal> = {}): WireAppeal => ({
  appealId: `the ${status} appeal`,
  type: 'Suspension',
  targetId: ME,
  reason: EARLIER,
  status,
  // The server writes something into every appeal before anybody has looked at it.
  explanation: OPEN.includes(status) ? 'Our governance team is reviewing your appeal request.' : EXPLANATION,
  isCorrectionRequest: false,
  evidenceCount: 0,
  createdAt: '2025-12-21T09:00:00Z',
  resolvedAt: OPEN.includes(status) ? null : '2025-12-23T09:00:00Z',
  ...over,
});

beforeEach(() => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn({ fullName: 'Ama Owusu', accountState: 'Suspended' });
  __setSessionForTests({
    accessToken: 'first',
    refreshToken: 'refresh-first',
    accessTokenExpiresAt: Date.now() + HOUR,
    refreshTokenExpiresAt: Date.now() + 24 * HOUR,
    sessionId: 'session-1',
    userId: ME,
  });
  queries = newClient();
  permissions = ['trust:appeal:submit', 'media:upload:appeal'];
  photos = [];
  appeals = [];
  held = [];
  refusesPhotos = null;
  refusesAppeals = null;
  refusesList = null;
  photoArrives = Promise.resolve();
  listArrives = Promise.resolve();
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/letter.jpg', width: 1200, height: 900 }],
  });

  auth = new MockAdapter(authTransport);
  auth
    .onPost('/auth/refresh')
    .reply(() => [200, { data: buildAuthenticationResult({ userId: ME, accessState: 'Suspended', permissions }) }]);

  mock = new MockAdapter(apiClient);
  mock.onPost('/media/uploads/appeal').reply(async ({ data }) => {
    await photoArrives;
    if (refusesPhotos) return refusesPhotos;
    photos.push([...(data as FormData).keys()]);
    return [201, { data: { mediaId: `photo ${photos.length}`, status: 'ready', thumbnailUrl: null } }];
  });
  mock.onGet('/trust/appeals').reply(async () => {
    await listArrives;
    return refusesList ?? [200, { data: { items: held, totalCount: held.length, page: 1, pageSize: 20 } }];
  });
  mock.onPost('/trust/appeals').reply(({ data }) => {
    if (refusesAppeals) return refusesAppeals;
    const body = JSON.parse(data) as SubmitAppealBody;
    // As the server has it: one at a time about the same thing.
    if (held.some(({ status, targetId }) => OPEN.includes(status) && targetId === body.targetId)) {
      return [409, refusal('trust.appeal.already-open', 'There is already an open appeal for this decision.')];
    }
    appeals.push(body);
    const { type, targetId, reason, additionalDocuments } = body;
    const taken = appeal('Pending', {
      appealId: `appeal ${appeals.length}`,
      type,
      targetId,
      reason,
      evidenceCount: additionalDocuments?.length ?? 0,
    });
    held = [taken, ...held];
    return [201, { data: taken }];
  });
  // Every other upload, as it is for a suspended member, and whatever else the page asks for.
  mock.onPost(/^\/media\//).reply(403, refusal('Platform.Auth.Forbidden', 'Your account does not have access to this resource.'));
  mock.onAny().reply(404, {});
});

afterEach(() => {
  mock.restore();
  auth.restore();
  consoleError.mockRestore();
  __setSessionForTests(null);
  resetSession();
  jest.clearAllMocks();
});

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

/** Opens the page as the app does, and waits for what the server says about the account. */
async function openPage() {
  await renderRouter(routes, { initialUrl: '/access-gateway' });
  await waitFor(() => expect(useAuthStore.getState().access?.permissions).toEqual(permissions));
}

/** The same, and starts an appeal. */
async function openForm() {
  await openPage();
  await press(APPEAL);
}

/** Takes a photo from the phone's gallery. */
async function choosePhoto() {
  await press(ADD);
  await press('Choose from gallery');
}

/** The same, and waits until it is one of so many. */
async function addPhoto(nth: number) {
  await choosePhoto();
  await screen.findByRole('button', { name: `Remove photo ${nth}` });
}

const write = () => fireEvent.changeText(screen.getByLabelText('Why it is a mistake'), REASON);

it('sends an appeal with photos, each uploaded for an appeal and for nothing else', async () => {
  await openForm();
  write();
  await addPhoto(1);
  await addPhoto(2);
  await press('Remove photo 1');
  await press('Send appeal');

  expect(await screen.findByText('A person on the Diaspora team will review it.')).toBeTruthy();
  expect(appeals).toEqual([
    {
      type: 'Suspension',
      targetId: ME,
      reason: REASON,
      additionalDocuments: ['media:photo 2'],
      correctionRequest: false,
    },
  ]);
  // The file alone: what it is and who can see it is the server's to say.
  expect(photos).toEqual([['file'], ['file']]);
});

/** A phone may have the new app before the server is updated. There the upload is not known, and would be refused. */
it('is offered no photos by a server that would refuse them, and can still appeal', async () => {
  permissions = ['trust:appeal:submit'];
  await openForm();
  expect(screen.queryByRole('button', { name: ADD })).toBeNull();
  write();
  await press('Send appeal');

  expect(await screen.findByText('A person on the Diaspora team will review it.')).toBeTruthy();
  expect(appeals).toEqual([expect.objectContaining({ type: 'Suspension', additionalDocuments: [] })]);
});

it('waits for a photo that is still going up', async () => {
  let arrive = () => {};
  photoArrives = new Promise((resolve) => (arrive = resolve));
  await openForm();
  write();
  expect(screen.getByRole('button', { name: 'Send appeal' })).toBeEnabled();

  await choosePhoto();
  expect(await screen.findByRole('button', { name: /^Photos \(optional\), Uploading/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Send appeal' })).toBeDisabled();

  await act(async () => arrive());
  expect(await screen.findByRole('button', { name: 'Remove photo 1' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Send appeal' })).toBeEnabled();
});

it('says why a photo was refused, and lets the appeal go without it', async () => {
  const full =
    'You have added too many photos without sending an appeal. Send it with the ones you have, or try again in two days.';
  refusesPhotos = [429, refusal('media.upload.appeal-full', full)];
  await openForm();
  write();
  await choosePhoto();

  expect(await screen.findByText(full)).toBeTruthy();
  await press('Send appeal');
  expect(await screen.findByText('A person on the Diaspora team will review it.')).toBeTruthy();
  expect(appeals).toEqual([expect.objectContaining({ additionalDocuments: [] })]);
});

/** A photo that waited for two days is gone, for one. */
it('keeps what was written and added when the server refuses the appeal', async () => {
  const gone = 'We could not find one of the files you added. Please add it again.';
  refusesAppeals = [400, refusal('trust.document.not-found', gone)];
  await openForm();
  write();
  await addPhoto(1);
  await press('Send appeal');

  expect(await screen.findByText(gone)).toBeTruthy();
  expect(screen.getByLabelText('Why it is a mistake').props.value).toBe(REASON);
  expect(screen.getByRole('button', { name: 'Remove photo 1' })).toBeTruthy();
});

/** From another phone, while this page was open. */
it('says that nothing was sent when an appeal is open already, and shows that one', async () => {
  await openForm();
  write();
  await addPhoto(1);
  held = [appeal('Pending')];
  await press('Send appeal');

  expect(await screen.findByText('You already have an appeal open')).toBeTruthy();
  expect(screen.getByText(/What you added now was not sent\.$/)).toBeTruthy();
  expect(await screen.findByText(EARLIER)).toBeTruthy();
  expect(screen.queryByLabelText('Why it is a mistake')).toBeNull();
  expect(appeals).toEqual([]);
});

describe('whether the member has appealed already', () => {
  const offersToAppeal = () => screen.queryByRole('button', { name: APPEAL }) !== null;

  /** The app closed: what comes next has only the server to go by. */
  function closeTheApp() {
    screen.unmount();
    queries = newClient();
  }

  it('is known again after the app was closed', async () => {
    await openForm();
    write();
    await press('Send appeal');
    expect(await screen.findByText('It is waiting for a reviewer.')).toBeTruthy();
    expect(screen.getByText(REASON)).toBeTruthy();

    closeTheApp();
    await openPage();

    expect(await screen.findByText('It is waiting for a reviewer.')).toBeTruthy();
    expect(screen.getByText(REASON)).toBeTruthy();
    expect(offersToAppeal()).toBe(false);
  });

  it.each<[AppealStatus, string]>([
    ['Pending', 'Waiting'],
    ['UnderReview', 'Being looked at'],
    ['Escalated', 'Senior review'],
  ])('one that nobody has decided takes the place of the form: %s', async (status, word) => {
    held = [appeal(status)];
    await openPage();

    expect(await screen.findByText('Suspension appeal')).toBeTruthy();
    expect(screen.getByText(word)).toBeTruthy();
    expect(screen.getByText(EARLIER)).toBeTruthy();
    expect(offersToAppeal()).toBe(false);
    expect(screen.queryByText(/appeal below/)).toBeNull();
    expect(screen.queryByText('Your earlier appeal')).toBeNull();
  });

  it('one that was turned down is shown with its answer, and another can be sent', async () => {
    held = [appeal('Rejected')];
    await openPage();

    expect(await screen.findByText('Your earlier appeal')).toBeTruthy();
    expect(screen.getByLabelText(`Your appeal was not upheld. ${EXPLANATION}`)).toBeTruthy();
    expect(screen.getByText('Filed on 21 Dec 2025 · Answered on 23 Dec 2025')).toBeTruthy();
    expect(screen.getByText(/appeal below/)).toBeTruthy();

    await press(APPEAL);
    write();
    await press('Send appeal');
    expect(await screen.findByText(REASON)).toBeTruthy();
    expect(screen.queryByText(EARLIER)).toBeNull();
    expect(offersToAppeal()).toBe(false);
  });

  /** An upheld appeal ended its suspension, so whoever is suspended now is suspended again. */
  it.each<AppealStatus>(['Approved', 'Withdrawn'])('one that is %s says nothing about this suspension', async (status) => {
    held = [appeal(status)];
    await openPage();

    expect(await screen.findByRole('button', { name: APPEAL })).toBeTruthy();
    expect(screen.queryByText('Suspension appeal')).toBeNull();
  });

  it('one about something else is not taken for it', async () => {
    held = [appeal('Pending', { type: 'Content', targetId: 'a post' })];
    await openPage();

    expect(await screen.findByRole('button', { name: APPEAL })).toBeTruthy();
    expect(screen.queryByText(EARLIER)).toBeNull();
  });

  /** A hold on points is appealed under the member's own id too, and the server takes one at a time about that. */
  it('and one about something else that stops this one leaves what was written', async () => {
    held = [appeal('Pending', { type: 'RewardHold' })];
    await openForm();
    write();
    await press('Send appeal');

    expect(await screen.findByText('You already have an appeal open')).toBeTruthy();
    await waitFor(() => expect(mock.history.get.filter(({ url }) => url === '/trust/appeals')).toHaveLength(2));
    expect(screen.getByLabelText('Why it is a mistake').props.value).toBe(REASON);
  });

  it('the form is not offered before the server has answered', async () => {
    let arrive = () => {};
    listArrives = new Promise((resolve) => (arrive = resolve));
    held = [appeal('Pending')];
    await openPage();

    expect(screen.getByLabelText('Loading your appeals')).toBeTruthy();
    expect(offersToAppeal()).toBe(false);

    await act(async () => arrive());
    expect(await screen.findByText('Suspension appeal')).toBeTruthy();
    expect(offersToAppeal()).toBe(false);
  });

  it('not knowing is said, takes no way to appeal, and can be tried again', async () => {
    refusesList = [503, {}];
    held = [appeal('Pending')];
    await openPage();

    expect(await screen.findByText(UNKNOWN, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(/If you have, there is no need to send another\.$/)).toBeTruthy();
    expect(screen.getByRole('button', { name: APPEAL })).toBeEnabled();

    refusesList = null;
    await press('Try again');
    expect(await screen.findByText('Suspension appeal')).toBeTruthy();
    expect(screen.queryByText(UNKNOWN)).toBeNull();
    expect(offersToAppeal()).toBe(false);
  });

  it('one that was just sent is shown, although the list cannot be read after it', async () => {
    await openForm();
    write();
    refusesList = [503, {}];
    await press('Send appeal');

    expect(await screen.findByText('It is waiting for a reviewer.')).toBeTruthy();
    expect(screen.getByText(REASON)).toBeTruthy();
    // The read fails, and is tried once more.
    await waitFor(() => expect(mock.history.get.filter(({ url }) => url === '/trust/appeals')).toHaveLength(3), {
      timeout: 5000,
    });
    expect(screen.getByText(REASON)).toBeTruthy();
    expect(screen.queryByText(UNKNOWN)).toBeNull();
    expect(offersToAppeal()).toBe(false);
  });

  /** The server answers ten requests a minute of these, and this page asks about the checks as well. */
  it('is asked only for somebody who is suspended', async () => {
    signIn({ fullName: 'Ama Owusu', accountState: 'VerificationUnderReview' });
    auth
      .onPost('/auth/refresh')
      .reply(() => [200, { data: buildAuthenticationResult({ userId: ME, accessState: 'VerificationUnderReview', permissions }) }]);
    await openPage();

    expect(await screen.findByText('Verification under review')).toBeTruthy();
    await waitFor(() => expect(mock.history.get.map(({ url }) => url)).toContain('/trust/verifications'));
    expect(mock.history.get.map(({ url }) => url)).not.toContain('/trust/appeals');
  });
});
