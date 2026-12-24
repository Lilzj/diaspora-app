import React from 'react';
import { View, Text, ScrollView } from 'react-native';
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
    'Closed',
    'Paused',
    'Expired',
    'Hidden',
  ];

  const dateRanges: { key: WorkspaceFilters['dateRange']; label: string }[] = [
    { key: 'all', label: 'All time' },
    { key: 'today', label: 'Today' },
    { key: 'week', label: 'This week' },
    { key: 'month', label: 'This month' },
    { key: 'last_month', label: 'Last month' },
  ];

  const sortOptions: { key: WorkspaceFilters['sortOption']; label: string }[] = [
    { key: 'newest', label: 'Newest first' },
    { key: 'oldest', label: 'Oldest first' },
    { key: 'most_viewed', label: 'Most viewed' },
    { key: 'most_saved', label: 'Most saved' },
    { key: 'most_commented', label: 'Most commented' },
    { key: 'most_messages', label: 'Most messages' },
    { key: 'recently_updated', label: 'Recently updated' },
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
      title="Advanced content filters"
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
        <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2.5">Filter by Status</Text>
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
        <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2.5">Date Range</Text>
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
        <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2.5">Sort Order</Text>
        {/* The same chips as Date Range above: these were drawn by hand as 20 px boxes (Wave 2g). */}
        <FilterChips
          options={sortOptions.map((sort) => ({ value: sort.key, label: sort.label }))}
          value={filters.sortOption}
          onChange={setSortOption}
          size="sm"
          scroll={false}
          accessibilityLabel="Sort order"
          className="mb-4"
        />
      </ScrollView>
    </Sheet>
  );
};
