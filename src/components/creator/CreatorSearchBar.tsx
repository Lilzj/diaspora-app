import React from 'react';
import { View, TextInput, TouchableOpacity } from 'react-native';
import { useCreatorWorkspaceStore } from '@/store/creator-workspace';
import { useThemeTokens } from '@/design-system';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';

interface CreatorSearchBarProps {
  onOpenFilterModal: () => void;
}

export const CreatorSearchBar: React.FC<CreatorSearchBarProps> = ({ onOpenFilterModal }) => {
  const tokens = useThemeTokens();
  const { filters, setSearchQuery, toggleMultiSelectMode, isMultiSelectMode } = useCreatorWorkspaceStore();

  return (
    <View className="flex-row items-center gap-2 mb-3">
      <View className="flex-1 flex-row items-center bg-surface-card border border-subtle rounded-2xl px-3.5 py-2.5 shadow-sm">
        <Icon name="search" size="xs" tone="muted" style={{ marginRight: 8 }} />
        <TextInput
          value={filters.searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search by title, location, tag, status..."
          placeholderTextColor={tokens.color.text.placeholder}
          className="flex-1 text-xs font-semibold text-content-primary p-0"
        />
        {filters.searchQuery.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearchQuery('')}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            className="p-1"
          >
            <Icon name="close" size="xs" tone="faint" />
          </TouchableOpacity>
        )}
      </View>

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
