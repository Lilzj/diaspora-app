// ─────────────────────────────────────────────────────────────────────────────
// Edit one date of a repeating event
//
// **Added 24 Dec 2026.** A date could be called off and not changed. The only way to a new time or a
// new place was the event's own form, and the server takes that for part of the series: the next
// change to the series put the date back.
//
// The form is the series' own, filled in from this date. Before it saves it asks which dates the
// change is for: `lib/api/event-date-edit.ts` has what each answer does.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { EditForm } from '@/components/screens/series-edit/EditForm';
import { EditScreen } from '@/components/screens/series-edit/EditScreen';
import { useDateForm } from '@/components/screens/series-edit/useDateForm';
import { useEventOrganiser } from '@/hooks/community-life';
import { communityProgrammeKeys } from '@/lib/api/community-programme-api';
import { dateEditLock, fetchDateForEdit, type OpenedDate } from '@/lib/api/event-date-edit';

export default function EditDateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  // Its own key, never shared with the page: a change has to start from what the server holds now.
  const query = useQuery({
    queryKey: communityProgrammeKeys.editOccurrence(id),
    queryFn: () => fetchDateForEdit(id),
    enabled: Boolean(id),
    staleTime: 0,
    gcTime: 0,
  });
  // By its series, as on the date's page: the change is made to the series.
  const organiser = useEventOrganiser(query.data?.series);

  return (
    <EditScreen
      thing="date"
      page={`/community-life/occurrence/${id}`}
      query={query}
      organiser={organiser}
      lock={query.data ? dateEditLock(query.data) : null}
    >
      {(latest, onOpenAgain) => <EditDateForm latest={latest} onOpenAgain={onOpenAgain} />}
    </EditScreen>
  );
}

function EditDateForm({ latest, onOpenAgain }: { latest: OpenedDate; onOpenAgain: () => void }) {
  const editing = useDateForm(latest, onOpenAgain);

  return (
    <EditForm
      thing="date"
      editing={editing}
      footnote="The day, the kind of event, the price and who hosts it cannot be changed here."
    />
  );
}
