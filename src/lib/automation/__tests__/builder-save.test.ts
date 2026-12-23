/**
 * One automation, however often the builder is told to save it — 23 Dec 2026.
 *
 * A save can be lost on its way to the platform or on its way back, and the
 * phone cannot tell which. Rather than think of the cases, these try them all:
 * every way each request of two presses can end, in every order, with and
 * without a change in between, against a stand-in that keeps what it is sent.
 * `automation-stop-reason-drift.test.ts` holds the stand-in to the platform's source.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import MockAdapter from 'axios-mock-adapter';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import type { AutomationDraft } from '@/types/automation';
import { saveOnce, type UnconfirmedSave } from '../builder-save';
import { defaultSchedule } from '../schedule';
import { atTheLimit, standInPlatform, type Fate, type StandInPlatform } from './support/stand-in-platform';

const MEMBER_ID = '01a05770-33f2-7600-8000-0000000000f1';

const DAILY: AutomationDraft = {
  id: null,
  name: 'My automation',
  description: '',
  scope: {
    ownerKind: 'user',
    ownerId: MEMBER_ID,
    ownerLabel: 'You',
    communityIds: [],
    isCrossCommunity: false,
    countryCodes: [],
    neighbourhoodIds: [],
  },
  source: 'builder',
  templateId: null,
  trigger: { key: 'time.recurring', parameters: {} },
  conditions: [],
  actions: [{ id: 'a1-notify.self', key: 'notify.self', parameters: {} }],
  schedule: defaultSchedule('daily'),
};

/**
 * The same name, and nothing else in common. No edit would turn the first into
 * this one: the platform's cannot take a schedule away.
 */
const WHEN_A_JOB_PAYS: AutomationDraft = {
  ...DAILY,
  trigger: { key: 'savedSearch.newMatch', parameters: { subject: 'jobs' } },
  conditions: [{ id: 'c1-salaryAbove', key: 'salaryAbove', operator: 'greaterThan', value: 73250 }],
  schedule: null,
};

/** Neither comes from the automations themselves, so neither says what they hold. */
const TOO_MANY: Fate = [429, 'Platform.RateLimit.Exceeded'];
const NOT_NOW: Fate = [403, 'Platform.Auth.Forbidden'];

type Press = 'on' | 'as a draft' | 'changed';
const PRESSES: Record<Press, { draft: AutomationDraft; turnOn: boolean }> = {
  on: { draft: DAILY, turnOn: true },
  'as a draft': { draft: DAILY, turnOn: false },
  changed: { draft: WHEN_A_JOB_PAYS, turnOn: true },
};
const EVERY_PRESS = Object.keys(PRESSES) as Press[];

let mock: MockAdapter;
let platform: StandInPlatform;

beforeEach(startAgain);
afterEach(() => mock.restore());

/** A platform with nothing saved, and a phone with no keys. */
async function startAgain() {
  mock?.restore();
  mock = new MockAdapter(apiClient);
  platform = standInPlatform(mock);
  await AsyncStorage.clear();
}

const requests = () => mock.history.post.length + mock.history.delete.length;

/** One press of the button, once the app has a connection again. */
async function press(which: Press, earlier: UnconfirmedSave | null = null) {
  useConnectivityStore.getState().recordSuccess();
  const { draft, turnOn } = PRESSES[which];
  const attempt = await saveOnce(draft, turnOn, earlier);

  // Whatever became of it, there is never a second one, and the member is told the truth.
  expect(platform.saved.length).toBeLessThanOrEqual(1);
  if (attempt.saved) {
    expectOnly(which, attempt.saved.id);
  } else if (attempt.unconfirmed) {
    const { message } = attempt.problem;
    expect(message).toMatch(/^This may already be saved/);
    // If it is, it is as they are told.
    for (const { status, sent } of platform.saved) {
      expect(message.includes('and turned on')).toBe(status === 'ACTIVE');
      expect(message.includes('without your changes')).toBe(sent.trigger.key !== draft.trigger?.key);
    }
  } else {
    expect(attempt.problem.hint).toMatch(/^Nothing was saved\./);
    expect(platform.saved).toEqual([]);
  }
  return attempt;
}

/** The platform holds one automation: this one, as it was last pressed. */
function expectOnly(which: Press, id: string) {
  const { draft, turnOn } = PRESSES[which];
  expect(platform.saved).toMatchObject([
    {
      id,
      status: turnOn ? 'ACTIVE' : 'DRAFT',
      sent: { trigger: { key: draft.trigger?.key }, conditions: draft.conditions.map(({ key }) => ({ key })) },
    },
  ]);
  expect(platform.saved[0].sent.schedule === null).toBe(draft.schedule === null);
}

/**
 * Presses twice, with the requests ending as `fates` say, and then once more with
 * nothing in the way. Returns how many requests there were to go wrong.
 */
async function story([first, second, last]: Press[], fates: Fate[], limited: boolean): Promise<number> {
  await startAgain();
  platform.fates = [...fates];
  if (limited) platform.refuses = atTheLimit;

  let earlier: UnconfirmedSave | null = null;
  for (const which of [first, second]) {
    const attempt = await press(which, earlier);
    // The builder has closed.
    if (attempt.saved) return requests();
    earlier = attempt.unconfirmed;
  }

  const couldFail = requests();
  platform.refuses = () => null;
  expect((await press(last, earlier)).saved).not.toBeNull();
  // Settled, so the phone keeps nothing of it. A press that was turned away on the
  // way there leaves its key: a builder before this one may have saved under it.
  if (!fates.includes(TOO_MANY)) expect(await AsyncStorage.getAllKeys()).toEqual([]);
  return couldFail;
}

describe('every way two presses can go wrong, and then a third that does not', () => {
  const stories = EVERY_PRESS.flatMap((first) =>
    EVERY_PRESS.flatMap((second) => EVERY_PRESS.map((last): Press[] => [first, second, last]))
  );

  it.each([
    ['', false],
    [' at the limit of automations that can be on', true],
  ])('leaves the one automation that was last asked for%s', async (_where, limited) => {
    let told = 0;

    for (const presses of stories) {
      const left: Fate[][] = [[]];
      for (let fates = left.pop(); fates; fates = left.pop()) {
        const couldFail = await story(presses, fates, limited);
        told += 1;
        // Each request that was answered this time goes wrong the next, in every way it can.
        for (let request = fates.length; request < couldFail; request += 1) {
          const answered = Array<Fate>(request - fates.length).fill('answered');
          for (const fate of ['unsent', 'unconfirmed', TOO_MANY] as Fate[]) left.push([...fates, ...answered, fate]);
        }
      }
    }

    // Far fewer would mean that nothing was made to go wrong.
    expect(told).toBeGreaterThan(200);
  });
});

describe('a save whose answer never came', () => {
  it('is still known to the builder when the phone has forgotten its key', async () => {
    platform.fates = ['unconfirmed'];
    const { unconfirmed } = await press('on');
    // It keeps one for ten minutes.
    await AsyncStorage.clear();

    await press('on', unconfirmed);

    expect(platform.saved).toHaveLength(1);
  });

  it('is the same automation when the builder was left, and is opened again with nothing different', async () => {
    platform.fates = ['unconfirmed'];
    await press('on');

    // A new builder remembers nothing. The key is on the phone.
    await press('on');

    expect(platform.saved).toHaveLength(1);
  });

  it('is not the same as another automation with its trigger and its name', async () => {
    platform.fates = ['unconfirmed'];
    await press('on');
    useConnectivityStore.getState().recordSuccess();
    const evenings = { ...DAILY, schedule: { ...defaultSchedule('daily'), hour: 21 } };

    const { saved } = await saveOnce(evenings, true, null);

    // It used to be given the first one back, still at the first one's hour.
    expect(platform.saved.map(({ sent }) => (sent.schedule as { hour: number }).hour)).toEqual([
      defaultSchedule('daily').hour,
      21,
    ]);
    expect(saved?.id).toBe(platform.saved[1].id);
  });

  it('leaves nothing on the phone of what the automation says', async () => {
    platform.fates = ['unconfirmed'];
    await press('changed');

    const keys = await AsyncStorage.getAllKeys();
    const kept = JSON.stringify([keys, await Promise.all(keys.map((key) => AsyncStorage.getItem(key)))]);
    expect(kept).toContain('savedSearch.newMatch');
    expect(kept).not.toMatch(/73250|salaryAbove/);
  });
});

it('makes another when the same is saved again on purpose', async () => {
  await press('on');

  await saveOnce(DAILY, true, null);

  expect(platform.saved).toHaveLength(2);
});

it.each([
  ['too many requests', TOO_MANY],
  ['no permission to ask', NOT_NOW],
])('takes %s to say nothing about a save before it', async (_what, refusal) => {
  platform.fates = ['unconfirmed', refusal];
  const { unconfirmed } = await press('on');

  const second = await press('on', unconfirmed);

  expect(second.unconfirmed).toEqual(unconfirmed);
  expect(platform.saved).toHaveLength(1);
});

describe('what never leaves the phone', () => {
  it('is said not to have been sent, with no connection', async () => {
    useConnectivityStore.getState().recordNetworkFailure();

    const attempt = await saveOnce(DAILY, true, null);

    expect(attempt.problem?.message).toBe('Saving this needs a connection, and nothing was sent.');
    expect(attempt.unconfirmed).toBeNull();
    expect(requests()).toBe(0);
  });

  it('is said not to have been saved, when it is too long to send', async () => {
    useConnectivityStore.getState().recordSuccess();
    const long = { key: 'savedSearch.newMatch', parameters: { subject: 'x'.repeat(3000) } };

    const attempt = await saveOnce({ ...DAILY, trigger: long }, true, null);

    expect(attempt.problem?.hint).toMatch(/^Nothing was saved\./);
    expect(attempt.unconfirmed).toBeNull();
    expect(requests()).toBe(0);
  });
});
