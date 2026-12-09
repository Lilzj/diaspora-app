import React from 'react';
import { View, Text, Modal, TouchableOpacity, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCreatorWorkspaceStore } from '@/store/creator-workspace';
import { WorkspaceFilters } from '@/types/creator';
import { Button } from '@/components/Button';
import { Chip, FilterChips } from '@/components/Chip';

interface WorkspaceFilterBarProps {
  visible: boolean;
  onClose: () => void;
}

export const WorkspaceFilterBar: React.FC<WorkspaceFilterBarProps> = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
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
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent>
      <TouchableOpacity activeOpacity={1} onPress={onClose} className="flex-1 bg-black/50 justify-end">
        <TouchableOpacity
          activeOpacity={1}
          style={{ paddingBottom: Math.max(insets.bottom + 16, 28) }}
          className="bg-surface-card rounded-t-3xl p-6 max-h-[85%]"
        >
          {/* Drag Handle Indicator */}
          <View className="w-12 h-1.5 bg-subtle rounded-full self-center mb-3" />

          {/* Header */}
          <View className="flex-row justify-between items-center pb-4 border-b border-faint mb-4">
            <View>
              <Text className="text-base font-bold text-content-primary tracking-tight">Advanced Content Filters</Text>
              <Text className="text-xs text-content-muted">Filter and sort your workspace items</Text>
            </View>
            <TouchableOpacity onPress={onClose} className="bg-surface-muted p-2 rounded-full">
              <Text className="text-xs font-bold text-content-tertiary">✕</Text>
            </TouchableOpacity>
          </View>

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

          {/* Fixed Actions at Bottom */}
          <View className="flex-row gap-3 pt-3 border-t border-faint mt-1">
            <Button variant="neutral" label="Reset filters" onPress={resetFilters} fullWidth={false} className="flex-1" />

            <Button label="Apply filters" onPress={onClose} fullWidth={false} className="flex-1" />
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};
