/**
 * The photos of an appeal against a suspension — 24 Dec 2026.
 *
 * A suspended member has this one page, and could upload nothing, so an appeal was words alone. The page learns that the
 * server has an upload for appeals from the answer that renews the session, so that answer is the server's here too.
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
import type { SubmitAppealBody } from '@/types/trust';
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
const ADD = 'Photos (optional). Tap to add a photo';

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
/** Its answer to a photo, and to an appeal, while a test wants it to refuse. */
let refusesPhotos: [status: number, body: object] | null;
let refusesAppeals: [status: number, body: object] | null;
/** What a photo waits for before the server answers about it. */
let photoArrives: Promise<void>;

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
  refusesPhotos = null;
  refusesAppeals = null;
  photoArrives = Promise.resolve();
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
  mock.onPost('/trust/appeals').reply(({ data }) => {
    if (refusesAppeals) return refusesAppeals;
    appeals.push(JSON.parse(data) as SubmitAppealBody);
    return [201, { data: { appealId: 'the appeal', status: 'Pending', createdAt: '2026-12-24T09:00:00Z' } }];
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

/** Opens the page as the app does, waits for what the server says about the account, and starts an appeal. */
async function openForm() {
  await renderRouter(routes, { initialUrl: '/access-gateway' });
  await waitFor(() => expect(useAuthStore.getState().access?.permissions).toEqual(permissions));
  await press('Appeal this suspension');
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

/** The page then says "Appeal sent", which is true of the first one only. */
it('says that nothing was sent when an appeal is open already', async () => {
  refusesAppeals = [409, refusal('trust.appeal.already-open', 'There is already an open appeal for this decision.')];
  await openForm();
  write();
  await addPhoto(1);
  await press('Send appeal');

  expect(await screen.findByText('You already have an appeal open')).toBeTruthy();
  expect(screen.getByText(/What you added now was not sent\.$/)).toBeTruthy();
  expect(screen.getByText('Appeal sent')).toBeTruthy();
});
