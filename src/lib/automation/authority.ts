// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Whose authority an automation runs on (22 Dec 2026)
//
// The server checks somebody's role every time an automation runs. A member's
// own runs as them. A group has no role of its own, so a community's or an
// organisation's runs as whoever last turned it on: their role is checked, and
// its "Tell me" messages go to them (Lilzj/diaspora-backend#143).
//
// Two things follow for the screens, and both are words:
//
//   - turning a group's automation on is taking it on, so whoever is about to
//     is told first (`runsUnderYouNote`);
//   - when that person loses the role the server switches it off, and it starts
//     again when somebody with the role turns it on (`describeStop`).
//
// Who it runs as *now* is not said anywhere, because the API does not send it.
// ─────────────────────────────────────────────────────────────────────────────

import { allowedOwnerKinds, hasCapability } from './access';
import { actionDefinition } from './actions';
import { triggerDefinition } from './triggers';
import type { AutomationAccess, AutomationDefinition, AutomationOwnerKind } from '@/types/automation';

/**
 * Whether a group owns it, rather than one member under any of their own roles.
 * The server's `AutomationDefinition.BelongsToAGroup`.
 */
export function belongsToAGroup(ownerKind: AutomationOwnerKind): boolean {
  return ownerKind === 'community' || ownerKind === 'organization' || ownerKind === 'platform';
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
 * and do they hold every capability its trigger and its actions name. False
 * until the server has answered, because not knowing is no reason to tell an
 * administrator that they cannot.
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
