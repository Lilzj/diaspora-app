import React, { useState } from 'react';
import { View, Text, TouchableOpacity, FlatList } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SearchBar } from '@/components/SearchBar';
import { allCountries } from '@/lib/reference/countries';
import { useBottomInset } from '@/components/layout/bottom-inset';

export default function ChooseOriginScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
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

      <View className="px-6 mb-4">
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search countries..."
          editable
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.code}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: bottomInset }}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => setSelected(item.code)}
            className={`flex-row items-center py-4 px-4 rounded-xl mb-2 border-2 bg-surface-card ${
              selected === item.code ? 'border-selection-indicator' : 'border-line'
            }`}
          >
            <Text className="text-2xl mr-3">{item.flag}</Text>
            <Text className="text-base flex-1 text-content-primary font-medium">{item.name}</Text>
            {selected === item.code && <Icon name="checkmark" size="sm" tone="selection-control" />}
          </TouchableOpacity>
        )}
      />

      <View className="px-6 py-6">
        <Button
          label="Continue"
          disabled={!selected}
          onPress={handleContinue}
        />
      </View>
    </SafeAreaView>
  );
}
