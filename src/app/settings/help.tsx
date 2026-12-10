import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Icon } from '@/components/Icon';
import { SettingsItem, SettingsGroup } from '@/components/SettingsItem';
import { ContactSheet, type ContactKind } from '@/components/settings/ContactSheet';
import { router } from 'expo-router';
import { useBottomInset } from '@/components/layout/bottom-inset';

export default function HelpSettingsScreen() {
  const [sheet, setSheet] = useState<ContactKind | null>(null);
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-background">
      <ScreenHeader title="Help & Support" />
      <ScrollEndScrollView className="flex-1 px-4 pt-4"
        contentContainerStyle={{ paddingBottom: bottomInset }}>
        {/* Explore Diaspora Hub Entry Point */}
        <TouchableOpacity
          onPress={() => router.push('/explore')}
          className="bg-surface-card border border-line rounded-lg p-4 mb-5 flex-row items-center"
        >
          <Icon name="rocket-outline" size="sm" tone="secondary" />
          <View className="flex-1 mx-3">
            <Text className="text-content-primary text-sm font-bold mb-1">
              Explore Diaspora Hub
            </Text>
            <Text className="text-content-secondary text-[11px] leading-relaxed">
              Interactive guides, safety academies, release notes, and guided tours of all features.
            </Text>
          </View>
          <Icon name="chevron-forward" size="sm" tone="muted" />
        </TouchableOpacity>

        <SettingsGroup>
          {/* All three were inert — chevrons that did nothing when pressed. */}
          <SettingsItem
            icon="help-circle-outline"
            title="FAQ"
            subtitle="Find answers to common questions"
            onPress={() => router.push('/settings/faq')}
          />
          <SettingsItem
            icon="shield-checkmark-outline"
            title="Trading safely"
            subtitle="Meeting in person, paying in the app, and checking trust"
            onPress={() => router.push('/safety/trading' as never)}
          />
          <SettingsItem
            icon="mail-outline"
            title="Contact Us"
            subtitle="Send us a message"
            onPress={() => setSheet('contact')}
          />
          <SettingsItem
            icon="flag-outline"
            title="Report a Problem"
            subtitle="Something broken, unsafe or wrong"
            onPress={() => setSheet('report')}
          />
        </SettingsGroup>
      </ScrollEndScrollView>

      <ContactSheet
        kind={sheet ?? 'contact'}
        visible={sheet !== null}
        onClose={() => setSheet(null)}
      />
    </SafeAreaView>
  );
}
