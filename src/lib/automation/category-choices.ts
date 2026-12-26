// ─────────────────────────────────────────────────────────────────────────────
// What an alert for something new can be asked for
//
// The server compares a category by its key, such as `skilled-trades`. The app
// asked for one in a text box that said "e.g. Software", which is no key, so an
// alert with an answer there would never have found anything (24 Dec 2026). The
// country box did the same until 11 Sep 2026.
//
// So a category is chosen from the server's list for the kind of thing the alert
// looks for, and is not asked for where there is no such list.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  AutomationConditionDefinition,
  AutomationTemplate,
  AutomationTrigger,
} from '@/types/automation';

export interface CategoryList {
  /** The key the server compares, and its name. Empty until the list is there. */
  choices: { value: string; label: string }[];
  isUnavailable: boolean;
}

/** What it looks for, such as `jobs`. Null for one that runs on what somebody's saved searches find. */
export function subjectOf(trigger: AutomationTrigger | null | undefined): string | null {
  const subject = trigger?.parameters.subject;
  return typeof subject === 'string' && subject !== '' ? subject : null;
}

/** A ready-made alert that asks for a category, with the ones there are. It is the only question that has a list. */
export function templateWithChoices(template: AutomationTemplate, list: CategoryList): AutomationTemplate {
  return {
    ...template,
    fields: template.fields.map((field) =>
      field.valueKind === 'category'
        ? {
            ...field,
            choices: [{ value: '', label: 'Any kind' }, ...list.choices],
            helpText: list.isUnavailable
              ? 'We could not load the other kinds just now, so you will hear about every kind.'
              : field.helpText,
          }
        : field
    ),
  };
}

/**
 * A condition as it can be asked for here. Null for one that nothing could ever meet: an alert with it would stay
 * silent for good, and say nothing about why.
 */
export function askableCondition(
  definition: AutomationConditionDefinition | undefined,
  trigger: AutomationTrigger | null,
  list: CategoryList | null
): AutomationConditionDefinition | null {
  if (!definition) return null;
  if (!trigger?.key.startsWith('savedSearch.')) return definition;
  // A job has a salary, and the server does not take that for a price.
  if (definition.valueKind === 'money') return subjectOf(trigger) === 'jobs' ? null : definition;
  if (definition.valueKind !== 'category') return definition;

  return list && list.choices.length > 0
    ? { ...definition, valueKind: 'choice', choices: list.choices }
    : null;
}

/** A category's key made readable: `skilled-trades` is "Skilled trades". */
export function categoryInWords(key: string): string {
  const words = key.trim().replace(/[-_]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
