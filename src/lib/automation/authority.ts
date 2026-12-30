// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Whose authority an automation runs on (22 Dec 2026)
//
// The server checks somebody's role every time an automation runs. A member's
// own runs as them. A group has no role of its own, so a community's or an
// organisation's runs as whoever last turned it on: their role is checked, and
// its "Tell me" messages go to them (Lilzj/diaspora-backend#143).
//
// Four things follow for the screens:
//
//   - turning a group's automation on is taking it on, so whoever is about to
//     is told first (`runsUnderYouNote`);
//   - when that person loses the role the server switches it off, and it starts
//     again when somebody with the role turns it on (`describeStop`);
//   - whoever does not have the role is not offered a button the server would
//     refuse them (`nextStep`), nor invited to create one (`whyNotCreate`);
//   - they may still pause one, and could not undo it, so they are asked first
//     (`pauseWarning`).
//
// Who it runs as *now* is not said anywhere, because the API does not send it.
// ─────────────────────────────────────────────────────────────────────────────

import { allowedOwnerKinds, hasCapability } from './access';
import { actionDefinition } from './actions';
import { doesNothing } from './left-out';
import { setsReminders } from './reminder-time';
import { triggerDefinition, triggersForOwner } from './triggers';
import type {
  AutomationAccess,
  AutomationDefinition,
  AutomationOwnerKind,
  AutomationScope,
} from '@/types/automation';

/**
 * Whether a group owns it, rather than one member under any of their own roles.
 * The server's `AutomationDefinition.BelongsToAGroup`.
 */
export function belongsToAGroup(ownerKind: AutomationOwnerKind): boolean {
  return ownerKind === 'community' || ownerKind === 'organization' || ownerKind === 'platform';
}

/**
 * Whether a group's scope does not say which group: the member's own have not
 * been read, or they have none. Asked about it, the server answers about the
 * member alone, so it is not asked, and no screen may take silence for a no.
 */
export function isMissingItsGroup({ ownerKind, ownerId }: Pick<AutomationScope, 'ownerKind' | 'ownerId'>): boolean {
  return belongsToAGroup(ownerKind) && !ownerId;
}

/**
 * The one reason the server switches an automation off for: whoever it runs as
 * may no longer do what it does.
 *
 * It arrives as a sentence with no code beside it, and is stored with the
 * automation: the ones stopped before backend #143 say "Whoever set this up",
 * later ones "Whoever turned this on". What they may no longer do is left open,
 * because the answer is the same. `automation-stop-reason-drift.test.ts` reads
 * the server's own sentences and fails when this misses one.
 */
const LOST_PERMISSION = /^Whoever .+ no longer has permission to ./;

const lostPermission = (automation: Pick<AutomationDefinition, 'attentionReason'>) =>
  LOST_PERMISSION.test(automation.attentionReason ?? '');

/**
 * Why the server stopped an automation, in words for whoever is reading. Null
 * when it did not.
 *
 * The server's own sentence, except on a member's own automation: "whoever
 * turned this on" is the member reading it.
 */
export function whyItStopped(
  automation: Pick<AutomationDefinition, 'attentionReason' | 'scope'>
): string | null {
  return lostPermission(automation) && !belongsToAGroup(automation.scope.ownerKind)
    ? 'You do not have permission to run it at the moment.'
    : automation.attentionReason;
}

/**
 * Whether the server has said the reader may not turn this on: they are the one
 * who lost the role, or they help run the organisation without managing it.
 *
 * The two questions the server asks when somebody tries: may they own it here,
 * and do they hold every capability its trigger and its actions name. It asks
 * the same two before it tests one or saves a new one. False until the server
 * has answered, because not knowing is no reason to tell an administrator that
 * they cannot.
 */
function mayNotTurnOn(
  { scope, trigger, actions }: Pick<AutomationDefinition, 'scope' | 'trigger' | 'actions'>,
  access: AutomationAccess
): boolean {
  if (access.provenance !== 'server') return false;

  const parts = [triggerDefinition(trigger.key), ...actions.map((action) => actionDefinition(action.key))];
  return (
    !allowedOwnerKinds(access).includes(scope.ownerKind) ||
    parts.some((part) => !hasCapability(part?.requiredCapability ?? null, access))
  );
}

/** Who can set one up for a group, said to somebody who cannot. */
const SOMEBODY_ELSE_CAN = 'Somebody with the right role can set up a new one.';

/**
 * Why the reader cannot create an automation for this group, and who can. Null
 * when they can, and for a member's own.
 *
 * `canCreateForOrganization` says they may look after the organisation's
 * automations, which its organisers may. Creating one also takes what its trigger
 * asks for, and the server refuses even a draft without it. So this asks about
 * each trigger the group has, and speaks only when their role allows none.
 *
 * Null too until the server has answered about this group, which it cannot be
 * asked to do before there is one (`isMissingItsGroup`).
 */
export function whyNotCreate(scope: AutomationScope, access: AutomationAccess): string | null {
  if (!belongsToAGroup(scope.ownerKind) || isMissingItsGroup(scope)) return null;

  const triggers = triggersForOwner(scope.ownerKind);
  const allowsNone =
    triggers.length > 0 &&
    triggers.every(({ key }) => mayNotTurnOn({ scope, trigger: { key, parameters: {} }, actions: [] }, access));

  return allowsNone ? `Your role does not let you create automations here. ${SOMEBODY_ELSE_CAN}` : null;
}

/** A stopped automation, as its screen says it. */
export interface StopNotice {
  /** One short line. */
  title: string;
  /** Why, and what the reader can do about it. Null where the title says all there is. */
  detail: string | null;
  tone: 'warning' | 'info';
}

/**
 * Why the server stopped an automation and what to do about it, for its screen.
 *
 * Only the reason above gets a next step. Any other is said as the server wrote
 * it, with nothing added: this screen used to answer every reason with "Open
 * connections", and no reason the server sends is about a connection.
 */
export function describeStop(automation: AutomationDefinition, access: AutomationAccess): StopNotice | null {
  const why = whyItStopped(automation);
  if (!why) return null;

  if (!lostPermission(automation)) {
    // Finished is not a fault: it reached the end date or the number of runs it was given.
    return { title: why, detail: null, tone: automation.status === 'EXPIRED' ? 'info' : 'warning' };
  }

  const next = !belongsToAGroup(automation.scope.ownerKind)
    ? 'Once you do, turn it on again.'
    : mayNotTurnOn(automation, access)
      ? 'Somebody with the right role can turn it on again, and it will then run under them.'
      : 'To start it again, turn it on. It will then run under you.';

  return { title: 'This automation was switched off', detail: `${why} ${next}`, tone: 'warning' };
}

/**
 * What turning a group's automation on takes on, for beside the button that does
 * it. Null for a member's own, which runs as them whoever is reading.
 *
 * "Tell me" is the only action a group has that sends a message to one person,
 * and that person is whoever it runs as.
 */
export function runsUnderYouNote(
  ownerKind: AutomationOwnerKind,
  actions: readonly { key: string }[]
): string | null {
  if (!belongsToAGroup(ownerKind)) return null;

  const tellsYou = actions.some((action) => action.key === 'notify.self');
  return `If you turn this on, it will run under you. Your role is checked each time it runs${
    tellsYou ? ', and its “Tell me” messages come to you' : ''
  }.`;
}

/** What the bar at the bottom of an automation's screen offers this reader. */
export interface NextStep {
  /** Its main button. Null where the server would refuse every one of them. */
  button: 'pause' | 'turnOn' | 'setUpNew' | null;
  /** Whether "Test" is there beside it. */
  canTest: boolean;
  /** The line above them. Null where the buttons, or `describeStop`, say all there is. */
  note: string | null;
}

/**
 * The buttons that can work, for this automation and this reader.
 *
 * "Turn on" was there for everything that was not running (22 Dec 2026). The
 * server refuses it for a finished one whoever asks. It cannot copy one, and no
 * screen here changes one, so what is left is to set up a new one. The same goes
 * for one of which it leaves out every step. It refuses "Turn on" and "Test" to
 * somebody without the role.
 *
 * Anybody who can open the screen may pause it: the server asks no more of them.
 */
export function nextStep(automation: AutomationDefinition, access: AutomationAccess): NextStep {
  const { ownerKind } = automation.scope;
  const mayNot = mayNotTurnOn(automation, access);

  if (automation.status === 'ACTIVE') return { button: 'pause', canTest: !mayNot, note: null };

  if (automation.status === 'EXPIRED') {
    const instead = !mayNot
      ? 'You can set up a new one.'
      : belongsToAGroup(ownerKind)
        ? SOMEBODY_ELSE_CAN
        : 'You do not have permission to set up a new one at the moment.';

    return {
      button: mayNot ? null : 'setUpNew',
      canTest: !mayNot,
      note: `A finished automation cannot be turned on again. ${instead}`,
    };
  }

  if (!mayNot && doesNothing(automation)) {
    return { button: 'setUpNew', canTest: true, note: 'Turning this on would do nothing. You can set up a new one.' };
  }

  if (!mayNot) return { button: 'turnOn', canTest: true, note: runsUnderYouNote(ownerKind, automation.actions) };

  const why = belongsToAGroup(ownerKind)
    ? 'Your role does not let you turn this on. Somebody with the right role can.'
    : 'You do not have permission to turn this on at the moment.';

  // Switched off for this very reason: the notice has already said who can turn it on, and when.
  return { button: null, canTest: false, note: lostPermission(automation) ? null : why };
}

/**
 * What to say before pausing one, to somebody who could not undo it. Null for
 * everybody else, who pauses it with one tap.
 *
 * The server lets anybody who can open an automation pause it, and asks for the
 * role only to turn one on. So somebody who helps run an organisation could stop
 * what all of it relies on, and read only afterwards that they cannot put it
 * back (23 Dec 2026).
 *
 * Nobody else can turn a member's own on for them, so there it names nobody.
 *
 * And nobody can bring back the reminders it has set. The server cancels them
 * with it, and it sets the next one when the next thing happens.
 */
export function pauseWarning(automation: AutomationDefinition, access: AutomationAccess): string | null {
  const warnings: string[] = [];

  if (mayNotTurnOn(automation, access)) {
    warnings.push(
      belongsToAGroup(automation.scope.ownerKind)
        ? 'It will stop running, and your role does not let you turn it on again. Somebody with the right role will have to.'
        : 'It will stop running, and you do not have permission to turn it on again at the moment.'
    );
  }

  if (setsReminders(automation.actions)) {
    warnings.push('Any reminders it has set will be cancelled, and turning it on again does not bring them back.');
  }

  return warnings.length > 0 ? warnings.join(' ') : null;
}

/** What deleting one takes with it, and what it leaves. */
export function deleteWarning({ actions }: AutomationDefinition): string {
  const left = setsReminders(actions)
    ? 'Any reminders it has set will be cancelled. Anything else it has already done stays as it is.'
    : 'Anything it has already done stays as it is.';

  return `It will stop running and cannot be brought back. ${left}`;
}
