import React from 'react';
import { View } from 'react-native';
import { useCreatorWorkspaceStore } from '@/store/creator-workspace';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Input } from '@/components/Input';
import { Card } from '@/components/Card';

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
      <Card
        padding="sm"
        className="items-center justify-center"
        onPress={onOpenFilterModal}
        accessibilityRole="button"
        accessibilityLabel="Filter content"
      >
        <Icon name="options-outline" size="xs" tone="primary" />
      </Card>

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
