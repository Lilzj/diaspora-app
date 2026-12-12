import React from 'react';
import { View, Text, Image, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SettingsItem, SettingsGroup } from '@/components/SettingsItem';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { router } from 'expo-router';
import { useNotification } from '@/providers/notification-provider';
import { BrandMark } from '@/components/brand/BrandMark';
import { appVersionLabel } from '@/lib/platform/app-version';
import { useScreenGutter } from '@/components/layout/gutter';

export default function AboutSettingsScreen() {
  const gutter = useScreenGutter();
  const { showAlert } = useNotification();
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-background">
      <ScreenHeader title="About" />
      <ScrollEndScrollView className="flex-1 pt-4"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        {/* The mark, not a letter "D"; the version this binary was built as, not a
            hand-written one (visual audit VI-071). */}
        <View className="items-center mb-8">
          <View className="mb-4">
            <BrandMark size={96} bordered />
          </View>
          <Text className="text-xl font-bold text-content-primary">Diaspora</Text>
          <Text className="text-sm text-content-muted mt-1">{appVersionLabel()}</Text>
        </View>

        {/*
          These four rows had no `onPress` at all — a settings list of chevrons
          that did nothing when pressed. Three now open documents; the fourth is
          honest about not existing yet.
          
          Community Guidelines opens the screen that already exists under
          `/profile`, rather than a second copy. `push` rather than `replace`, so
          back returns here.
        */}
        <SettingsGroup>
          <SettingsItem
            icon="document-text-outline"
            title="Terms of Service"
            subtitle="What Diaspora does, and what it does not"
            onPress={() => router.push('/legal/terms')}
          />
          <SettingsItem
            icon="lock-closed-outline"
            title="Privacy Policy"
            subtitle="What we know about you, and what you can do about it"
            onPress={() => router.push('/legal/privacy')}
          />
          <SettingsItem
            icon="people-outline"
            title="Community Guidelines"
            subtitle="What is expected of everybody here"
            onPress={() => router.push('/profile/community-guidelines')}
          />
          {/* Search reads a town out of a sentence ("flat in Grand Baie") from the
              GeoNames list of the world's towns, whose licence asks for this credit
              (5 Nov 2026). */}
          <SettingsItem
            icon="map-outline"
            title="Place names"
            subtitle="Town names from GeoNames (geonames.org), CC BY 4.0"
            onPress={() => {
              Linking.openURL('https://www.geonames.org/').catch(() => undefined);
            }}
          />
          <SettingsItem
            icon="scale-outline"
            title="Open Source Licenses"
            subtitle="Not published yet"
            onPress={() =>
              showAlert({
                type: 'info',
                title: 'Not published yet',
                message:
                  'The licence list is generated at build time and is not in this build. It will be here before release.',
                buttons: [{ text: 'Close', style: 'cancel' }],
              })
            }
          />
        </SettingsGroup>

        <Text className="text-center text-xs text-content-faint mt-8 mb-4">
          © 2026 Diaspora Platform Ltd. All rights reserved.
        </Text>
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}
