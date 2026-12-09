import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { SAVED_COLLECTION_CONFIG, type SavedCollection } from '@/types/saved';
import { router } from 'expo-router';
import { Icon } from './Icon';
import { fixedColours } from '@/design-system/tokens';

interface SavedCollectionCardProps {
  collection: SavedCollection;
}

export function SavedCollectionCard({ collection }: SavedCollectionCardProps) {
  const handlePress = () => {
    if (collection.isAvailable) {
      router.push(`/saved/${collection.contentType}`);
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={!collection.isAvailable}
      activeOpacity={0.8}
      className={`bg-surface-card rounded-xl p-4 mb-3 ${!collection.isAvailable ? 'opacity-50' : ''}`}
      style={{ shadowColor: fixedColours.black, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 2, elevation: 1 }}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center">
          <Icon
            name={SAVED_COLLECTION_CONFIG[collection.contentType].iconName}
            size="md"
            tone="primary"
            style={{ marginRight: 12 }}
          />
          <View>
            <Text className="text-base font-semibold text-content-primary">{collection.label}</Text>
            {collection.isAvailable ? (
              <Text className="text-sm text-content-muted">{collection.count} saved</Text>
            ) : (
              <Text className="text-sm text-content-faint">Coming Soon</Text>
            )}
          </View>
        </View>
        {collection.isAvailable ? (
          <Icon name="chevron-forward" size="xs" tone="faint" />
        ) : (
          <Icon name="lock-closed-outline" size="xs" tone="faint" />
        )}
      </View>
    </TouchableOpacity>
  );
}
