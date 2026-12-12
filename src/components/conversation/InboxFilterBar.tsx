/**
 * InboxFilterBar — Horizontal scrollable filter chips for inbox
 */

import React from 'react';
import { View } from 'react-native';
import type { InboxFilter } from '@/types/conversation';
import { useThemeTokens } from '@/design-system';
import { FilterChips } from '@/components/Chip';
import type { IconName } from '@/components/Icon';
import { useScreenGutter } from '@/components/layout/gutter';

const FILTERS: { key: InboxFilter; label: string; icon: IconName }[] = [
  { key: 'All', label: 'All', icon: 'chatbubbles-outline' },
  { key: 'Unread', label: 'Unread', icon: 'mail-unread-outline' },
  { key: 'Requests', label: 'Requests', icon: 'person-add-outline' },
  { key: 'VerifiedOnly', label: 'Verified', icon: 'checkmark-circle-outline' },
  { key: 'Providers', label: 'Providers', icon: 'storefront-outline' },
  { key: 'Marketplace', label: 'Marketplace', icon: 'cart-outline' },
  { key: 'Housing', label: 'Housing', icon: 'home-outline' },
  { key: 'Jobs', label: 'Jobs', icon: 'briefcase-outline' },
  { key: 'Community', label: 'Community', icon: 'people-outline' },
  { key: 'Organizations', label: 'Orgs', icon: 'business-outline' },
  { key: 'Support', label: 'Support', icon: 'shield-outline' },
  { key: 'Archived', label: 'Archived', icon: 'archive-outline' },
];

interface Props {
  activeFilter: InboxFilter;
  onFilterChange: (filter: InboxFilter) => void;
  unreadCount?: number;
  requestCount?: number;
}

export function InboxFilterBar({ activeFilter, onFilterChange, unreadCount = 0, requestCount = 0 }: Props) {
  const gutter = useScreenGutter();
  const tokens = useThemeTokens();
  return (
    <View
      style={{
        borderBottomWidth: 1,
        borderBottomColor: tokens.color.neutral[100],
        backgroundColor: tokens.color.surface.card,
      }}
    >
      <FilterChips
        options={FILTERS.map((filter) => ({
          value: filter.key,
          label: filter.label,
          icon: filter.icon,
          count:
            filter.key === 'Unread' && unreadCount > 0 ? unreadCount
            : filter.key === 'Requests' && requestCount > 0 ? requestCount
            : undefined,
        }))}
        value={activeFilter}
        onChange={onFilterChange}
        size="sm"
        accessibilityLabel="Filter conversations"
        // A band at page level: the screen gutter is its own padding.
        contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 10, alignItems: 'center' }}
        className="grow-0"
      />
    </View>
  );
}
