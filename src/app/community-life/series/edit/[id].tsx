// ─────────────────────────────────────────────────────────────────────────────
// Edit a repeating event
//
// **Added 22 Dec 2026.** "Edit this series" opened the form for a new one with nothing filled in, and
// saving made a second series beside the first. This form reads the series untranslated, as
// `event/edit/[id].tsx` reads a one-off event, and sends only what changed: see
// `lib/api/event-series-edit.ts`.
//
// **The time can be changed here, and not on a one-off event's form.** An event is kept as two
// instants, which the phone would have to work out, and this app once stored some three hours out.
// A series is kept as a clock time, a length and a time zone, and the server works out the instants.
// The zone is shown and stays as it is.
//
// **How often it repeats cannot be changed here.** The server matches the dates it has to the new
// pattern by their number. Eight weeks into a weekly series, "every two weeks" moved the next date
// from 29 December to 2 March with the people going to it, and "twice a week" moved it into the past
// (seen on a temporary database, 22 Dec 2026).
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { EditForm } from '@/components/screens/series-edit/EditForm';
import { EditScreen } from '@/components/screens/series-edit/EditScreen';
import { useSeriesForm } from '@/components/screens/series-edit/useSeriesForm';
import { useEventOrganiser } from '@/hooks/community-life';
import {
  communityProgrammeKeys,
  fetchSeriesWire,
  type SeriesWire,
} from '@/lib/api/community-programme-api';

/** States in which the server refuses every change. */
const LOCKED: Record<string, string> = {
  Completed: 'This series has finished, so it cannot be changed.',
  Cancelled: 'This series was called off, so it cannot be changed.',
};

export default function EditSeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  // Its own key, never shared with the page: a change has to start from what the server holds now.
  const query = useQuery({
    queryKey: communityProgrammeKeys.editSeries(id),
    queryFn: () => fetchSeriesWire(id),
    enabled: Boolean(id),
    staleTime: 0,
    gcTime: 0,
  });
  const organiser = useEventOrganiser(query.data);

  return (
    <EditScreen
      thing="series"
      page={`/community-life/series/${id}`}
      query={query}
      organiser={organiser}
      lock={LOCKED[query.data?.status ?? ''] ?? null}
    >
      {(latest, onOpenAgain) => <EditSeriesForm latest={latest} onOpenAgain={onOpenAgain} />}
    </EditScreen>
  );
}

function EditSeriesForm({ latest, onOpenAgain }: { latest: SeriesWire; onOpenAgain: () => void }) {
  const editing = useSeriesForm(latest, onOpenAgain);

  return (
    <EditForm
      thing="series"
      editing={editing}
      footnote="How often it repeats, the kind of event, the price and who hosts it cannot be changed. For that, cancel this series and set up a new one."
    />
  );
}
