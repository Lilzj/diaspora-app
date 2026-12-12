import React, { useState } from 'react';
import { FlatList } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { ChoiceCard } from '@/components/ChoiceCard';
import { supportedLanguages } from '@/lib/reference/languages';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

export default function ChooseLanguageScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();

  const [selected, setSelected] = useState('en');

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-card">
      <ScreenHeader
        variant="large"
        title="Choose Language"
        subtitle="Select your preferred language. You can change this later in settings."
      />

      <FlatList
        data={supportedLanguages}
        keyExtractor={(item) => item.code}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}
        renderItem={({ item }) => (
          <ChoiceCard
            title={item.name}
            selected={selected === item.code}
            onPress={() => setSelected(item.code)}
            className="mb-2 items-center"
          />
        )}
      />

      <Gutter className="py-6">
        <Button label="Continue" onPress={() => router.push('/(auth)/choose-origin')} />
      </Gutter>
    </SafeAreaView>
  );
}
