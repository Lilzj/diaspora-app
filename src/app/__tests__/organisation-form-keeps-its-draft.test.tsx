/**
 * The form that registers an organisation goes on with the draft it has saved — 25 Dec 2026.
 *
 * "Save draft" registered the organisation, forgot it and left the form open. Whoever went on was
 * refused at the end, "You already run an organization with that name.", and what they had filled
 * in since was lost with the form. Whoever changed the name in between got a second organisation.
 *
 * The real screen, hooks and API client, on a server that keeps what it is sent.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { openDraft, ORGANIZATION_DRAFT } from '@/lib/community/form-drafts';
import { apiClient } from '@/lib/transport/apiClient';
import CreateOrgScreen from '../community-life/org/create';
import { MY_ORGANISATIONS, refusal, renderScreen, resetSession, signIn } from './support/community-life';
import {
  ANSWER_LOST,
  finish,
  goTo,
  NEVER_ARRIVED,
  press,
  readAndClose,
  saveDraft,
  serveDrafts,
  type,
} from './support/drafts';

jest.mock('@/components/ImagePickerInput', () => jest.requireActual('./support/photo-field'));

// A form of six steps, on a screen that loads through real hooks.
jest.setTimeout(90000);

const NAME = 'Mauritians of Leeds';

let mock: MockAdapter;
let server: ReturnType<typeof serveDrafts>;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  server = serveDrafts(mock);
  mock.onAny().reply(404, {});
  // The form is for verified members, and files what they make under their country.
  signIn({ accountState: 'DiasporaVerified', residenceCountry: 'MU' });
});

afterEach(() => {
  mock.restore();
  resetSession();
  jest.clearAllMocks();
});

/** Fills in what the second step asks for, and stays on it. */
async function fillIn() {
  renderScreen(<CreateOrgScreen />);
  fireEvent.press(await screen.findByRole('button', { name: 'Continue' }, { timeout: 40000 }));
  type('Organization name', NAME);
  type('One-line summary', 'Lunches, lessons and lifts');
  type('Description', 'Started in 1998.');
}

/** The one organisation there is. Fails when there are two, or none. */
function theOnly() {
  expect(server.organisations).toHaveLength(1);
  return server.organisations[0];
}

describe('going on after "Save draft"', () => {
  it('finishes, and what was filled in since is in that draft', async () => {
    await fillIn();
    await saveDraft();

    goTo('Address line');
    type('Area / neighborhood', 'Harehills');
    type('Address line', '4 Roundhay Road');
    goTo('Email address');
    type('Email address', 'hello@example.org');
    fireEvent.changeText(screen.getByPlaceholderText('Facebook link'), 'https://facebook.com/leeds');
    while (!screen.queryByLabelText('What this organisation asks of a member')) press('Continue');
    type('What this organisation asks of a member', 'Come to one lunch first.');
    finish();

    expect(await screen.findByText('Organisation created')).toBeOnTheScreen();
    expect(theOnly()).toMatchObject({
      name: NAME,
      description: 'Started in 1998.',
      regionName: 'Harehills',
      contact: { email: 'hello@example.org' },
      socialLinks: { facebook: 'https://facebook.com/leeds' },
      membershipPolicy: 'RequestToJoin',
      membershipRequirements: 'Come to one lunch first.',
    });

    press('Open it');
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(`/community-life/org/${server.organisations[0].id}`)
    );
  });

  it('changes the name of the draft, and does not make a second organisation', async () => {
    await fillIn();
    await saveDraft();

    type('Organization name', 'Mauritians of Yorkshire');
    await saveDraft();

    expect(theOnly().name).toBe('Mauritians of Yorkshire');
  });

  it('empties what was emptied', async () => {
    await fillIn();
    type('Mission statement', 'Nobody eats alone.');
    await saveDraft();
    expect(theOnly().mission).toBe('Nobody eats alone.');

    type('Mission statement', '');
    await saveDraft();

    expect(theOnly()).not.toHaveProperty('mission');
  });

  it('sends nothing again when nothing was changed', async () => {
    await fillIn();
    await saveDraft();
    await saveDraft();

    expect(server.requests).toEqual(['POST organizations']);
  });

  it('puts new photos on it, and takes off the ones that were removed', async () => {
    await fillIn();
    type('Logo', 'logo-1');
    await saveDraft();
    expect(theOnly().photos).toEqual({ Logo: 'logo-1' });

    type('Logo', 'logo-2');
    type('Cover image', 'cover-1');
    await saveDraft();
    expect(theOnly().photos).toEqual({ Logo: 'logo-2', Cover: 'cover-1' });

    type('Cover image', '');
    await saveDraft();
    expect(theOnly().photos).toEqual({ Logo: 'logo-2' });
  });

  it('says what only this form can change, and offers its page', async () => {
    await fillIn();
    press('Save draft');

    expect(
      await screen.findByText(
        'Nobody else can see it yet. You can keep filling it in here. Its town, its area and what you ask of members can only be changed here, not on its page.'
      )
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Keep filling in' })).toBeOnTheScreen();

    press('Open it');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/community-life/org/${theOnly().id}`));
  });

  it('is still that draft after the last button, when whoever pressed it stays', async () => {
    await fillIn();
    goTo('Address line');
    type('Address line', '4 Roundhay Road');
    finish();
    await readAndClose('Organisation created');

    goTo('Area / neighborhood', 'Back');
    type('Area / neighborhood', 'Harehills');
    finish();
    await readAndClose('Organisation created');

    expect(theOnly().regionName).toBe('Harehills');
  });
});

describe('a press that does not save', () => {
  it('says why, and what was typed is there for the next one', async () => {
    await fillIn();
    await saveDraft();
    server.next('PATCH organizations/org-1', [
      400,
      refusal('community-life.contact.invalid', 'That is not a web address.'),
    ]);

    goTo('Address line');
    type('Address line', '4 Roundhay Road');
    goTo('Website');
    type('Website', 'leeds');
    finish();
    expect(await screen.findByText('That is not a web address.')).toBeOnTheScreen();
    await readAndClose('Not saved');

    goTo('Website', 'Back');
    expect(screen.getByLabelText('Website').props.value).toBe('leeds');
    type('Website', 'https://example.org');
    finish();

    await screen.findByText('Organisation created');
    expect(theOnly().contact).toEqual({ website: 'https://example.org' });
  });

  it('gives its own words when the server gave none', async () => {
    await fillIn();
    await saveDraft();
    server.next('PATCH organizations/org-1', [403, {}]);

    type('Mission statement', 'Nobody eats alone.');
    press('Save draft');

    expect(await screen.findByText('Not saved')).toBeOnTheScreen();
    expect(
      screen.getByText('Your latest changes could not all be saved. Your details are still here.')
    ).toBeOnTheScreen();
  });

  it('makes one organisation when the answer to the first press is lost', async () => {
    await fillIn();
    // The server keeps one space between the words of a name, so this is not what it answers with.
    type('Organization name', 'Mauritians  of Leeds');
    server.next('POST organizations', ANSWER_LOST);
    press('Save draft');
    expect(
      await screen.findByText('No answer came back. Check your connection and try again. It cannot be saved twice.')
    ).toBeOnTheScreen();
    await readAndClose('We cannot tell whether it was saved');

    type('Mission statement', 'Nobody eats alone.');
    await saveDraft();

    expect(theOnly()).toMatchObject({ name: NAME, mission: 'Nobody eats alone.' });
  });

  it('makes one when the first press never arrived', async () => {
    await fillIn();
    server.next('POST organizations', NEVER_ARRIVED);
    press('Save draft');
    await readAndClose('We cannot tell whether it was saved');

    await saveDraft();

    expect(theOnly().name).toBe(NAME);
  });

  it('still cannot tell when nobody can say whether the first press arrived', async () => {
    await fillIn();
    server.next('POST organizations', ANSWER_LOST);
    press('Save draft');
    await readAndClose('We cannot tell whether it was saved');

    server.next(`GET ${MY_ORGANISATIONS}`, NEVER_ARRIVED);
    press('Save draft');
    await readAndClose('We cannot tell whether it was saved');
    await saveDraft();

    expect(theOnly().name).toBe(NAME);
    expect(server.requests).toEqual(['POST organizations']);
  });

  it('leaves alone an organisation of that name which is not the draft', async () => {
    server.organisations.push({
      id: 'org-0',
      status: 'Published',
      name: NAME,
      summary: 'Lunches, lessons and lifts',
      description: 'The one everybody knows.',
    });
    await fillIn();
    server.next('POST organizations', ANSWER_LOST);
    press('Save draft');
    await readAndClose('We cannot tell whether it was saved');

    press('Save draft');

    expect(await screen.findByText('You already run an organization with that name.')).toBeOnTheScreen();
    expect(theOnly().description).toBe('The one everybody knows.');
  });

  it('makes a new draft once somebody knows that theirs was removed', async () => {
    await fillIn();
    type('Logo', 'logo-1');
    await saveDraft();
    server.organisations.length = 0;

    type('Mission statement', 'Nobody eats alone.');
    press('Save draft');
    expect(
      await screen.findByText(
        'Your details are still here, and the next save makes a new draft. Its photos went with it, so choose them again first.'
      )
    ).toBeOnTheScreen();
    await readAndClose('This draft has been removed');
    // The photo belongs to what was removed: on a new organisation only its owner would see it. So
    // it is not sent again, and not drawn as if it were.
    expect(screen.getByLabelText('Logo').props.value).toBe('');

    await saveDraft();
    expect(theOnly()).toMatchObject({ name: NAME, mission: 'Nobody eats alone.' });
    expect(theOnly()).not.toHaveProperty('photos');
  });
});

it('saves one press at a time', async () => {
  await fillIn();
  goTo('Address line');
  type('Address line', '4 Roundhay Road');
  while (!screen.queryByRole('button', { name: 'Publish' })) press('Continue');
  let arrive: (value?: unknown) => void = () => undefined;
  server.next('POST organizations', new Promise((resolve) => (arrive = resolve)));

  press('Save draft');

  await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled());
  arrive();
  await readAndClose('Draft saved');

  type('What this organisation asks of a member', 'Come to one lunch first.');
  server.next('PATCH organizations/org-1', new Promise((resolve) => (arrive = resolve)));
  press('Publish');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled());
  arrive();
  await readAndClose('Organisation created');
  expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
});

it('sends both coordinates of another town, though only one is new: the server refuses half a pair', async () => {
  const draft = openDraft(ORGANIZATION_DRAFT);
  const leeds = {
    name: NAME,
    summary: 'Lunches, lessons and lifts',
    organizationTypeKey: 'cultural-association',
    countryCode: 'GB',
    latitude: 53.8,
    longitude: -1.55,
  };
  await draft.save(leeds);

  await draft.save({ ...leeds, longitude: -1.75 });

  expect(JSON.parse(mock.history.patch[0].data)).toEqual({ latitude: 53.8, longitude: -1.75 });
});
