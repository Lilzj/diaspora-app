// Discover: the sort chips, only for the orders the tab's server applies.
// Lifted out of `app/(tabs)/discover.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { Text } from 'react-native';
import { FilterChips } from '@/components/Chip';
import { sortOptionsFor, effectiveSort, SORT_LABELS } from '@/lib/platform/discover-filters';
import type { DiscoverFilters } from '@/components/screens/discover/useDiscoverFilters';
import type { DiscoverSearch } from '@/components/screens/discover/useDiscoverSearch';

interface SortOptionsProps {
  filters: DiscoverFilters;
  search: DiscoverSearch;
}

export function SortOptions({ filters, search }: SortOptionsProps) {
  const { setSortBy, sortBy } = filters;
  const { activeTab } = search;

  return (
    <>
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">Sort By</Text>
      <FilterChips
        options={sortOptionsFor(activeTab).map((option) => ({ value: option, label: SORT_LABELS[option] }))}
        value={effectiveSort(activeTab, sortBy)}
        onChange={setSortBy}
        size="sm"
        scroll={false}
        accessibilityLabel="Sort by"
        className="mb-6"
      />
    </>
  );
}
