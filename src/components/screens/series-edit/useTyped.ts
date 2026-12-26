// Editing a series or one of its dates: what is typed into the form.

import { useState } from 'react';
import { seriesEditFormFrom, type EditSource, type SeriesEditForm } from '@/lib/api/event-series-edit';
import type { TownChoice } from '@/lib/platform/town-search';

export type Typed = ReturnType<typeof useTyped>;

export function useTyped(source: EditSource) {
  const [filledIn] = useState(() => seriesEditFormFrom(source));
  const [form, setForm] = useState(filledIn);

  return {
    form,
    change: (part: Partial<SeriesEditForm>) => setForm((current) => ({ ...current, ...part })),
    changeTown: (town: TownChoice) =>
      setForm((current) => {
        // An area is part of its town, unless it was typed for the new one.
        const isLeftBehind = town.cityName !== current.town.cityName && current.area === filledIn.area;
        return { ...current, town, area: isLeftBehind ? '' : current.area };
      }),
  };
}
