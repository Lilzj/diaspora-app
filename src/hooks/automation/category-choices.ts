// Automation hooks: what an alert for something new can be asked for. ./index.ts is the overview of the whole module.

import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchAccommodationTypes, housingCatalogueKeys } from '@/lib/api/housing-listings-api';
import { fetchJobCategories } from '@/lib/api/job-postings-api';
import {
  askableCondition,
  subjectOf,
  templateWithChoices,
  type CategoryList,
} from '@/lib/automation/category-choices';
import type {
  AutomationConditionDefinition,
  AutomationTemplate,
  AutomationTrigger,
} from '@/types/automation';

const LIST_STALE_MS = 60 * 60 * 1000;

/** The kinds of what this automation looks for, as the server lists them. Null when it looks for nothing listed. */
function useCategoryList(trigger: AutomationTrigger | null | undefined): CategoryList | null {
  const subject = subjectOf(trigger);

  // The job form's list, under the same key, so that one answer does for both.
  const jobs = useQuery({
    queryKey: ['jobs', 'categories'],
    queryFn: fetchJobCategories,
    staleTime: LIST_STALE_MS,
    enabled: subject === 'jobs',
  });
  const homes = useQuery({
    queryKey: housingCatalogueKeys.accommodationTypes(),
    queryFn: fetchAccommodationTypes,
    staleTime: LIST_STALE_MS,
    enabled: subject === 'housing',
  });

  const hasList = subject === 'jobs' || subject === 'housing';
  const kinds: readonly { key: string; name: string }[] | undefined = subject === 'housing' ? homes.data : jobs.data;
  const hasFailed = subject === 'housing' ? homes.isError : jobs.isError;

  return useMemo(
    () =>
      hasList
        ? {
            choices: (kinds ?? []).map(({ key, name }) => ({ value: key, label: name })),
            // One that was read before is still good when reading it again fails.
            isUnavailable: hasFailed && !kinds,
          }
        : null,
    [hasList, kinds, hasFailed]
  );
}

/** A ready-made automation, with the server's list where it asks what kind. */
export function useTemplateChoices(template: AutomationTemplate | undefined): AutomationTemplate | undefined {
  const list = useCategoryList(template?.trigger);

  return useMemo(
    () => (template && list ? templateWithChoices(template, list) : template),
    [template, list]
  );
}

/** Says of each condition how it is asked for with this trigger, or null when it cannot be. */
export function useAskableConditions(
  trigger: AutomationTrigger | null
): (definition: AutomationConditionDefinition | undefined) => AutomationConditionDefinition | null {
  const list = useCategoryList(trigger);

  return useCallback((definition) => askableCondition(definition, trigger, list), [trigger, list]);
}
