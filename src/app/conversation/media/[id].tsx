/**
 * Conversation Media Gallery — Images, Documents, Voice Notes
 */

import React, { useState, useEffect } from 'react';
import { View, Text, FlatList } from 'react-native';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Icon, type IconName } from '@/components/Icon';
import { Tabs } from '@/components/Tabs';
import { useLocalSearchParams } from 'expo-router';
import { ConversationHub } from '@/lib/transport/conversation-hub';
import { ChatPhoto } from '@/components/conversation/ChatPhoto';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { ListEmpty, ListState } from '@/components/ListState';
import type { ConversationMediaGallery } from '@/types/conversation';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';

export default function ConversationMediaScreen() {
  const gutter = useScreenGutter();
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();

  const { id } = useLocalSearchParams<{ id: string }>();
  // Typed rather than `any[]`, which is what going through the boundary buys:
  // the gallery's shape is now checked against `MessageAttachment` instead of
  // being asserted field by field at the render site (FSOLID-002).
  const [media, setMedia] = useState<ConversationMediaGallery>({
    images: [], documents: [], voice: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  // The read had no `catch`, so a failure left every tab saying "No photos yet"
  // (FARCH-007, 27 Nov 2026). It is said now, with a way to ask again.
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState<'images' | 'documents' | 'voice'>('images');

  useEffect(() => {
    const load = async () => {
      try {
        setMedia(await ConversationHub.media(String(id)));
        setLoadFailed(false);
      } catch {
        setLoadFailed(true);
      } finally {
        setIsLoading(false);
      }
    };
    void load();
  }, [id, attempt]);

  const retry = () => {
    setLoadFailed(false);
    setIsLoading(true);
    setAttempt((count) => count + 1);
  };

  const tabs: { key: 'images' | 'documents' | 'voice'; label: string; icon: IconName; count: number }[] = [
    { key: 'images', label: 'Photos', icon: 'camera-outline', count: media.images.length },
    { key: 'documents', label: 'Docs', icon: 'document-text-outline', count: media.documents.length },
    { key: 'voice', label: 'Voice', icon: 'mic-outline', count: media.voice.length },
  ];

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Media & files" showBack />

      {/* The selected tab was a warning-coloured label over an amber underline;
          the shared tabs mark it with the selection underline (OD-7). */}
      <Tabs
        tabs={tabs.map((tab) => ({ value: tab.key, label: tab.label, icon: tab.icon, count: tab.count }))}
        value={activeTab}
        onChange={setActiveTab}
        className="bg-surface-card"
      />

      <ListState
        loading={isLoading}
        loadingLabel="Loading media"
        error={
          loadFailed
            ? { title: 'Media could not be loaded', message: 'Check your connection and try again.' }
            : null
        }
        onRetry={retry}
      >
        {activeTab === 'images' ? (
          <FlatList
            data={media.images}
            keyExtractor={(_, i) => String(i)}
            numColumns={3}
            renderItem={({ item }) => (
              <View style={{ flex: 1/3, aspectRatio: 1, padding: 1 }}>
                {/* Signed for the reader: a chat photo is private to the conversation. */}
                <ChatPhoto attachment={item} style={{ flex: 1 }} showLabel={false} />
              </View>
            )}
            ListEmptyComponent={<ListEmpty icon="image-outline" title="No photos yet" />}
            contentContainerStyle={{ paddingVertical: 1, paddingHorizontal: gutter, paddingBottom: bottomInset }}
          />
        ) : activeTab === 'documents' ? (
          <FlatList
            data={media.documents}
            keyExtractor={(_, i) => String(i)}
            renderItem={({ item }) => (
              <Card padding="none" className="my-1.5 px-4 py-3 flex-row items-center">
                <Icon name="document-text-outline" size="md" tone="primary" style={{ marginRight: 12 }} />
                <View className="flex-1">
                  <Text className="text-sm font-bold text-content-primary" numberOfLines={1}>{item.fileName}</Text>
                  <Text className="text-[11px] text-content-muted">
                    {item.sizeBytes ? `${(item.sizeBytes / 1024).toFixed(0)} KB` : ''}
                  </Text>
                </View>
              </Card>
            )}
            ListEmptyComponent={<ListEmpty icon="document-outline" title="No documents yet" />}
            contentContainerStyle={{ paddingVertical: 8, paddingHorizontal: gutter }}
          />
        ) : (
          <FlatList
            data={media.voice}
            keyExtractor={(_, i) => String(i)}
            renderItem={({ item }) => (
              <Card padding="none" className="my-1.5 px-4 py-3 flex-row items-center">
                <View className="w-10 h-10 rounded-full bg-surface-muted border border-subtle items-center justify-center mr-3">
                  <Icon name="mic-outline" size="xs" tone="primary" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold text-content-primary">Voice note</Text>
                  <Text className="text-[11px] text-content-muted">
                    {item.durationSeconds}s
                  </Text>
                </View>
              </Card>
            )}
            ListEmptyComponent={<ListEmpty icon="mic-outline" title="No voice notes yet" />}
            contentContainerStyle={{ paddingVertical: 8, paddingHorizontal: gutter }}
          />
        )}
      </ListState>
    </View>
  );
}
