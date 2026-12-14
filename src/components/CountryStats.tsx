import React from 'react';
import { View, Text } from 'react-native';
import type { CountryStatistics } from '@/types/country';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Card } from './Card';
import { Icon } from './Icon';

interface CountryStatsProps {
  stats: CountryStatistics;
  variant?: 'card' | 'full';
}

export function CountryStats({ stats, variant = 'card' }: CountryStatsProps) {
  const handlePress = () => router.push(`/country/${stats.countryCode}`);

  if (variant === 'card') {
    return (
      <Card onPress={handlePress} className="mb-3">
        <View className="flex-row items-center mb-3">
          <Text className="text-2xl mr-2">{stats.flag}</Text>
          <Text className="text-base font-semibold text-content-primary">{stats.countryName}</Text>
        </View>
        <View className="flex-row justify-between">
          <StatPill value={stats.providerCount} label="Providers" />
          <StatPill value={stats.guideCount} label="Guides" />
          <StatPill value={stats.updatesToday} label="Today" />
          <StatPill value={stats.verifiedContributorCount} label="Verified" />
        </View>
        {/* An "open" link is neutral with ListRow's chevron, not an amber "→" (Wave 3). */}
        <View className="flex-row items-center mt-3">
          <Text className="text-xs text-content-secondary font-medium">View Country Page</Text>
          <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
        </View>
      </Card>
    );
  }

  // Full variant (for country page header)
  return (
    <View>
      {stats.landmarkImageUrl && (
        <Image
          source={{ uri: stats.landmarkImageUrl }}
          style={{ width: '100%', height: 200 }}
          contentFit="cover"
          transition={200}
        />
      )}
      <View className="px-6 pt-4">
        <View className="flex-row items-center mb-4">
          <Text className="text-3xl mr-3">{stats.flag}</Text>
          <Text className="text-2xl font-bold text-content-primary">{stats.countryName}</Text>
        </View>
        <View className="flex-row justify-between mb-4">
          <StatBox value={stats.providerCount} label="Providers" />
          <StatBox value={stats.guideCount} label="Guides" />
          <StatBox value={stats.updatesToday} label="Updates Today" />
        </View>
        <View className="flex-row justify-around mb-4">
          <StatBox value={stats.verifiedContributorCount} label="Verified Contributors" />
          <StatBox value={stats.expertCount} label="Experts" />
        </View>
      </View>
    </View>
  );
}

function StatPill({ value, label }: { value: number; label: string }) {
  return (
    <View className="items-center">
      <Text className="text-sm font-bold text-content-primary">{formatNumber(value)}</Text>
      <Text className="text-[11px] text-content-muted">{label}</Text>
    </View>
  );
}

function StatBox({ value, label }: { value: number; label: string }) {
  return (
    <Card padding="sm" className="items-center flex-1 mx-1">
      <Text className="text-xl font-bold text-content-primary">{formatNumber(value)}</Text>
      <Text className="text-xs text-content-muted text-center mt-0.5">{label}</Text>
    </Card>
  );
}

function formatNumber(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return n.toString();
}
