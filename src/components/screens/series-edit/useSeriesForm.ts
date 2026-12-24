// Editing a series: what a save sends, what is asked before it and what is said after it.

import { useState } from 'react';
import type { Editing } from '@/components/screens/series-edit/EditForm';
import { notSaved, useIsOpen } from '@/components/screens/series-edit/saving';
import { useTyped } from '@/components/screens/series-edit/useTyped';
import { useUpdateSeries } from '@/hooks/community-life';
import type { SeriesWire } from '@/lib/api/community-programme-api';
import {
  seriesEditMissing,
  seriesEditProblem,
  seriesEditQuestion,
  toSeriesChanges,
} from '@/lib/api/event-series-edit';
import { backOr } from '@/lib/platform/navigation';
import { useNotification } from '@/providers/notification-provider';

export function useSeriesForm(latest: SeriesWire, onOpenAgain: () => void): Editing {
  const { showAlert, showToast } = useNotification();
  const update = useUpdateSeries();
  const isOpen = useIsOpen();

  // As it was when the form was filled in. A reading that comes later must not empty what somebody
  // is typing, and a save has to name the version it was written against.
  const [wire] = useState(latest);
  const typed = useTyped(wire);

  const changes = toSeriesChanges(wire, typed.form);
  const missing = seriesEditMissing(wire, typed.form);

  const save = async () => {
    try {
      await update.mutateAsync({
        seriesId: wire.seriesId,
        request: { scope: 'EntireSeries', baseRevision: wire.revision, ...changes },
      });
      showToast({ type: 'success', title: 'Series updated', message: 'Your changes are saved.' });
      if (isOpen.current) backOr(`/community-life/series/${wire.seriesId}`);
    } catch (cause) {
      showAlert(notSaved(cause, 'series', onOpenAgain));
    }
  };

  return {
    source: wire,
    typed,
    when: wire.recurrence.description,
    problem: missing.length > 0 ? `Still needed: ${missing.join(', ')}` : seriesEditProblem(wire, typed.form),
    hasChanges: Object.keys(changes).length > 0,
    isSaving: update.isPending,
    onSave: () =>
      showAlert({
        type: 'question',
        title: 'Change every date still to come?',
        message: seriesEditQuestion(wire, changes),
        buttons: [
          { text: 'Not yet', style: 'cancel' },
          { text: 'Change them', onPress: () => void save() },
        ],
      }),
  };
}
