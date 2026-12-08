/**
 * InboxFilterBar — Horizontal scrollable filter chips for inbox
 */

import React from 'react';
import { ScrollView, TouchableOpacity, Text, View } from 'react-native';
import type { InboxFilter } from '@/types/conversation';
import { useThemeTokens } from '@/design-system';
import { fixedColours, palettes, statusColours } from '@/design-system/tokens';

const FILTERS: { key: InboxFilter; label: string; icon: string }[] = [
  { key: 'All', label: 'All', icon: '💬' },
  { key: 'Unread', label: 'Unread', icon: '🔵' },
  { key: 'Requests', label: 'Requests', icon: '📩' },
  { key: 'VerifiedOnly', label: 'Verified', icon: '✓' },
  { key: 'Providers', label: 'Providers', icon: '🍽️' },
  { key: 'Marketplace', label: 'Marketplace', icon: '🛒' },
  { key: 'Housing', label: 'Housing', icon: '🏠' },
  { key: 'Jobs', label: 'Jobs', icon: '💼' },
  { key: 'Community', label: 'Community', icon: '🎉' },
  { key: 'Organizations', label: 'Orgs', icon: '🏢' },
  { key: 'Support', label: 'Support', icon: '🛡️' },
  { key: 'Archived', label: 'Archived', icon: '📦' },
];

interface Props {
  activeFilter: InboxFilter;
  onFilterChange: (filter: InboxFilter) => void;
  unreadCount?: number;
  requestCount?: number;
}

export function InboxFilterBar({ activeFilter, onFilterChange, unreadCount = 0, requestCount = 0 }: Props) {
  const tokens = useThemeTokens();
  return (
    <View
      style={{
        borderBottomWidth: 1,
        borderBottomColor: tokens.color.neutral[100],
        backgroundColor: tokens.color.surface.card,
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingVertical: 10,
          gap: 8,
          alignItems: 'center',
          flexDirection: 'row',
        }}
        style={{ flexGrow: 0 }}
      >
        {FILTERS.map((filter) => {
          const isActive = activeFilter === filter.key;
          const badge =
            filter.key === 'Unread' && unreadCount > 0 ? unreadCount
            : filter.key === 'Requests' && requestCount > 0 ? requestCount
            : 0;

          return (
            <TouchableOpacity
              key={filter.key}
              onPress={() => onFilterChange(filter.key)}
              activeOpacity={0.75}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderRadius: 999,
                paddingHorizontal: 14,
                paddingVertical: 7,
                backgroundColor: isActive ? palettes.primary[500] : tokens.color.neutral[100],
                borderWidth: 1,
                borderColor: isActive ? palettes.primary[500] : tokens.color.neutral[200],
              }}
            >
              {/* The label's colour: 'Verified' is a '✓' text glyph, default black in dark mode (VI-092). */}
              <Text
                style={{
                  fontSize: 12,
                  marginRight: 4,
                  lineHeight: 16,
                  color: isActive ? fixedColours.white : tokens.color.text.secondary,
                }}
              >
                {filter.icon}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color: isActive ? fixedColours.white : tokens.color.text.secondary,
                  lineHeight: 16,
                }}
              >
                {filter.label}
              </Text>
              {badge > 0 && (
                <View
                  style={{
                    backgroundColor: statusColours.error.solid,
                    borderRadius: 999,
                    minWidth: 16,
                    height: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 3,
                    marginLeft: 6,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: fixedColours.white }}>
                    {badge > 99 ? '99+' : badge}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}
