// Community Life: the event categories.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { FilterChips, type FilterOption } from '@/components/Chip';
import type { EventCategory } from '@/types/community-life';
import type { EventSearch } from '@/components/screens/community-life-events/useEventSearch';
import { valueWords } from '@/lib/domain/value-words';

const EVENT_CATEGORIES: EventCategory[] = [
  'Wedding', 'Naming Ceremony', 'Birthday', 'Graduation', 'Football Match',
  'Basketball', 'Concert', 'Comedy Show', 'Networking', 'Career Fair', 'Job Fair',
  'Business Seminar', 'Conference', 'Training', 'Workshop', 'Church Program',
  'Mosque Event', 'Bible Study', 'Prayer Meeting', 'Youth Program', 'Cultural Festival',
  'Independence Celebration', 'Food Festival', 'Picnic', 'Volunteer Activity',
  'Charity Event', 'Embassy Event', 'Student Orientation', 'Other'
];

const CATEGORY_OPTIONS: FilterOption<EventCategory | 'All'>[] = [
  { value: 'All', label: 'All categories' },
  ...EVENT_CATEGORIES.map((cat) => ({ value: cat, label: valueWords(cat) })),
];

interface EventCategoryChipsProps {
  eventSearch: EventSearch;
}

export function EventCategoryChips({ eventSearch }: EventCategoryChipsProps) {
  const { selectedEventCat, setSelectedEventCat } = eventSearch;

  return (
    <FilterChips
      options={CATEGORY_OPTIONS}
      value={selectedEventCat}
      onChange={setSelectedEventCat}
      size="sm"
      bleed
      accessibilityLabel="Event category"
      className="mb-5 pb-1"
    />
  );
}
