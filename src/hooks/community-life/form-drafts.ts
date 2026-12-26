// Community Life hooks: the draft behind the form that registers an organisation, and behind the
// one that creates an event. ./index.ts is the overview of the whole module.

import { useState } from 'react';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { draftNotSaved, type NotSaved } from '@/lib/community/form-draft-words';
import { EVENT_DRAFT, openDraft, ORGANIZATION_DRAFT, type DraftKind } from '@/lib/community/form-drafts';
import { decideNow, readRolesAgain } from './shared';

function useFormDraft<Form extends object>(
  kind: DraftKind<Form>,
  readAgain?: (queryClient: QueryClient, id: string) => void
) {
  const queryClient = useQueryClient();
  const [draft] = useState(() => openDraft(kind));
  // For drawing. A press asks `draft` itself, which knows of a save that is not drawn yet.
  const [current, setCurrent] = useState(draft.current);

  const { mutateAsync: save } = useMutation({
    // Now or not at all: with no connection the form says so, and keeps what was typed.
    ...decideNow,
    mutationFn: draft.save,
    onSuccess: (id) => readAgain?.(queryClient, id),
    onSettled: () => setCurrent(draft.current()),
  });

  return {
    /** Makes the draft the first time, and changes it from then on. Answers which one it is. */
    save,
    /** Which draft it is. Null until something is saved. */
    id: current?.id ?? null,
    /** What it holds. */
    saved: current?.saved ?? null,
    /** What to say when `save` threw. See `draftNotSaved`. */
    whyNotSaved: (cause: unknown, hasPhotos: boolean, otherwise: NotSaved) =>
      draftNotSaved(cause, { isKept: draft.current() !== null, hasPhotos, otherwise }),
  };
}

/**
 * Registers an organisation, which makes somebody its owner. What they may do is read again, or a
 * form that had sent them there would go on saying that they need one.
 */
export const useOrganizationDraft = () => useFormDraft(ORGANIZATION_DRAFT, readRolesAgain);

export const useEventDraft = () => useFormDraft(EVENT_DRAFT);
