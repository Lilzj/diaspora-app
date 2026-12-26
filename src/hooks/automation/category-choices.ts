// Automation hooks: what an automation can be asked for. ./index.ts is the overview of the whole module.

import { useCallback, useMemo } from 'react';
import { useQuery, type QueryKey } from '@tanstack/react-query';
import { communitySocialKeys, fetchPostCategories } from '@/lib/api/community-social-api';
import { fetchGuideCategories, guideKeys } from '@/lib/api/guides-api';
import { fetchAccommodationTypes, housingCatalogueKeys } from '@/lib/api/housing-listings-api';
import { fetchJobCategories } from '@/lib/api/job-postings-api';
import {
  askableCondition,
  categoryKindOf,
  templateWithChoices,
  type CategoryKind,
  type CategoryList,
} from '@/lib/automation/category-choices';
import { communityLifeCatalogueKeys, fetchCommunityLifeCatalogue } from '@/lib/domain/community-life-catalogue';
import type {
  AutomationConditionDefinition,
  AutomationTemplate,
  AutomationTrigger,
} from '@/types/automation';

const LIST_STALE_MS = 60 * 60 * 1000;

interface CategorySource {
  queryKey: QueryKey;
  read: () => Promise<unknown>;
  choicesIn: (answer: unknown) => CategoryList['choices'];
}

/** `choicesIn` is only ever given what `read` answered, under the same key. */
function source<T>(
  queryKey: QueryKey,
  read: () => Promise<T>,
  choicesIn: (answer: T) => CategoryList['choices']
): CategorySource {
  return { queryKey, read, choicesIn: (answer) => choicesIn(answer as T) };
}

const named = ({ key, name }: { key: string; name: string }) => ({ value: key, label: name });

/** Each under the key that the forms read it under, so that one answer does for both. */
const SOURCES: Record<CategoryKind, CategorySource> = {
  jobs: source(['jobs', 'categories'], fetchJobCategories, (kinds) => kinds.map(named)),
  housing: source(housingCatalogueKeys.accommodationTypes(), fetchAccommodationTypes, (kinds) => kinds.map(named)),
  events: source(
    communityLifeCatalogueKeys.catalogue(false),
    () => fetchCommunityLifeCatalogue(false),
    ({ eventCategories }) => eventCategories.map(named)
  ),
  guides: source(guideKeys.categories(), () => fetchGuideCategories(), ({ items }) =>
    items.filter(({ isActive }) => isActive).map(named)
  ),
  updates: source(communitySocialKeys.postCategories(), fetchPostCategories, (kinds) =>
    kinds.map(({ key, label }) => ({ value: key, label }))
  ),
};

/** The kinds of what this automation is about, as the server lists them. Null when there is no list of them. */
function useCategoryList(trigger: AutomationTrigger | null | undefined): CategoryList | null {
  const kind = categoryKindOf(trigger);
  const from = kind ? SOURCES[kind] : null;
  const { data, isError } = useQuery({
    queryKey: from?.queryKey ?? ['automation', 'no-categories'],
    queryFn: from?.read,
    staleTime: LIST_STALE_MS,
    enabled: from !== null,
  });

  return useMemo(
    () =>
      from
        ? {
            choices: data === undefined ? [] : from.choicesIn(data),
            // One that was read before is still good when reading it again fails.
            isUnavailable: isError && data === undefined,
          }
        : null,
    [from, data, isError]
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
