// Discover: the row of tabs.
// Lifted out of `app/(tabs)/discover.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { Tabs } from '@/components/Tabs';
import { DISCOVER_TABS } from '@/components/screens/discover/tabs';
import type { DiscoverSearch } from '@/components/screens/discover/useDiscoverSearch';

interface DiscoverTabRowProps {
  search: DiscoverSearch;
}

const TAB_ITEMS = DISCOVER_TABS.map((tab) => ({ value: tab, label: tab }));

export function DiscoverTabRow({ search }: DiscoverTabRowProps) {
  const { setSelectedCategory, activeTab, setActiveTab } = search;

  return (
    <Tabs
      tabs={TAB_ITEMS}
      value={activeTab}
      onChange={(tab) => {
        setActiveTab(tab);
        setSelectedCategory(null);
      }}
      layout="scroll"
      contentContainerStyle={{ paddingHorizontal: 16 }}
      className="bg-surface-card mb-2"
    />
  );
}
