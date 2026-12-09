import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { useCreatorWorkspaceStore } from '@/store/creator-workspace';
import { WorkspaceFilters } from '@/types/creator';
import { Button } from '@/components/Button';
import { Chip, FilterChips } from '@/components/Chip';
import { Sheet } from '@/components/overlays/AppModal';

interface WorkspaceFilterBarProps {
  visible: boolean;
  onClose: () => void;
}

export const WorkspaceFilterBar: React.FC<WorkspaceFilterBarProps> = ({ visible, onClose }) => {
  const { filters, setStatusFilter, setDateRange, setSortOption, resetFilters } = useCreatorWorkspaceStore();

  const statuses = [
    'Published',
    'Draft',
    'Archived',
    'Available',
    'Reserved',
    'Sold',
    'Rented',
    'Open',
    'Interviewing',
    'Filled',
    'Paused',
    'Expired',
    'Hidden',
  ];

  const dateRanges: { key: WorkspaceFilters['dateRange']; label: string }[] = [
    { key: 'all', label: 'All Time' },
    { key: 'today', label: 'Today' },
    { key: 'week', label: 'This Week' },
    { key: 'month', label: 'This Month' },
    { key: 'last_month', label: 'Last Month' },
  ];

  const sortOptions: { key: WorkspaceFilters['sortOption']; label: string }[] = [
    { key: 'newest', label: 'Newest First' },
    { key: 'oldest', label: 'Oldest First' },
    { key: 'most_viewed', label: 'Most Viewed' },
    { key: 'most_saved', label: 'Most Saved' },
    { key: 'most_commented', label: 'Most Commented' },
    { key: 'most_messages', label: 'Most Messages' },
    { key: 'recently_updated', label: 'Recently Updated' },
    { key: 'alphabetical', label: 'Alphabetical' },
  ];

  const toggleStatus = (st: string) => {
    if (filters.statusFilter.includes(st)) {
      setStatusFilter(filters.statusFilter.filter((s) => s !== st));
    } else {
      setStatusFilter([...filters.statusFilter, st]);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Advanced Content Filters"
      subtitle="Filter and sort your workspace items"
      height="85%"
      scrollable={false}
      footer={
        <View className="flex-row gap-3">
          <Button variant="neutral" label="Reset filters" onPress={resetFilters} fullWidth={false} className="flex-1" />

          <Button label="Apply filters" onPress={onClose} fullWidth={false} className="flex-1" />
        </View>
      }
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
        {/* Status Section */}
        <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">Filter by Status</Text>
        <View className="flex-row flex-wrap gap-2 mb-6">
          {statuses.map((st) => (
            <Chip
              key={st}
              label={st}
              selected={filters.statusFilter.includes(st)}
              onPress={() => toggleStatus(st)}
              accessibilityRole="checkbox"
              size="sm"
            />
          ))}
        </View>

        {/* Date Range Section */}
        <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">Date Range</Text>
        <FilterChips
          options={dateRanges.map((range) => ({ value: range.key, label: range.label }))}
          value={filters.dateRange}
          onChange={setDateRange}
          size="sm"
          scroll={false}
          accessibilityLabel="Date range"
          className="mb-6"
        />

        {/* Sort Option Section */}
        <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">Sort Order</Text>
        <View className="flex-row flex-wrap gap-2 mb-4">
          {sortOptions.map((sort) => {
            const isSelected = filters.sortOption === sort.key;
            return (
              <TouchableOpacity
                key={sort.key}
                onPress={() => setSortOption(sort.key)}
                className={`px-3 py-1.5 rounded-xl border ${
                  isSelected ? 'bg-surface-inverse border-line' : 'bg-surface-background border-subtle'
                }`}
              >
                <Text className={`text-xs font-bold ${isSelected ? 'text-content-inverse' : 'text-content-secondary'}`}>{sort.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </Sheet>
  );
};
