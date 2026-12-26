// Editing one date of a series: what a save sends, what is asked before it and what is said after it.

import { useState } from 'react';
import type { Editing } from '@/components/screens/series-edit/EditForm';
import { notSaved, useIsOpen } from '@/components/screens/series-edit/saving';
import { useTyped } from '@/components/screens/series-edit/useTyped';
import { useUpdateDate } from '@/hooks/community-life';
import {
  dateEditProblem,
  dateEditQuestion,
  type DateScope,
  type OpenedDate,
} from '@/lib/api/event-date-edit';
import { seriesEditMissing, toSeriesChanges } from '@/lib/api/event-series-edit';
import { dateWords } from '@/lib/domain/date-words';
import { backOr } from '@/lib/platform/navigation';
import { useNotification } from '@/providers/notification-provider';

export function useDateForm(latest: OpenedDate, onOpenAgain: () => void): Editing {
  const { showAlert, showToast } = useNotification();
  const update = useUpdateDate();
  const isOpen = useIsOpen();

  // As it was when the form was filled in, for the reasons in `useSeriesForm`.
  const [opened] = useState(latest);
  const { source, event, day } = opened;
  const typed = useTyped(source);

  const changes = toSeriesChanges(source, typed.form);
  const missing = seriesEditMissing(source, typed.form);

  const close = () => {
    if (isOpen.current) backOr(`/community-life/occurrence/${event.eventId}`);
  };

  const save = async (scope: DateScope) => {
    try {
      const { isLeftOut } = await update.mutateAsync({ opened, changes, scope });
      if (isLeftOut) {
        showAlert({
          type: 'warning',
          title: 'This date was left out',
          message:
            'The later dates have changed, and this one has not. It was once changed on its own, and changes to the series leave such a date as it is.',
          buttons: [
            { text: 'Leave it', style: 'cancel', onPress: close },
            { text: 'Change it too', onPress: () => void save('ThisOccurrence') },
          ],
        });
        return;
      }
      const title = scope === 'ThisOccurrence' ? 'Date updated' : 'Dates updated';
      showToast({ type: 'success', title, message: 'Your changes are saved.' });
      close();
    } catch (cause) {
      showAlert(notSaved(cause, 'date', onOpenAgain));
    }
  };

  const ask = () => {
    const { title, message, canChangeLater } = dateEditQuestion(opened, changes);
    showAlert({
      type: 'question',
      title,
      message,
      buttons: canChangeLater
        ? [
            { text: 'Just this date', onPress: () => void save('ThisOccurrence') },
            { text: 'This date and later', onPress: () => void save('ThisAndFuture') },
            { text: 'Not yet', style: 'cancel' },
          ]
        : [
            { text: 'Not yet', style: 'cancel' },
            { text: 'Change it', onPress: () => void save('ThisOccurrence') },
          ],
    });
  };

  return {
    source,
    typed,
    when: dateWords(day, { weekday: true }),
    problem: missing.length > 0 ? `Still needed: ${missing.join(', ')}` : dateEditProblem(opened, typed.form),
    hasChanges: Object.keys(changes).length > 0,
    isSaving: update.isPending,
    onSave: ask,
  };
}
