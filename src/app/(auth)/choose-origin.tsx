import React, { useState } from 'react';
import { Text, FlatList } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { ChoiceCard } from '@/components/ChoiceCard';
import { SearchBar } from '@/components/SearchBar';
import { allCountries } from '@/lib/reference/countries';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

export default function ChooseOriginScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();

  const params = useLocalSearchParams<{ fullName: string; email: string }>();
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const filtered = allCountries.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleContinue = () => {
    if (!selected) return;
    const originCountry = allCountries.find((c) => c.code === selected);
    router.push({
      pathname: '/(auth)/choose-country',
      params: {
        ...params,
        originCountryCode: originCountry?.code,
        originCountryName: originCountry?.name,
      },
    });
  };

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-card">
      <ScreenHeader
        variant="large"
        title="Country of Origin"
        subtitle="Where are you originally from? This helps us personalise your experience."
      />

      <Gutter className="mb-4">
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search countries..."
          editable
        />
      </Gutter>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.code}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}
        renderItem={({ item }) => (
          <ChoiceCard
            leading={<Text className="text-2xl">{item.flag}</Text>}
            title={item.name}
            selected={selected === item.code}
            onPress={() => setSelected(item.code)}
            className="mb-2 items-center"
          />
        )}
      />

      <Gutter className="py-6">
        <Button
          label="Continue"
          disabled={!selected}
          onPress={handleContinue}
        />
      </Gutter>
    </SafeAreaView>
  );
}
