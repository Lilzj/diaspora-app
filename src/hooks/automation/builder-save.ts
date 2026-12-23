// Automation hooks: saving from the builder. ./index.ts is the overview of the whole module.

import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSwitchPresenceOn } from '@/hooks/presence';
import { ARRIVAL_TRIGGER_KEY } from '@/lib/automation/arrival-presence';
import { saveOnce, type SaveProblem, type UnconfirmedSave } from '@/lib/automation/builder-save';
import { trackAutomationCreated, trackAutomationEvent } from '@/lib/automation/events';
import { automationKeys } from '@/lib/automation/query-keys';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import type { AutomationDefinition, AutomationDraft } from '@/types/automation';
import { useMemberId } from './shared';

/**
 * Saves what is in the builder, and makes one automation however often it is
 * asked to. `lib/automation/builder-save.ts` says how.
 *
 * Not a mutation. React Query holds one that is made with no connection and
 * sends it when there is one again: long after the member was told that nothing
 * was sent, and perhaps after they gave up.
 */
export function useBuilderSave(): {
  /** The automation once it is saved. Otherwise null, and `problem` says why. */
  save: (draft: AutomationDraft, turnOn: boolean) => Promise<AutomationDefinition | null>;
  isSaving: boolean;
  problem: SaveProblem | null;
  isOffline: boolean;
} {
  const queryClient = useQueryClient();
  const userId = useMemberId();
  const switchPresenceOn = useSwitchPresenceOn();
  const isOffline = useConnectivityStore((state) => !state.isOnline);

  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  // `isSaving` reaches the button at the next render, and a second tap can come before it.
  const isBusy = useRef(false);
  const unconfirmed = useRef<UnconfirmedSave | null>(null);

  const save = useCallback(
    async (draft: AutomationDraft, turnOn: boolean): Promise<AutomationDefinition | null> => {
      if (isBusy.current) return null;
      isBusy.current = true;
      setIsSaving(true);
      setProblem(null);

      const attempt = await saveOnce(draft, turnOn, unconfirmed.current);
      unconfirmed.current = attempt.unconfirmed;
      // Without a confirmation too: it may be in their list all the same.
      void queryClient.invalidateQueries({ queryKey: automationKeys.all(userId) });

      if (!attempt.saved) {
        setProblem(attempt.problem);
        setIsSaving(false);
        isBusy.current = false;
        return null;
      }

      // Busy from here on: its page is about to take the builder's place.
      const { saved } = attempt;
      const triggerKey = draft.trigger?.key ?? 'unknown';
      trackAutomationCreated({
        triggerKey,
        ownerKind: draft.scope.ownerKind,
        domain: 'notifications',
        conditionCount: draft.conditions.length,
        actionCount: draft.actions.length,
        support: saved.support,
        source: draft.source,
        templateId: draft.templateId,
      });
      if (saved.status === 'ACTIVE') {
        trackAutomationEvent('automation.activated', { triggerKey, supportStatus: saved.support });
      }

      // An arrival is noticed only while presence is on, and presence has no
      // screen of its own any more: saving asks the phone and switches it on
      // (UAT, 3 Nov 2026, item 5). Refused, the rule stays saved, and its page
      // says arrivals will not be noticed. Never before it is saved, or a save
      // that is refused would leave location on for nothing.
      if (draft.trigger?.key === ARRIVAL_TRIGGER_KEY) await switchPresenceOn();

      return saved;
    },
    [queryClient, userId, switchPresenceOn]
  );

  return { save, isSaving, problem, isOffline };
}
