import React, { useState } from 'react';
import { View, Text, TouchableOpacity, FlatList } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { supportedLanguages } from '@/lib/reference/languages';
import { useBottomInset } from '@/components/layout/bottom-inset';

export default function ChooseLanguageScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();

  const [selected, setSelected] = useState('en');

  return (
    <SafeAreaView className="flex-1 bg-surface-card">
      <ScreenHeader title="Choose Language" />

      <View className="px-6 mb-4">
        <Text className="text-content-muted text-base">
          Select your preferred language. You can change this later in settings.
        </Text>
      </View>

      <FlatList
        data={supportedLanguages}
        keyExtractor={(item) => item.code}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: bottomInset }}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => setSelected(item.code)}
            className={`flex-row items-center py-4 px-4 rounded-xl mb-2 border-2 bg-surface-card ${
              selected === item.code ? 'border-selection-indicator' : 'border-line'
            }`}
          >
            <Text className="text-base flex-1 text-content-primary font-medium">{item.name}</Text>
            {selected === item.code && <Icon name="checkmark" size="sm" tone="selection-control" />}
          </TouchableOpacity>
        )}
      />

      <View className="px-6 py-6">
        <Button label="Continue" onPress={() => router.push('/(auth)/choose-origin')} />
      </View>
    </SafeAreaView>
  );
}
