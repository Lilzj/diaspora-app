/**
 * What the card on an automation's own page says of it — 23 Dec 2026.
 *
 * The card was written for the builder, where it answers "may you set this up?".
 * On a saved automation the same answers were about whoever was reading. One that
 * was running told somebody without the role that there were things to finish
 * before it could be switched on, and that there was nobody for it to reach. Until
 * the server had answered, it told its own administrator that they may not use it.
 *
 * These are the rules. `automation-switched-off.test.tsx` draws them on the page.
 */
import {
  noAutomationAccess,
  type AutomationAccess,
  type AutomationAudience,
  type AutomationDefinition,
  type AutomationOwnerKind,
  type AutomationSchedule,
  type AutomationStatus,
} from '@/types/automation';
import { AUTOMATION_GAPS } from '@/config/automation-gaps';
import { ACTION_CATALOG, actionDefinition } from '../actions';
import { CONDITION_CATALOG } from '../conditions';
import { buildPreview, type DependencyContext } from '../dependencies';
import { defaultSchedule } from '../schedule';
import { TRIGGER_CATALOG, triggerDefinition } from '../triggers';

const WILL_RUN = 'This will run whenever its trigger happens.';
const ONCE_ON = 'Once it is turned on, this will run whenever its trigger happens.';
const ONE_THING = 'There is one thing to finish before this can be switched on.';

const PRESENCE = 'Location while the app is open';
const PUSH = 'Push notifications';
const PUSH_IS_OFF = 'Push notifications is switched off';
const NOBODY = 'There is nobody for this to reach yet';
const SCHEDULE_IS_WRONG = 'The schedule needs fixing';

const OFF: AutomationStatus[] = ['DRAFT', 'PAUSED', 'DISABLED', 'NEEDS_ATTENTION'];

/** As the server sends one, with its own word on each part in `gapIds`. */
function automation(
  ownerKind: AutomationOwnerKind,
  status: AutomationStatus,
  over: Partial<AutomationDefinition> = {}
): AutomationDefinition {
  const group = ownerKind === 'community';
  return {
    status,
    scope: { ownerKind, ownerId: 'owner', ownerLabel: 'Mauritians in London', communityIds: group ? ['owner'] : [] },
    trigger: { key: group ? 'community.milestoneReached' : 'event.startingSoon', parameters: {} },
    conditions: [],
    actions: [{ id: 'a1', key: group ? 'notify.community' : 'notify.self', parameters: {} }],
    schedule: null,
    support: 'CONNECTED',
    gapIds: [],
    ...over,
  } as unknown as AutomationDefinition;
}

/** A community's that names its community as its owner and nowhere else. */
function unnamed(status: AutomationStatus): AutomationDefinition {
  const one = automation('community', status);
  return { ...one, scope: { ...one.scope, communityIds: [] } };
}

const answered = (granted: Partial<AutomationAccess> = {}): AutomationAccess => ({
  ...noAutomationAccess(),
  provenance: 'server',
  ...granted,
});

const ADMINISTRATOR = answered({
  canCreateForCommunity: true,
  canReachMembers: true,
  grantedCapabilities: ['automations.community'],
});
/** The server says no more than this to them: it reaches nobody through them, and gives no reason. */
const WITHOUT_THE_ROLE = answered();
const NOT_ANSWERED = null;

const READERS: [string, AutomationAccess | null][] = [
  ['its administrator', ADMINISTRATOR],
  ['somebody without the role', WITHOUT_THE_ROLE],
  ['anybody, while the server has not said what they may do', NOT_ANSWERED],
];

/** The page's card, with nothing answered but what is passed. */
function card(
  saved: AutomationDefinition,
  access: AutomationAccess | null = NOT_ANSWERED,
  answers: Partial<DependencyContext> = {}
) {
  return buildPreview(saved, {
    access,
    connectedIntegrations: [],
    pushEnabled: false,
    emailVerified: false,
    enabledChannels: ['InApp'],
    settingsRead: false,
    audience: null,
    isOffline: false,
    now: new Date('2026-12-23T10:00:00.000Z'),
    hasScheduler: false,
    saved,
    ...answers,
  });
}

const labels = ({ dependencies }: ReturnType<typeof card>) => dependencies.map(({ label }) => label);

/** What it is made of, which is all there is to list when nothing is wrong. */
const parts = ({ trigger, actions }: AutomationDefinition) => [
  triggerDefinition(trigger.key)?.label,
  ...actions.map(({ key }) => actionDefinition(key)?.label),
];

describe('one that is on', () => {
  const running = automation('community', 'ACTIVE');

  it.each(READERS)('says it will run and what it is made of, and no more, to %s', (_, access) => {
    for (const isOffline of [false, true]) {
      const said = card(running, access, { isOffline });

      expect(said.expectedBehaviour).toBe(WILL_RUN);
      expect(labels(said)).toEqual(parts(running));
      expect(said.support).toBe('CONNECTED');
      expect(said.gapIds).toEqual([]);
    }
  });

  it('says there is nobody for it to reach where the server says why', () => {
    const reachRefusal = 'This community is suspended, so nobody is notified.';
    const said = card(running, { ...ADMINISTRATOR, canReachMembers: false, reachRefusal });

    expect(said.dependencies).toContainEqual(expect.objectContaining({ label: NOBODY, detail: reachRefusal }));
    expect(said.expectedBehaviour).toBe(WILL_RUN);
  });

  // The builder always names it. The server takes one that does not, and goes by the owner.
  it('does not ask which community it acts in, where it was saved without naming it again', () => {
    expect(labels(card(unnamed('ACTIVE')))).toEqual(parts(running));
  });
});

describe('one that is off', () => {
  it.each(OFF)('says what it will do once it is turned on, when it is %s, whoever is reading', (status) => {
    const off = automation('community', status);

    for (const [, access] of READERS) {
      const said = card(off, access);
      expect(said.expectedBehaviour).toBe(ONCE_ON);
      expect(labels(said)).toEqual(parts(off));
    }
  });

  it.each([
    ['its administrator', ADMINISTRATOR],
    ['anybody, while the server has not said what they may do', NOT_ANSWERED],
  ])('says turning it on needs a connection, to %s', (_, access) => {
    const said = card(automation('community', 'PAUSED'), access, { isOffline: true });

    expect(said.expectedBehaviour).toBe(ONE_THING);
    expect(said.dependencies).toContainEqual(
      expect.objectContaining({ label: 'You are offline', detail: 'Turning this on needs a connection.' })
    );
  });

  it('does not say so to somebody who may not turn it on', () => {
    const paused = automation('community', 'PAUSED');
    const said = card(paused, WITHOUT_THE_ROLE, { isOffline: true });

    expect(said.expectedBehaviour).toBe(ONCE_ON);
    expect(labels(said)).toEqual(parts(paused));
  });

  it('says what a member’s own needs of their phone', () => {
    const arrival = automation('user', 'PAUSED', { trigger: { key: 'location.enteredArea', parameters: {} } });
    const location = card(arrival, NOT_ANSWERED, { arrivals: 'off' });
    expect(location.dependencies).toContainEqual(
      expect.objectContaining({ label: PRESENCE, state: 'missing', actionKey: 'presence.switchOn' })
    );
    expect(labels(card(arrival, NOT_ANSWERED, { arrivals: null }))).not.toContain(PRESENCE);

    const actions = [{ id: 'a1', key: 'notify.push', parameters: {} }];
    const push = card(automation('user', 'PAUSED', { actions }), NOT_ANSWERED, { settingsRead: true });
    expect(labels(push)).toEqual(expect.arrayContaining([PUSH, PUSH_IS_OFF]));
  });
});

describe('a finished one', () => {
  it.each(READERS)('says only what it did, to %s', (_, access) => {
    const said = card(automation('community', 'EXPIRED'), access, { isOffline: true });

    expect(said.expectedBehaviour).toBeNull();
    expect(said.dependencies).toEqual([]);
  });

  it('asks nothing of the member’s phone', () => {
    const arrival = automation('user', 'EXPIRED', { trigger: { key: 'location.enteredArea', parameters: {} } });

    expect(card(arrival, NOT_ANSWERED, { arrivals: 'off' }).dependencies).toEqual([]);
  });
});

describe('“Tell me”', () => {
  const explained = (saved: AutomationDefinition) =>
    card(saved).dependencies.find(({ label }) => label === 'Tell me')?.detail;

  // It goes to whoever the automation runs as, whom the server does not name.
  it.each<[AutomationStatus, string]>([
    ['ACTIVE', 'whoever turned this on'],
    ['PAUSED', 'whoever turns this on'],
  ])('is not the reader on a group’s automation: when it is %s, it is %s', (status, whom) => {
    const actions = [{ id: 'a1', key: 'notify.self', parameters: {} }];
    expect(explained(automation('community', status, { actions }))).toMatch(`Sends a notification to ${whom}.`);
  });

  it('is the reader on their own', () => {
    expect(explained(automation('user', 'ACTIVE'))).toMatch('Sends you a notification.');
  });
});

describe('an answer that has not come', () => {
  it('is not a setting switched off', () => {
    const actions = ['notify.push', 'notify.email', 'calendar.addEvent'].map((key) => ({ id: key, key, parameters: {} }));
    const running = automation('user', 'ACTIVE', { actions });

    expect(labels(card(running))).toEqual(parts(running));
  });

  it('is not a part Diaspora cannot run: the automation came with the server’s word on those', () => {
    const gapIds = ['community.milestoneReached'];
    expect(card(automation('community', 'ACTIVE', { gapIds })).support).toBe('BACKEND_GAP');

    // The catalogue knows more, where it has answered: the server counts a condition another
    // module answers as missing on the automation, and as there in its catalogue.
    const servedSupport = () => 'CONNECTED' as const;
    expect(card(automation('community', 'ACTIVE', { gapIds }), NOT_ANSWERED, { servedSupport }).support).toBe('CONNECTED');
  });
});

describe('who it reaches', () => {
  /** As the server sends it. It counts whoever a scope could reach, whatever is done there. */
  const FOLLOWERS: AutomationAudience = {
    kind: 'followers',
    estimatedRecipients: 340,
    provenance: 'server',
    description: 'About 340 people who follow you.',
    serverSideFilters: [],
  };
  const JUST_YOU: AutomationAudience = { ...FOLLOWERS, kind: 'self', estimatedRecipients: 1, description: 'Just you.' };

  const doing = (tellsOthers: boolean) =>
    ACTION_CATALOG.filter((action) => action.reachesOtherPeople === tellsOthers).map(({ key }) => key);

  /** Said alike on a saved one's page and in the builder. */
  function reached(key: string, audience: AutomationAudience | null) {
    const one = automation('creator', 'ACTIVE', { actions: [{ id: 'a1', key, parameters: {} }] });
    const page = card(one, NOT_ANSWERED, { audience }).audience;
    expect(card(one, NOT_ANSWERED, { audience, saved: undefined }).audience).toEqual(page);
    return page;
  }

  it.each(doing(true))('is not known until the server has said, where it does %s', (key) => {
    expect(reached(key, null)).toBeNull();
    // What it says of a member's own, where nobody has chosen whose this is.
    expect(reached(key, JUST_YOU)).toBeNull();
    expect(reached(key, FOLLOWERS)).toEqual(FOLLOWERS);
  });

  it.each(doing(false))('is whoever it runs as and nobody else, however many the server counts, where it does %s', (key) => {
    for (const audience of [null, JUST_YOU, FOLLOWERS]) expect(reached(key, audience)).toMatchObject({ kind: 'self' });
  });

  // The builder said "Diaspora cannot run this automatically yet" of one that runs, for want of the number.
  it.each([
    ['can run all of it', null, null],
    ['cannot run its trigger', 'trigger', 'communityTriggers'],
    ['cannot check its condition', 'condition', 'analyticsThresholds'],
    ['cannot do its action', 'action', 'automationNotificationDispatch'],
    ['cannot run its schedule', 'schedule', 'automationScheduler'],
  ])('changes nothing else the builder says, where Diaspora %s', (_, denied, gap) => {
    const draft = automation('community', 'DRAFT', {
      conditions: [{ id: 'c1', key: 'countAbove', operator: 'greaterThan', value: 100 }],
      schedule: defaultSchedule('daily'),
    });
    const asked = (audience: AutomationAudience | null) =>
      card(draft, ADMINISTRATOR, {
        audience,
        saved: undefined,
        servedSupport: (kind) => (kind === denied ? 'BACKEND_GAP' : 'CONNECTED'),
        hasScheduler: denied !== 'schedule',
      });

    const known = asked(FOLLOWERS);
    expect(known.gapIds).toEqual(gap ? [AUTOMATION_GAPS[gap].id] : []);
    for (const audience of [null, JUST_YOU]) expect(asked(audience)).toEqual({ ...known, audience: null });
  });
});

describe('a condition Diaspora cannot check', () => {
  // The server does nothing at one it cannot answer, on every run (`AutomationEngine`,
  // `CompleteAsSkipped`). This said that it would pass the condition over and go on.
  it('stops the automation, whether the server says that it cannot or has not answered', () => {
    const declared = CONDITION_CATALOG.filter(({ support }) => support === 'BACKEND_GAP');
    expect(declared.length).toBeGreaterThan(5);

    for (const { key, label } of declared) {
      const one = automation('user', 'PAUSED', {
        conditions: [{ id: 'c1', key, operator: 'equals', value: 'x' }],
        gapIds: [key],
      });
      const said = [
        card(one, NOT_ANSWERED, { saved: undefined }),
        card(one, NOT_ANSWERED, { saved: undefined, servedSupport: () => 'BACKEND_GAP' }),
        card(one),
      ];

      for (const { dependencies } of said) {
        expect(dependencies.find((entry) => entry.label === label)).toMatchObject({
          state: 'gap',
          detail: 'If Diaspora cannot check this, the automation does nothing.',
        });
      }
    }
  });
});

describe('a schedule', () => {
  const daily: AutomationSchedule = {
    frequency: 'daily',
    timezone: { mode: 'userSelected', ianaId: 'Europe/London', label: 'London time', isExact: true },
    hour: 8,
    minute: 0,
    daysOfWeek: [],
    dayOfMonth: null,
    startsAt: null,
    endsAt: null,
    maxExecutions: null,
    eventOffset: null,
    customDescription: null,
  };
  const over = { ...daily, endsAt: '2026-12-01T00:00:00.000Z' };

  it('is not one Diaspora cannot run, while the server has not said that it runs them', () => {
    const running = automation('user', 'ACTIVE', { schedule: daily });
    const said = card(running);

    expect(labels(said)).toEqual(parts(running));
    expect(said.scheduleSummary).toBeTruthy();
    expect(said.expectedBehaviour).toBe(WILL_RUN);
  });

  it('that is over is not one that will run, nor one waiting to be switched on', () => {
    const said = card(automation('user', 'ACTIVE', { schedule: over }));

    expect(said.expectedBehaviour).toBeNull();
    expect(said.dependencies).toContainEqual(
      expect.objectContaining({ label: SCHEDULE_IS_WRONG, detail: 'The end date has already passed, so this would never run.' })
    );
  });

  it('that is over still stands in the way of one that is off', () => {
    const said = card(automation('user', 'PAUSED', { schedule: over }));

    expect(said.expectedBehaviour).toBe(ONE_THING);
    expect(labels(said)).toContain(SCHEDULE_IS_WRONG);
  });
});

describe('the reader’s phone', () => {
  // A group's automation runs as somebody the server does not name, and these settings are the
  // reader's. Nothing in the card asks whose they are, because no part a group has needs any.
  it('has no part in a group’s automation', () => {
    const groups: AutomationOwnerKind[] = ['community', 'organization', 'platform'];
    const theirs = [...TRIGGER_CATALOG, ...ACTION_CATALOG].filter((part) =>
      part.allowedOwners.some((owner) => groups.includes(owner))
    );

    expect(theirs.length).toBeGreaterThan(8);
    expect(theirs.filter((part) => part.requiredIntegrations.length > 0)).toEqual([]);
    // And nobody can switch the inbox off.
    const channels = theirs.map((part) => ('notificationChannel' in part ? part.notificationChannel : null));
    expect(new Set(channels)).toEqual(new Set([null, 'InApp']));
  });
});

describe('the builder', () => {
  it('is still told what stands in the way of setting one up', () => {
    const asked = card(unnamed('DRAFT'), NOT_ANSWERED, { saved: undefined, isOffline: true });

    expect(asked.expectedBehaviour).toMatch(/^There are 4 things to finish/);
    expect(labels(asked)).toEqual(
      expect.arrayContaining([
        'You do not have permission to use this trigger',
        'You do not have permission to “Tell the community”',
        'Choose which community this acts in',
        'You are offline',
      ])
    );
  });
});
