import React, { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListGroup, ListRow } from '@/components/ListRow';
import { SettingsItem, SettingsGroup } from '@/components/SettingsItem';
import { ContactSheet, type ContactKind } from '@/components/settings/ContactSheet';
import { router } from 'expo-router';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useScreenGutter } from '@/components/layout/gutter';

export default function HelpSettingsScreen() {
  const gutter = useScreenGutter();
  const [sheet, setSheet] = useState<ContactKind | null>(null);
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-background">
      <ScreenHeader title="Help & Support" />
      <ScrollEndScrollView className="flex-1 pt-4"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        {/* Explore Diaspora Hub Entry Point */}
        <ListGroup className="mb-5">
          <ListRow
            icon="rocket-outline"
            title="Explore Diaspora Hub"
            subtitle="Interactive guides, safety academies, release notes, and guided tours of all features."
            onPress={() => router.push('/explore')}
          />
        </ListGroup>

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
