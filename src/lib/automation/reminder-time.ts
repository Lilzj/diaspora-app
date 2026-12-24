/**
 * "Remind me before it starts", and the one question it needs: how long before.
 *
 * It is asked once, wherever the reminder came from. A template asks at the top of the builder, and one that the
 * member ticked is asked about under "Then".
 */
import type { AutomationAction, AutomationDraft, AutomationTemplate, AutomationTemplateField } from '@/types/automation';
import { REMINDER_OFFSETS, describeOffset } from './schedule';
import { runsADayBefore } from './triggers';

const REMINDER = 'reminder.schedule';
const A_DAY = 24 * 60;

/** What a reminder is set to until the member says otherwise. The server takes the same when it is told nothing. */
export const AN_HOUR_BEFORE = { offsetMinutes: '60' };

/** Whether an automation, or a step to be added to one, sets reminders. */
export function setsReminders(actions: readonly Pick<AutomationAction, 'key'>[]): boolean {
  return actions.some((action) => action.key === REMINDER);
}

/** "Remind me 3 hours before it starts": the step in the words of what was chosen. Null for any other step. */
export function describeReminder({ key, parameters }: Pick<AutomationAction, 'key' | 'parameters'>): string | null {
  if (key !== REMINDER) return null;

  const minutesBefore = Number(parameters.offsetMinutes ?? AN_HOUR_BEFORE.offsetMinutes);
  const when = describeOffset({ minutesBefore, anchor: 'start' });
  return `Remind me ${when.charAt(0).toLowerCase()}${when.slice(1)}`;
}

/** Whether a reminder that long before can still come when the trigger runs, and is not one they get anyway. */
function isWorthOffering(minutes: number, triggerKey: string): boolean {
  if (triggerKey === 'event.rsvpConfirmed') return minutes !== A_DAY;
  return minutes < A_DAY || !runsADayBefore(triggerKey);
}

export function reminderQuestion(actionId: string, triggerKey: string): AutomationTemplateField {
  return {
    key: 'offsetMinutes',
    label: 'How long before do you want the reminder?',
    target: 'action',
    targetId: actionId,
    valueKind: 'choice',
    required: true,
    defaultValue: AN_HOUR_BEFORE.offsetMinutes,
    helpText:
      triggerKey === 'event.rsvpConfirmed'
        ? 'Diaspora already reminds you a day before, so that is not a choice here. If you answer later than the time you choose, you get no reminder from this.'
        : null,
    choices: REMINDER_OFFSETS.filter(({ minutes }) => isWorthOffering(minutes, triggerKey)).map(
      ({ minutes, label }) => ({ value: String(minutes), label })
    ),
  };
}

/**
 * What the builder has to ask: the template's own questions at the top, and under "Then" about each reminder that
 * the template does not ask about.
 *
 * A member can take a template's step out and tick it again. It is another step then, and the template's question
 * about it would change nothing.
 */
export function questionsFor(
  draft: AutomationDraft,
  template: AutomationTemplate | undefined
): { first: AutomationTemplateField[]; then: AutomationTemplateField[] } {
  const has = (field: AutomationTemplateField) => draft.actions.some((action) => action.id === field.targetId);
  const first = (template?.fields ?? []).filter((field) => field.target !== 'action' || has(field));

  const then = draft.actions
    .filter((action) => setsReminders([action]) && !first.some((field) => field.targetId === action.id))
    .map((action) => reminderQuestion(action.id, draft.trigger?.key ?? ''));

  return { first, then };
}
