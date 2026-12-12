import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { ScrollEndFlatList } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { allCountries } from '@/lib/reference/countries';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useScreenGutter } from '@/components/layout/gutter';

export default function LocationSettingsScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();

  const [selected, setSelected] = useState('GB');

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-card">
      <ScreenHeader title="Current Location" />
      <ScrollEndFlatList
        data={allCountries}
        keyExtractor={(item) => item.code}
        contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: gutter, paddingBottom: bottomInset }}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => setSelected(item.code)}
            className="flex-row items-center py-4 border-b border-faint"
          >
            <Text className="text-2xl mr-3">{item.flag}</Text>
            <Text className="text-base flex-1 text-content-primary">{item.name}</Text>
            {selected === item.code && <Icon name="checkmark" size="sm" tone="selection-control" />}
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}
