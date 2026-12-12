// Discover: the category chips for the tab in view.
// Lifted out of `app/(tabs)/discover.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { FilterChips } from '@/components/Chip';
import type { DiscoverCategories } from '@/components/screens/discover/useDiscoverCategories';
import type { DiscoverSearch } from '@/components/screens/discover/useDiscoverSearch';
import { useScreenGutter } from '@/components/layout/gutter';

interface CategoryChipsProps {
  categories: DiscoverCategories;
  search: DiscoverSearch;
}

/** The value of the "All" chip: an empty string, which no catalogue id is. */
const ALL = '';

export function CategoryChips({ categories, search }: CategoryChipsProps) {
  const gutter = useScreenGutter();
  const { categoryOptions } = categories;
  const { selectedCategory, setSelectedCategory } = search;

  return (
    <FilterChips
      // ── Only the taxonomies that exist ─────────────────────────────
      // Each of the four fixture taxonomies had ids that matched nothing
      // on any route, so a chip filtered fabricated rows and would have
      // been dropped silently against a real one. Providers and Guides
      // have real catalogue routes and use them. Jobs and Marketplace
      // have real routes with no client yet; Housing has no category
      // route at all — its taxonomy is `accommodation-types` plus
      // `amenities`, which are not a category list. Those three render no
      // chips rather than dead ones.
      options={[
        { value: ALL, label: 'All' },
        ...categoryOptions.map((cat) => ({ value: cat.id, label: cat.name })),
      ]}
      value={selectedCategory ?? ALL}
      onChange={(id) => setSelectedCategory(id === ALL || id === selectedCategory ? null : id)}
      size="sm"
      accessibilityLabel="Category"
      // A band at page level: the screen gutter is its own padding.
      contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 12, alignItems: 'center' }}
      className="bg-surface-card border-b border-faint mb-2"
    />
  );
}
