/**
 * The steps that a run leaves out — 27 Dec 2026.
 *
 * Every run skipped them, and the builder offered them like any other. No trigger offers one now. Some automations have
 * one already and go on doing their other steps, so their page, their row in the list, their test and their buttons go
 * by this.
 *
 * It does not wait for the server's word. Until the server is released that says the same, it calls them available, and
 * of a reminder without a date it never says so.
 */
import { actionDefinition } from './actions';
import { triggerDefinition } from './triggers';
import type { AutomationDefinition, AutomationDraft, AutomationSupportStatus } from '@/types/automation';

/** Why a run leaves the step out, in a sentence. Null where Diaspora does it. */
export function whyLeftOut(key: string, triggerKey: string | undefined): string | null {
  // It counts back from a date, and is offered wherever the trigger brings one.
  const isWithoutADate =
    key === 'reminder.schedule' && triggerDefinition(triggerKey ?? '')?.supportedActions.includes(key) === false;

  return isWithoutADate
    ? 'There is no date ahead to remind you of, so this is left out.'
    : (actionDefinition(key)?.leftOut ?? null);
}

/** Whether that is all of them, so that turning it on would do nothing. */
export function doesNothing({ trigger, actions }: Pick<AutomationDraft | AutomationDefinition, 'trigger' | 'actions'>): boolean {
  return actions.length > 0 && actions.every(({ key }) => whyLeftOut(key, trigger?.key) !== null);
}

/** What comes of a saved automation, for its row in the list. Its page asks more than this: `buildPreview`. */
export function supportOf(automation: AutomationDefinition): AutomationSupportStatus {
  if (doesNothing(automation)) return 'BACKEND_GAP';

  const isAllDone = automation.actions.every(({ key }) => whyLeftOut(key, automation.trigger.key) === null);
  return automation.support === 'CONNECTED' && !isAllDone ? 'PARTIAL' : automation.support;
}
