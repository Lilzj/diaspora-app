import React from 'react';
import { View, Text } from 'react-native';
import { SAVED_COLLECTION_CONFIG, type SavedCollection } from '@/types/saved';
import { router } from 'expo-router';
import { Icon } from './Icon';
import { Card } from './Card';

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
    // One card look: a collection not yet available says so in its content
    // ("Coming Soon" and a lock), not by fading the card (Wave 2g).
    <Card onPress={handlePress} disabled={!collection.isAvailable} className="mb-3">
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
    </Card>
  );
}
