import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { useCreatorWorkspaceStore } from '@/store/creator-workspace';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Input } from '@/components/Input';

interface CreatorSearchBarProps {
  onOpenFilterModal: () => void;
}

export const CreatorSearchBar: React.FC<CreatorSearchBarProps> = ({ onOpenFilterModal }) => {
  const { filters, setSearchQuery, toggleMultiSelectMode, isMultiSelectMode } = useCreatorWorkspaceStore();

  return (
    <View className="flex-row items-center gap-2 mb-3">
      <Input
        variant="search"
        value={filters.searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search by title, location, tag, status..."
        // The placeholder goes once something is typed; the field keeps a name.
        accessibilityLabel="Search your content"
        className="flex-1"
      />

      {/* Filter Button */}
      <TouchableOpacity
        onPress={onOpenFilterModal}
        accessibilityRole="button"
        accessibilityLabel="Filter content"
        className="bg-surface-card border border-subtle p-3 rounded-2xl shadow-sm items-center justify-center"
      >
        <Icon name="options-outline" size="xs" tone="primary" />
      </TouchableOpacity>

      {/* Multi select toggle */}
      <IconButton
        icon="checkbox-outline"
        label="Select several items"
        variant="outline"
        selected={isMultiSelectMode}
        onPress={toggleMultiSelectMode}
      />
    </View>
  );
};
