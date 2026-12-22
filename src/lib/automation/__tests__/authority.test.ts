/**
 * What the app says about whose authority an automation runs on — 22 Dec 2026.
 *
 * The automation screen answered every reason the platform gave for stopping one
 * with "Fix this and the automation will start working again." and a button to
 * connections. The platform has three reasons and none is about a connection:
 * whoever it runs as lost the permission, or it reached its end date or its
 * number of runs.
 *
 * The screens draw these words in `automation-switched-off.test.tsx`, and
 * `automation-stop-reason-drift.test.ts` holds them to the server's sentence.
 */
import { listAutomationsFor, resetAutomationState } from '@/mocks/automation-gap-data';
import {
  noAutomationAccess,
  type AutomationAccess,
  type AutomationDefinition,
  type AutomationOwnerKind,
} from '@/types/automation';
import { ACTION_CATALOG, actionDefinition } from '../actions';
import { belongsToAGroup, describeStop, runsUnderYouNote, whyItStopped } from '../authority';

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
