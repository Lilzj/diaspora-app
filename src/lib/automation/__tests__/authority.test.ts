/**
 * What the app says about whose authority an automation runs on — 22 Dec 2026.
 *
 * The automation screen answered every reason the platform gave for stopping one
 * with "Fix this and the automation will start working again." and a button to
 * connections. The platform has three reasons and none is about a connection:
 * whoever it runs as lost the permission, or it reached its end date or its
 * number of runs.
 *
 * The screens draw these words in `automation-switched-off.test.tsx` and
 * `automation-not-your-role.test.tsx`, and `automation-stop-reason-drift.test.ts`
 * holds them to the server's sentence.
 */
import { listAutomationsFor, resetAutomationState } from '@/mocks/automation-gap-data';
import {
  noAutomationAccess,
  type AutomationAccess,
  type AutomationDefinition,
  type AutomationOwnerKind,
} from '@/types/automation';
import { ACTION_CATALOG, actionDefinition } from '../actions';
import {
  belongsToAGroup,
  deleteWarning,
  describeStop,
  isMissingItsGroup,
  nextStep,
  pauseWarning,
  runsUnderYouNote,
  whyItStopped,
  whyNotCreate,
} from '../authority';
import { triggerDefinition, triggersForOwner } from '../triggers';

const GROUPS: AutomationOwnerKind[] = ['community', 'organization', 'platform'];
const OWN: AutomationOwnerKind[] = ['user', 'creator', 'provider', 'employer', 'landlord', 'seller'];

/** The server's sentence, and the one it stored before Lilzj/diaspora-backend#143. */
const LOST = 'Whoever turned this on no longer has permission to run it.';
const LOST_BEFORE_143 = 'Whoever set this up no longer has permission to run it.';
const FINISHED = [
  'This automation reached the end date you set.',
  'This automation reached the maximum number of runs you set.',
];

const SWITCHED_OFF = 'This automation was switched off';

const PARTS: Partial<Record<AutomationOwnerKind, [trigger: string, action: string]>> = {
  community: ['community.memberJoined', 'notify.community'],
  organization: ['organization.memberJoined', 'notify.organization'],
};

function automation(
  ownerKind: AutomationOwnerKind,
  attentionReason: string | null,
  over: Partial<AutomationDefinition> = {}
): AutomationDefinition {
  const [trigger, action] = PARTS[ownerKind] ?? ['event.startingSoon', 'notify.self'];
  return {
    status: 'DISABLED',
    attentionReason,
    scope: { ownerKind, ownerId: 'owner', ownerLabel: 'Mauritians in London' },
    trigger: { key: trigger, parameters: {} },
    actions: [{ id: 'a1', key: action, parameters: {} }],
    ...over,
  } as AutomationDefinition;
}

const WITH_REMINDERS: Partial<AutomationDefinition> = {
  actions: ['notify.self', 'reminder.schedule'].map((key) => ({ id: key, key, parameters: {} })),
};

/** A capability set the server answered, granting what is passed and nothing more. */
const answered = (granted: Partial<AutomationAccess> = {}): AutomationAccess => ({
  ...noAutomationAccess(),
  provenance: 'server',
  ...granted,
});

const COMMUNITY_ADMIN = answered({ canCreateForCommunity: true, grantedCapabilities: ['automations.community'] });

describe('an automation the platform switched off', () => {
  it.each(GROUPS)('tells a %s’s administrator to turn it on, and that it will then run under them', (ownerKind) => {
    expect(describeStop(automation(ownerKind, LOST), noAutomationAccess())).toEqual({
      title: SWITCHED_OFF,
      detail: `${LOST} To start it again, turn it on. It will then run under you.`,
      tone: 'warning',
    });
  });

  it.each(OWN)('tells a member about their own as a %s, in words about them', (ownerKind) => {
    expect(describeStop(automation(ownerKind, LOST), noAutomationAccess())).toEqual({
      title: SWITCHED_OFF,
      detail: 'You do not have permission to run it at the moment. Once you do, turn it on again.',
      tone: 'warning',
    });
  });

  it('knows the sentence the server stored before backend #143', () => {
    expect(describeStop(automation('community', LOST_BEFORE_143), COMMUNITY_ADMIN)?.detail).toBe(
      `${LOST_BEFORE_143} To start it again, turn it on. It will then run under you.`
    );
    expect(whyItStopped(automation('user', LOST_BEFORE_143))).toBe('You do not have permission to run it at the moment.');
  });

  it('knows a lost permission by whatever it was to do: the answer is the same', () => {
    // What the server says today of a broadcast it refuses, run by run.
    const toNotify = 'Whoever turned this on no longer has permission to notify these members.';

    expect(describeStop(automation('community', toNotify), COMMUNITY_ADMIN)?.detail).toBe(
      `${toNotify} To start it again, turn it on. It will then run under you.`
    );
  });

  it('is nothing to describe while it has not been stopped', () => {
    expect(describeStop(automation('community', null), COMMUNITY_ADMIN)).toBeNull();
    expect(whyItStopped(automation('user', null))).toBeNull();
  });
});

describe('a group’s automation, read by somebody who may not turn it on', () => {
  const BY_ANOTHER = `${LOST} Somebody with the right role can turn it on again, and it will then run under them.`;
  const BY_YOU = `${LOST} To start it again, turn it on. It will then run under you.`;

  it.each([
    ['whoever lost the role: they may own nothing there', 'community', answered()],
    [
      'an organiser: they may own one there, and use none of what it is made of',
      'organization',
      answered({ canCreateForOrganization: true }),
    ],
  ] as const)('%s', (_who, ownerKind, access) => {
    expect(describeStop(automation(ownerKind, LOST), access)?.detail).toBe(BY_ANOTHER);
  });

  it('asks of the actions as well as of the trigger', () => {
    // A trigger that names no capability does not carry an action that does.
    const mixed = automation('organization', LOST, { trigger: { key: 'event.startingSoon', parameters: {} } });

    expect(describeStop(mixed, answered({ canCreateForOrganization: true }))?.detail).toBe(BY_ANOTHER);
  });

  it('is not said to an administrator', () => {
    const organizationAdmin = answered({
      canCreateForOrganization: true,
      grantedCapabilities: ['automations.organization'],
    });

    expect(describeStop(automation('community', LOST), COMMUNITY_ADMIN)?.detail).toBe(BY_YOU);
    expect(describeStop(automation('organization', LOST), organizationAdmin)?.detail).toBe(BY_YOU);
  });

  it('is not said while the server has not answered: that is not a refusal', () => {
    expect(describeStop(automation('community', LOST), noAutomationAccess())?.detail).toBe(BY_YOU);
  });

  it('does not refuse over a part this build does not know', () => {
    const newer = automation('community', LOST, {
      trigger: { key: 'community.somethingNewer', parameters: {} },
      actions: [{ id: 'a1', key: 'notify.somethingNewer', parameters: {} }],
    });

    expect(describeStop(newer, COMMUNITY_ADMIN)?.detail).toBe(BY_YOU);
  });
});

describe('any other reason', () => {
  it.each(FINISHED)('says a finished automation is finished, with nothing to put right: %s', (reason) => {
    for (const ownerKind of [...GROUPS, ...OWN]) {
      expect(describeStop(automation(ownerKind, reason, { status: 'EXPIRED' }), COMMUNITY_ADMIN)).toEqual({
        title: reason,
        detail: null,
        tone: 'info',
      });
    }
  });

  it('is said as the server wrote it, with no step this app made up', () => {
    const newer = 'The person who set this up has left Diaspora.';

    expect(describeStop(automation('community', newer), COMMUNITY_ADMIN)).toEqual({
      title: newer,
      detail: null,
      tone: 'warning',
    });
    expect(whyItStopped(automation('user', newer))).toBe(newer);
  });
});

describe('beside the button that turns one on', () => {
  it.each(GROUPS)('says a %s’s will run under whoever presses it, and who its messages go to', (ownerKind) => {
    expect(runsUnderYouNote(ownerKind, [{ key: 'notify.community' }, { key: 'notify.self' }])).toBe(
      'If you turn this on, it will run under you. Your role is checked each time it runs, and its “Tell me” messages come to you.'
    );
  });

  it('leaves the messages out when it sends none to one person', () => {
    expect(runsUnderYouNote('community', [{ key: 'notify.community' }])).toBe(
      'If you turn this on, it will run under you. Your role is checked each time it runs.'
    );
  });

  it.each(OWN)('says nothing on a member’s own, as a %s: it runs as them whoever is reading', (ownerKind) => {
    expect(belongsToAGroup(ownerKind)).toBe(false);
    expect(runsUnderYouNote(ownerKind, [{ key: 'notify.self' }])).toBeNull();
  });

  it('names the action as the picker does, and it is the only one a group has that sends to one person', () => {
    expect(runsUnderYouNote('community', [{ key: 'notify.self' }])).toContain(
      `“${actionDefinition('notify.self')?.label}”`
    );

    for (const ownerKind of ['community', 'organization'] as const) {
      const sentToOnePerson = ACTION_CATALOG.filter(
        (action) =>
          action.allowedOwners.includes(ownerKind) &&
          action.notificationCategoryKey !== null &&
          !action.reachesOtherPeople
      );
      expect(sentToOnePerson.map((action) => action.key)).toEqual(['notify.self']);
    }
  });
});

describe('the buttons that can work', () => {
  const NOT_RUNNING = ['DRAFT', 'PAUSED', 'DISABLED', 'NEEDS_ATTENTION'] as const;
  const MEMBER = answered({ canCreatePersonal: true });

  it.each(NOT_RUNNING)('turns one on when it is %s, and says a group’s will run under them', (status) => {
    const group = automation('community', null, { status });
    expect(nextStep(group, COMMUNITY_ADMIN)).toEqual({
      button: 'turnOn',
      canTest: true,
      note: runsUnderYouNote('community', group.actions),
    });
    expect(nextStep(automation('user', null, { status }), MEMBER)).toEqual({
      button: 'turnOn',
      canTest: true,
      note: null,
    });
  });

  it.each(NOT_RUNNING)('does not turn on one of which Diaspora does nothing, when it is %s', (status) => {
    const doing = (...keys: string[]) =>
      automation('user', null, { status, actions: keys.map((key) => ({ id: key, key, parameters: {} })) });

    for (const access of [MEMBER, noAutomationAccess()]) {
      expect(nextStep(doing('calendar.addEvent', 'item.save'), access)).toEqual({
        button: 'setUpNew',
        canTest: true,
        note: 'Turning this on would do nothing. You can set up a new one.',
      });
      // One step that it does is enough.
      expect(nextStep(doing('calendar.addEvent', 'notify.self'), access).button).toBe('turnOn');
      // This build cannot say of a trigger that it does not know whether it brings a date.
      const newer = { ...doing('reminder.schedule'), trigger: { key: 'event.somethingNewer', parameters: {} } };
      expect(nextStep(newer, access).button).toBe('turnOn');
    }
  });

  it.each([...GROUPS, ...OWN])('never turns a finished one on, as a %s’s, whoever is reading', (ownerKind) => {
    for (const access of [COMMUNITY_ADMIN, MEMBER, answered(), noAutomationAccess()]) {
      for (const reason of [...FINISHED, null]) {
        const step = nextStep(automation(ownerKind, reason, { status: 'EXPIRED' }), access);

        expect(step.button).not.toBe('turnOn');
        expect(step.note).toMatch(/^A finished automation cannot be turned on again\. ./);
      }
    }
  });

  it('sets up a new one instead, for whoever may', () => {
    const instead = {
      button: 'setUpNew',
      canTest: true,
      note: 'A finished automation cannot be turned on again. You can set up a new one.',
    };

    expect(nextStep(automation('user', FINISHED[0], { status: 'EXPIRED' }), MEMBER)).toEqual(instead);
    expect(nextStep(automation('community', FINISHED[0], { status: 'EXPIRED' }), COMMUNITY_ADMIN)).toEqual(instead);
  });

  it('says who can, or that they cannot, to somebody who may not', () => {
    expect(nextStep(automation('community', FINISHED[0], { status: 'EXPIRED' }), answered())).toEqual({
      button: null,
      canTest: false,
      note: 'A finished automation cannot be turned on again. Somebody with the right role can set up a new one.',
    });
    expect(nextStep(automation('creator', FINISHED[0], { status: 'EXPIRED' }), MEMBER)).toEqual({
      button: null,
      canTest: false,
      note: 'A finished automation cannot be turned on again. You do not have permission to set up a new one at the moment.',
    });
  });

  it.each(['DRAFT', 'PAUSED'] as const)('says why there is none, to somebody who may not turn on a %s one', (status) => {
    expect(nextStep(automation('organization', null, { status }), answered({ canCreateForOrganization: true }))).toEqual({
      button: null,
      canTest: false,
      note: 'Your role does not let you turn this on. Somebody with the right role can.',
    });
    expect(nextStep(automation('creator', null, { status }), MEMBER)).toEqual({
      button: null,
      canTest: false,
      note: 'You do not have permission to turn this on at the moment.',
    });
  });

  it('leaves that to the notice when it was switched off for it, and to nobody for any other reason', () => {
    const nothing = { button: null, canTest: false, note: null };
    const newer = 'The person who set this up has left Diaspora.';

    for (const status of ['DISABLED', 'PAUSED'] as const) {
      expect(nextStep(automation('community', LOST, { status }), answered())).toEqual(nothing);
      expect(nextStep(automation('creator', LOST, { status }), MEMBER)).toEqual(nothing);
      expect(nextStep(automation('community', newer, { status }), answered()).note).toMatch(/^Your role /);
    }
  });

  it('pauses a running one for whoever can open it, and tests it for whoever may', () => {
    const running = automation('community', null, { status: 'ACTIVE' });

    expect(nextStep(running, COMMUNITY_ADMIN)).toEqual({ button: 'pause', canTest: true, note: null });
    expect(nextStep(running, answered())).toEqual({ button: 'pause', canTest: false, note: null });
  });

  it('keeps every one of them until the server has answered: not knowing is not a no', () => {
    const unanswered = noAutomationAccess();

    expect(nextStep(automation('community', LOST), unanswered)).toMatchObject({ button: 'turnOn', canTest: true });
    expect(nextStep(automation('creator', null, { status: 'PAUSED' }), unanswered)).toMatchObject({
      button: 'turnOn',
      canTest: true,
    });
    expect(nextStep(automation('community', null, { status: 'EXPIRED' }), unanswered)).toMatchObject({
      button: 'setUpNew',
      canTest: true,
    });
  });
});

describe('before pausing a running one', () => {
  const BY_ANOTHER =
    'It will stop running, and your role does not let you turn it on again. Somebody with the right role will have to.';
  const NOT_NOW = 'It will stop running, and you do not have permission to turn it on again at the moment.';

  const ORGANISER = answered({ canCreateForOrganization: true, canManageOthersAutomations: true });
  const ORGANISATION_ADMIN = { ...ORGANISER, grantedCapabilities: ['automations.organization'] };
  /** Recognised, and not verified, or no longer. */
  const CREATOR = answered({ canCreatePersonal: true, canCreateForBusiness: true, canCreateForCreator: true });
  const VERIFIED_CREATOR = { ...CREATOR, grantedCapabilities: ['automations.creator'] };

  const running = (ownerKind: AutomationOwnerKind, over: Partial<AutomationDefinition> = {}) =>
    automation(ownerKind, null, { status: 'ACTIVE', ...over });
  /** What the server leaves on when a creator's verification ends, and refuses one step of. */
  const forFollowers = running('creator', { actions: [{ id: 'a1', key: 'notify.followers', parameters: {} }] });

  it.each([
    ['an organiser, who may look after them and turn none on', 'organization', ORGANISER],
    ['whoever made it, and has lost the role since', 'community', answered()],
  ] as const)('tells %s that somebody with the right role will have to turn it on again', (_who, ownerKind, access) => {
    expect(pauseWarning(running(ownerKind), access)).toBe(BY_ANOTHER);
  });

  it('tells a creator that they cannot turn their own on again now, and points to nobody', () => {
    expect(pauseWarning(forFollowers, CREATOR)).toBe(NOT_NOW);
    // Suspended: for now they may own none.
    expect(pauseWarning(running('creator'), answered({ canCreatePersonal: true }))).toBe(NOT_NOW);
  });

  it('says nothing to whoever can turn it on again', () => {
    expect(pauseWarning(running('community'), COMMUNITY_ADMIN)).toBeNull();
    expect(pauseWarning(running('organization'), ORGANISATION_ADMIN)).toBeNull();
    expect(pauseWarning(forFollowers, VERIFIED_CREATOR)).toBeNull();
    for (const ownerKind of OWN) expect(pauseWarning(running(ownerKind), CREATOR)).toBeNull();
  });

  it('says nothing until the server has answered: not knowing is not a no', () => {
    for (const ownerKind of [...GROUPS, ...OWN]) {
      expect(pauseWarning(running(ownerKind), noAutomationAccess())).toBeNull();
    }
  });

  it('is for exactly those who would then find no way to turn it on', () => {
    const readers = [noAutomationAccess(), answered(), COMMUNITY_ADMIN, ORGANISER, ORGANISATION_ADMIN, CREATOR, VERIFIED_CREATOR];
    const one = [...GROUPS, ...OWN].map((ownerKind) => running(ownerKind)).concat(forFollowers);

    const seen = one.flatMap((entry) =>
      readers.map((access) => ({
        isWarned: pauseWarning(entry, access) !== null,
        canTurnOn: nextStep({ ...entry, status: 'PAUSED' }, access).button === 'turnOn',
      }))
    );

    for (const { isWarned, canTurnOn } of seen) expect(isWarned).toBe(!canTurnOn);
    // Both kinds of reader are among them.
    expect(new Set(seen.map(({ isWarned }) => isWarned))).toEqual(new Set([true, false]));
  });

  it('says that the reminders go with one that sets them, whoever pauses it', () => {
    const CANCELLED =
      'Any reminders it has set will be cancelled, and turning it on again does not bring them back.';

    expect(pauseWarning(running('user', WITH_REMINDERS), CREATOR)).toBe(CANCELLED);
    // It is so whatever the server says of their role.
    expect(pauseWarning(running('user', WITH_REMINDERS), noAutomationAccess())).toBe(CANCELLED);
    expect(pauseWarning(running('creator', WITH_REMINDERS), answered({ canCreatePersonal: true }))).toBe(
      `${NOT_NOW} ${CANCELLED}`
    );
  });
});

it('says before deleting one what goes with it, and what stays', () => {
  expect(deleteWarning(automation('user', null))).toBe(
    'It will stop running and cannot be brought back. Anything it has already done stays as it is.'
  );
  expect(deleteWarning(automation('user', null, WITH_REMINDERS))).toBe(
    'It will stop running and cannot be brought back. Any reminders it has set will be cancelled. Anything else it has already done stays as it is.'
  );
});

describe('creating one for a group', () => {
  const NOT_YOUR_ROLE =
    'Your role does not let you create automations here. Somebody with the right role can set up a new one.';
  /** May look after the ones it has, and holds nothing that its triggers ask for. */
  const ORGANISER = answered({ canCreateForOrganization: true, canManageOthersAutomations: true });

  const asked = (ownerKind: AutomationOwnerKind, access: AutomationAccess, ownerId = 'owner') =>
    whyNotCreate({ ...automation(ownerKind, null).scope, ownerId }, access);

  afterEach(() => jest.restoreAllMocks());

  it('is for somebody else, when their role allows none of its triggers', () => {
    expect(asked('organization', ORGANISER)).toBe(NOT_YOUR_ROLE);
    expect(asked('community', answered())).toBe(NOT_YOUR_ROLE);
  });

  it('is for its administrators', () => {
    expect(asked('organization', { ...ORGANISER, grantedCapabilities: ['automations.organization'] })).toBeNull();
    expect(asked('community', COMMUNITY_ADMIN)).toBeNull();
  });

  it('goes by what its own triggers ask for, and not by a role held elsewhere', () => {
    const elsewhere = ['automations.community', 'automations.creator', 'automations.seller'];
    expect(asked('organization', { ...ORGANISER, grantedCapabilities: elsewhere })).toBe(NOT_YOUR_ROLE);

    // One trigger that asked for nothing would be one an organiser could use.
    const trigger = triggerDefinition('organization.memberJoined');
    if (!trigger) throw new Error('The organisation has lost the trigger this test loosens.');
    jest.replaceProperty(trigger, 'requiredCapability', null);
    expect(asked('organization', ORGANISER)).toBeNull();
  });

  it('is not refused until the server has answered about this group', () => {
    expect(asked('organization', noAutomationAccess())).toBeNull();
    // It was asked about no organisation, so this is about the member alone.
    expect(asked('organization', answered({ canCreatePersonal: true }), '')).toBeNull();
  });

  it('needs a group first: with no id there is none to ask the server about', () => {
    expect(GROUPS.filter((ownerKind) => isMissingItsGroup({ ownerKind, ownerId: '' }))).toEqual(GROUPS);
    expect(GROUPS.filter((ownerKind) => isMissingItsGroup({ ownerKind, ownerId: 'owner' }))).toEqual([]);
    expect(OWN.filter((ownerKind) => isMissingItsGroup({ ownerKind, ownerId: '' }))).toEqual([]);
  });

  it('does not blame a role for a group this build has no trigger for', () => {
    expect(triggersForOwner('platform')).toEqual([]);
    expect(asked('platform', answered())).toBeNull();
  });

  it.each(OWN)('is never a matter of a role for their own, as a %s', (ownerKind) => {
    expect(asked(ownerKind, answered())).toBeNull();
  });
});

describe('the development data', () => {
  beforeEach(() => resetAutomationState());

  it('stops an automation only for a reason the server has', () => {
    // It once said a calendar connection needed setting up again. No server sends
    // that, and it was the only thing "Open connections" ever answered.
    const stopped = [...GROUPS, ...OWN]
      .flatMap((ownerKind) => listAutomationsFor(ownerKind, null, null, null))
      .filter((entry) => entry.attentionReason !== null);

    // One for each side of the difference: a group's, and a member's own.
    expect(new Set(stopped.map((entry) => belongsToAGroup(entry.scope.ownerKind)))).toEqual(new Set([true, false]));
    for (const entry of stopped) {
      expect([LOST, ...FINISHED]).toContain(entry.attentionReason);
      expect(entry.status).toBe(entry.attentionReason === LOST ? 'DISABLED' : 'EXPIRED');
    }
  });
});
