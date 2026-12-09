// Community Life: the four tabs.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, TouchableOpacity, Text } from 'react-native';
import { Icon } from '@/components/Icon';
import type { EventsTabs } from '@/components/screens/community-life-events/useEventsTabs';

interface EventsTabBarProps {
  tabs: EventsTabs;
}

export function EventsTabBar({ tabs }: EventsTabBarProps) {
  const { activeTab, setActiveTab } = tabs;

  return (
    <View className="bg-surface-card border-b border-faint flex-row px-4 justify-between">
      {([
        { key: 'events', label: 'Events', icon: 'sparkles-outline' },
        { key: 'directory', label: 'Directory', icon: 'business-outline' },
        { key: 'calendar', label: 'Calendar', icon: 'calendar-outline' },
        { key: 'saved', label: 'Saved', icon: 'star-outline' },
      ] as const).map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <TouchableOpacity
            key={tab.key}
            onPress={() => setActiveTab(tab.key)}
            className={`flex-row items-center gap-1.5 py-3.5 px-3 border-b-2 ${
                isActive ? 'border-selection-indicator' : 'border-transparent'
              }`}
          >
            <Icon name={tab.icon} size="xs" tone={isActive ? 'primary' : 'muted'} />
            <Text
              className={`text-xs font-bold ${
                  isActive ? 'text-content-primary' : 'text-content-muted'
                }`}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
