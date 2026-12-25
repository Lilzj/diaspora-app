/**
 * A refused check, and what the member can do about it — 23 Dec 2026.
 *
 * The notice about a refusal opens the Trust Centre, which did not say that anything had been refused. Its row led to
 * an empty form, and an appeal asked for the check's reference, which no screen has ever shown.
 *
 * The way from one screen to the next is Expo Router's own here, so a button leads where it leads in the app. Only the
 * network is stubbed, and what it holds changes when the app sends something.
 */
// First, to keep the stand-in `jest.setup.js` has for it. The router's test helper would put an
// empty module there, and no toast can be drawn with that.
import 'react-native-reanimated';
import type { QueryClient } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore } from '@/store/auth';
import type {
  SubmitAppealBody,
  VerificationStatus,
  VerificationType,
  WireAppeal,
  WireTrustTimelineEvent,
  WireVerification,
} from '@/types/trust';
import { ME, newClient, refusal, resetSession, signIn, Surroundings } from './support/community-life';
import AppealsScreen from '../profile/appeals';
import TrustCenterScreen from '../profile/trust-center';
import CountryVerificationScreen from '../verification/country';
import DiasporaVerificationWizard from '../verification/diaspora';
import IdentityVerificationScreen from '../verification/identity';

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

const TRUST_CENTRE = '/profile/trust-center';
const APPEALS = '/profile/appeals';

const REFUSED = 'Verification could not be approved';
const WORDS = 'The number on your document cannot be read.';
const REASON = 'The number can be read when the photo is opened in full.';

/** One check, as the server answers about it: `canAppeal` looks at the status and at nothing else. */
const check = (
  type: VerificationType,
  status: VerificationStatus,
  over: Partial<WireVerification> = {}
): WireVerification => {
  const isRefused = ['Rejected', 'Revoked', 'PartiallyApproved'].includes(status);
  return {
    verificationId: `the ${type} check`,
    userId: ME,
    type,
    status,
    submittedAt: '2026-12-18T10:00:00Z',
    reviewedAt: isRefused ? '2026-12-20T10:00:00Z' : null,
    rejectionReasonCode: isRefused ? 'ILLEGIBLE_DOCUMENT' : null,
    rejectionReasonDetails: isRefused ? WORDS : null,
    expertiseAreas: [],
    documentCount: 1,
    canAppeal: isRefused,
    ...over,
  };
};

let queries: QueryClient;

const routes = {
  _layout: () => (
    <Surroundings queries={queries}>
      <Stack screenOptions={{ headerShown: false }} />
    </Surroundings>
  ),
  'profile/trust-center': TrustCenterScreen,
  'profile/appeals': AppealsScreen,
  'verification/diaspora': DiasporaVerificationWizard,
  'verification/country': CountryVerificationScreen,
  'verification/identity': IdentityVerificationScreen,
};

let mock: MockAdapter;
let consoleError: jest.SpyInstance;
/** What the server holds. */
let checks: WireVerification[];
let appeals: WireAppeal[];
let journey: WireTrustTimelineEvent[];
/** The kind of each photo it was sent. The first of them is "photo 1" from then on. */
let photos: string[];
/** Its answer to a read of the checks, and to an appeal, while a test wants it to refuse. */
let cannotRead: boolean;
let refuses: [status: number, body: object] | null;
/** What a photo waits for before the server answers about it. */
let photoArrives: Promise<void>;

const page = <T,>(items: T[]) => ({ data: { items, totalCount: items.length, page: 1, pageSize: 20 } });

beforeEach(() => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn({ fullName: 'Ama Owusu', accountState: 'LimitedAccess', residenceCountry: 'GB' });
  queries = newClient();
  checks = [];
  appeals = [];
  journey = [];
  photos = [];
  cannotRead = false;
  refuses = null;
  photoArrives = Promise.resolve();
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/letter.jpg', width: 1200, height: 900 }],
  });

  mock = new MockAdapter(apiClient);
  // As the server does it: `type` narrows the list, so a form that asks for one kind sees only that one.
  mock.onGet('/trust/verifications').reply(({ params }) => {
    if (cannotRead) return [503, {}];
    const { type } = (params ?? {}) as { type?: string };
    return [200, page(checks.filter((held) => !type || held.type === type))];
  });
  mock.onGet('/trust/appeals').reply(() => [200, page(appeals)]);
  mock.onGet('/trust/timeline').reply(() => [200, page(journey)]);
  mock.onPost('/trust/appeals').reply(({ data }) => {
    if (refuses) return refuses;
    const { type, targetId, reason, additionalDocuments } = JSON.parse(data) as SubmitAppealBody;
    const createdAt = '2026-12-23T09:00:00Z';
    const appeal: WireAppeal = {
      appealId: 'the appeal',
      type,
      targetId,
      reason,
      status: 'Pending',
      isCorrectionRequest: false,
      evidenceCount: additionalDocuments?.length ?? 0,
      createdAt,
    };
    appeals = [appeal, ...appeals];
    checks = checks.map((held) =>
      held.verificationId === targetId ? { ...held, status: 'Appealed', canAppeal: false } : held
    );
    journey = [
      { eventId: 'the appeal', type: 'Appeal', label: 'Verification appeal filed', timestamp: createdAt, icon: '📄' },
      ...journey,
    ];
    return [201, { data: appeal }];
  });
  mock.onPost('/media/uploads/direct').reply(async ({ data }) => {
    await photoArrives;
    photos.push((data as FormData).get('kind') as string);
    return [201, { data: { mediaId: `photo ${photos.length}`, status: 'ready', thumbnailUrl: null } }];
  });
});

afterEach(() => {
  mock.restore();
  consoleError.mockRestore();
  resetSession();
  jest.clearAllMocks();
});

/** Opens the app at an address, with these checks on the server. Whatever else a screen asks for is not there. */
async function open(address: string, held: WireVerification[]) {
  checks = held;
  mock.onAny().reply(404, {});
  await renderRouter(routes, { initialUrl: address });
}

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

/** The appeals that reached the server, as they were sent. */
const sent = () => mock.history.post.filter(({ url }) => url === '/trust/appeals').map(({ data }) => JSON.parse(data));

/** On the appeals page: writes why, and sends it. */
async function appeal() {
  fireEvent.changeText(await screen.findByTestId('appeal-reason'), REASON);
  await press('Submit appeal');
}

async function openForm(held: WireVerification[]) {
  await open(APPEALS, held);
  await press('File new appeal');
}

describe('from the Trust Centre, which the notice about a refusal opens', () => {
  it('leads to a sent appeal about that check, and nobody types a reference', async () => {
    await open(TRUST_CENTRE, [check('Identity', 'Rejected')]);

    expect(await screen.findByText(REFUSED)).toBeTruthy();
    expect(screen.getByText(`Identity verification: ${WORDS}`)).toBeTruthy();
    await press('Appeal');

    // The form is about that check, and says so.
    expect(await screen.findByTestId('appeal-reason')).toBeTruthy();
    expect(screen).toHavePathname(APPEALS);
    expect(screen.getAllByText(`Identity verification: ${WORDS}`)).not.toEqual([]);
    expect(screen.queryByTestId('appeal-reference')).toBeNull();
    await appeal();

    expect(await screen.findByText('Appeal received')).toBeTruthy();
    expect(sent()).toEqual([
      { type: 'Verification', targetId: 'the Identity check', reason: REASON, additionalDocuments: [] },
    ]);
    await press('OK');

    // Back where it began. The check is with somebody again, and the journey says what was sent.
    act(() => router.back());
    expect(await screen.findByRole('button', { name: 'Identity verification: In review' })).toBeTruthy();
    expect(screen.queryByText(REFUSED)).toBeNull();
    fireEvent.press(screen.getByRole('tab', { name: 'Trust journey' }));
    expect(await screen.findByText('Verification appeal filed')).toBeTruthy();
    expect(screen.getByText(/^23 Dec/)).toBeTruthy();
  });

  it.each([
    ['Diaspora', 'Rejected', REFUSED, 'Diaspora verification', '/verification/diaspora'],
    ['Country', 'Revoked', 'A verification was withdrawn', 'Country residency', '/verification/country'],
    ['Identity', 'PartiallyApproved', 'Part of your verification was approved', 'Identity verification', '/verification/identity'],
  ] as const)('%s, %s: says why, and sends it again from a form that says the same', async (type, status, title, name, form) => {
    await open(TRUST_CENTRE, [check(type, status)]);

    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.getByText(`${name}: ${WORDS}`)).toBeTruthy();

    await press('Send it again');
    // On the form the reviewer's words stand alone: it is about one check.
    expect(await screen.findByText(WORDS)).toBeTruthy();
    expect(screen).toHavePathname(form);
  });

  it('offers an appeal only when the server would take one', async () => {
    await open(TRUST_CENTRE, [check('Identity', 'Rejected', { canAppeal: false })]);

    expect(await screen.findByRole('button', { name: 'Send it again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Appeal' })).toBeNull();
  });

  it('invents no reason when none was recorded', async () => {
    await open(TRUST_CENTRE, [check('Country', 'Rejected', { rejectionReasonDetails: null })]);

    expect(await screen.findByText('Country residency: No reason was recorded.')).toBeTruthy();
  });

  it('says nothing of a refusal once the check was sent again', async () => {
    await open(TRUST_CENTRE, [
      check('Identity', 'UnderReview', { verificationId: 'the new one', submittedAt: '2026-12-21T10:00:00Z' }),
      check('Identity', 'Rejected'),
    ]);

    expect(await screen.findByRole('button', { name: 'Identity verification: In review' })).toBeTruthy();
    expect(screen.queryByText(REFUSED)).toBeNull();
  });

  /** The rows offered to verify what may have been refused, or be with a reviewer. */
  it('says so when the checks cannot be read, and reads them again when asked', async () => {
    cannotRead = true;
    await open(TRUST_CENTRE, [check('Identity', 'Rejected')]);
    expect(await screen.findByText('We could not load your verifications')).toBeTruthy();

    cannotRead = false;
    // The notice's own. The trust profile is not there either, and has one further down.
    fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]);

    expect(await screen.findByText(REFUSED)).toBeTruthy();
    expect(screen.queryByText('We could not load your verifications')).toBeNull();
  });
});

/** The notice also says that a decision can be appealed "from Profile, Appeals". */
describe('from the appeals page itself', () => {
  it('is about the only check that was turned down', async () => {
    await openForm([check('Diaspora', 'Approved'), check('Country', 'Rejected')]);

    expect(await screen.findByText(`Country residency: ${WORDS}`)).toBeTruthy();
    await appeal();

    expect(await screen.findByText('Appeal received')).toBeTruthy();
    expect(sent()).toEqual([expect.objectContaining({ type: 'Verification', targetId: 'the Country check' })]);
  });

  /** A person may run several businesses, and each has its own check. Of their own, only the latest counts. */
  it('asks which one when there are several, and is about the one that was chosen', async () => {
    await openForm([
      check('Business', 'Rejected', { verificationId: 'the bakery', submittedAt: '2026-12-19T10:00:00Z' }),
      check('Business', 'Rejected', { verificationId: 'the salon', submittedAt: '2026-12-12T10:00:00Z' }),
      check('Identity', 'Approved', { verificationId: 'the new one', submittedAt: '2026-12-21T10:00:00Z' }),
      check('Identity', 'Rejected'),
    ]);

    const choices = await screen.findAllByRole('radio', { name: /verification · / });
    expect(choices.map((choice) => choice.props.accessibilityLabel)).toEqual([
      expect.stringMatching(/^Business verification · 19 Dec/),
      expect.stringMatching(/^Business verification · 12 Dec/),
    ]);
    // Until one is chosen, the form says what it waits for, and does not go.
    await appeal();
    expect(screen.getByText('Still needed: Which verification')).toBeTruthy();
    expect(sent()).toEqual([]);

    fireEvent.press(choices[1]);
    await appeal();

    expect(await screen.findByText('Appeal received')).toBeTruthy();
    expect(sent()).toEqual([expect.objectContaining({ type: 'Verification', targetId: 'the salon' })]);
  });

  it('says that there is nothing to appeal', async () => {
    await openForm([check('Diaspora', 'UnderReview')]);

    expect(await screen.findByText('You have no verification decision to appeal.')).toBeTruthy();
  });

  it('says so when the checks cannot be read, and reads them again when asked', async () => {
    cannotRead = true;
    await openForm([check('Identity', 'Rejected')]);
    expect(await screen.findByText('We could not load your verifications')).toBeTruthy();

    cannotRead = false;
    await press('Try again');

    expect(await screen.findByText(`Identity verification: ${WORDS}`)).toBeTruthy();
  });

  it('says in plain words that it is too late, and what can still be done', async () => {
    refuses = [409, refusal('trust.appeal.window-closed', 'The 90-day window to appeal this decision has closed.')];
    await openForm([check('Identity', 'Rejected')]);
    await screen.findByText(`Identity verification: ${WORDS}`);
    await appeal();

    const late =
      'The time to appeal this decision has passed. You can still send your documents again, from the Trust Centre.';
    expect(await screen.findByText('Appeal not filed')).toBeTruthy();
    expect(screen.getAllByText(late)).toHaveLength(2);
    // What the member wrote is still there.
    expect(screen.getByTestId('appeal-reason').props.value).toBe(REASON);
  });
});

describe('the photos of an appeal', () => {
  const ADD = 'Photos (optional). Tap to add a photo';

  /** Takes one from the phone's gallery. */
  async function choosePhoto() {
    await press(ADD);
    await press('Choose from gallery');
  }

  /** The same, and waits until it is one of so many. */
  async function addPhoto(nth: number) {
    await choosePhoto();
    await screen.findByRole('button', { name: `Remove photo ${nth}` });
  }

  it('go with it as private documents, except one that was taken out again', async () => {
    await openForm([check('Identity', 'Rejected')]);
    expect(preventScreenCaptureAsync).not.toHaveBeenCalled();

    await addPhoto(1);
    await addPhoto(2);
    expect(photos).toEqual(['verificationDocument', 'verificationDocument']);
    expect(screen.getByLabelText('Photo 2')).toBeTruthy();
    // They may show the same documents as the forms do, which nobody can take a screenshot of.
    expect(preventScreenCaptureAsync).toHaveBeenCalledWith('appeal-photos');

    await press('Remove photo 1');
    expect(screen.queryByRole('button', { name: 'Remove photo 2' })).toBeNull();
    await appeal();

    expect(await screen.findByText('Appeal received')).toBeTruthy();
    expect(sent()).toEqual([expect.objectContaining({ additionalDocuments: ['media:photo 2'] })]);
    expect(allowScreenCaptureAsync).toHaveBeenCalledWith('appeal-photos');
  });

  /** Since 24 Dec 2026. It is the one a suspended member may use too, and nothing but an appeal takes such a photo. */
  it('go up by the upload for appeals where the server has one', async () => {
    useAuthStore.setState({ access: { permissions: ['media:upload:appeal'] } as never });
    mock
      .onPost('/media/uploads/appeal')
      .reply(201, { data: { mediaId: 'photo for an appeal', status: 'ready', thumbnailUrl: null } });
    await openForm([check('Identity', 'Rejected')]);
    await addPhoto(1);
    await appeal();

    expect(await screen.findByText('Appeal received')).toBeTruthy();
    expect(sent()).toEqual([expect.objectContaining({ additionalDocuments: ['media:photo for an appeal'] })]);
    expect(photos).toEqual([]);
  });

  it('are waited for: an appeal cannot leave without one that is still going up', async () => {
    let arrive = () => {};
    photoArrives = new Promise((resolve) => (arrive = resolve));
    await openForm([check('Identity', 'Rejected')]);
    fireEvent.changeText(await screen.findByTestId('appeal-reason'), REASON);
    expect(screen.getByRole('button', { name: 'Submit appeal' })).toBeEnabled();

    await choosePhoto();
    expect(await screen.findByRole('button', { name: /^Photos \(optional\), Uploading/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Submit appeal' })).toBeDisabled();

    await act(async () => arrive());
    expect(await screen.findByRole('button', { name: 'Remove photo 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Submit appeal' })).toBeEnabled();
  });

  it('are ten at most', async () => {
    await openForm([check('Identity', 'Rejected')]);
    for (let nth = 1; nth <= 10; nth += 1) await addPhoto(nth);

    expect(screen.queryByRole('button', { name: ADD })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Photos (optional). An appeal takes at most 10 photos' })
    ).toBeDisabled();
  });

  it('are still there when the server refuses the appeal, with its reason', async () => {
    const reason = 'We could not find one of the files you added. Please add it again.';
    refuses = [400, refusal('trust.document.not-found', reason)];
    await openForm([check('Identity', 'Rejected')]);
    await addPhoto(1);
    await appeal();

    expect(await screen.findByText('Appeal not filed')).toBeTruthy();
    expect(screen.getAllByText(reason)).not.toEqual([]);
    expect(screen.getByRole('button', { name: 'Remove photo 1' })).toBeTruthy();
  });

  /** The owner's rule: an appeal may come later than the documents of the check are kept, and then has to bring them. */
  it.each([
    [29, false],
    [31, true],
  ])('%i days after the decision, asked for again: %s', async (days, areGone) => {
    const reviewedAt = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    await openForm([check('Identity', 'Rejected', { reviewedAt })]);
    await screen.findByText(`Identity verification: ${WORDS}`);

    expect(screen.queryAllByText('Add your documents again')).toHaveLength(areGone ? 1 : 0);
  });

  it('are kept for as long as the identity form says', async () => {
    await open('/verification/identity', []);

    expect(await screen.findByText(/Your files are deleted 30 days after the review finishes/)).toBeTruthy();
  });
});
