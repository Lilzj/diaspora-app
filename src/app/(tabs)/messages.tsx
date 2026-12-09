/**
 * Messages Inbox — Main conversation inbox tab
 * Home → Discover → Create → Messages (this) → Knowledge → Profile
 */

import React, { useEffect, useCallback, useState } from 'react';
import { useNotification } from '@/providers/notification-provider';
import {
  View, Text, TouchableOpacity, TextInput, RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useAuthStore } from '@/store/auth';
import {
  useConversationStore,
  selectFilteredConversations,
  selectSortedConversations,
  selectTotalUnread,
} from '@/store/conversation';
import { ConversationHub } from '@/lib/transport/conversation-hub';
import { ConversationCard } from '@/components/conversation/ConversationCard';
import { InboxFilterBar } from '@/components/conversation/InboxFilterBar';
import { ConversationEmptyState } from '@/components/conversation/ConversationEmptyState';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/Button';
import { ListState } from '@/components/ListState';
import { Skeleton } from '@/components/Skeleton';
import type { Conversation, InboxFilter } from '@/types/conversation';
import { fixedColours, palettes, useThemeTokens } from '@/design-system';
import { useBottomInset } from '@/components/layout/bottom-inset';

export default function MessagesScreen() {
  // Under the tab bar, which is in the layout flow and reserves the safe
  // area itself, so this is the breathing room above it.
  const bottomInset = useBottomInset({ chrome: 'tab-bar' });

  const tokens = useThemeTokens();
  const { showAlert } = useNotification();
  const { isAuthenticated } = useAuthStore();
  const {
    conversations, isLoadingConversations, conversationsError, activeFilter, requests,
    loadConversations, loadRequests, setActiveFilter,
  } = useConversationStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [hubInitialized, setHubInitialized] = useState(false);

  // Initialize ConversationHub + real-time connection
  useEffect(() => {
    if (!isAuthenticated) return;

    // Remediation Wave F. This passed the literal `'user-current'`, which was
    // harmless only because the mock transport ignored the argument entirely.
    // A real connection keys its singleton on the member, so a hard-coded id
    // means the socket is never rebuilt when the account changes — the previous
    // member's connection stays open, still joined to their user group.
    const userId = useAuthStore.getState().user?.userId;
    if (!userId) return;

    let cancelled = false;

    const init = async () => {
      try {
        await ConversationHub.initialize(userId);
        if (cancelled) return;
        setHubInitialized(true);
      } catch {
        // The connection failed; the screen still works. Conversations load over
        // REST and the connection indicator reports the state — a messages tab
        // that refused to render because a socket could not open would be a
        // worse outcome than one without live typing indicators.
        if (!cancelled) setHubInitialized(true);
      }
      if (cancelled) return;
      void loadConversations();
      void loadRequests();
    };

    void init();

    return () => {
      cancelled = true;
      ConversationHub.teardown();
    };
    // Both are Zustand actions — created with the store and never recreated —
    // so the hub is still set up and torn down once per sign-in state change.
  }, [isAuthenticated, loadConversations, loadRequests]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadConversations();
    await loadRequests();
    setRefreshing(false);
  }, [loadConversations, loadRequests]);

  // Filter + sort conversations
  const sorted = selectSortedConversations(conversations);
  const filtered = searchQuery
    ? sorted.filter((c) => {
        const other = c.participants.find((p) => !p.isCurrentUser);
        return (
          other?.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.context.entityTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.lastMessage?.text?.toLowerCase().includes(searchQuery.toLowerCase())
        );
      })
    : selectFilteredConversations(sorted, activeFilter);

  const totalUnread = selectTotalUnread(conversations);

  const handleLongPress = useCallback((conv: Conversation) => {
    showAlert({ type: 'info', title: conv.participants.find((p) => !p.isCurrentUser)?.displayName || 'Conversation', message: 'Choose an action', buttons: [
        {
          text: conv.isPinned ? 'Unpin' : 'Pin',
          onPress: async () => {
            if (conv.isPinned) {
              await ConversationHub.unpinConversation(conv.conversationId);
            } else {
              const ok = await ConversationHub.pinConversation(conv.conversationId);
              if (!ok) showAlert({ type: 'error', title: 'Pin limit reached', message: 'You can only pin up to 5 conversations.' });
            }
          },
        },
        {
          text: conv.isMuted ? 'Unmute' : 'Mute',
          onPress: () => {
            if (conv.isMuted) {
              ConversationHub.unmute(conv.conversationId).catch(() => {
                showAlert({
                  type: 'error',
                  title: 'Still muted',
                  message: 'That conversation could not be unmuted. Please try again.',
                });
              });
            } else {
              showAlert({ type: 'question', title: 'Mute Conversation', message: 'How long?', buttons: [
                { text: '8 Hours', onPress: () => ConversationHub.mute(conv.conversationId, '8h') },
                { text: '24 Hours', onPress: () => ConversationHub.mute(conv.conversationId, '24h') },
                { text: '7 Days', onPress: () => ConversationHub.mute(conv.conversationId, '7d') },
                { text: 'Forever', onPress: () => ConversationHub.mute(conv.conversationId, 'forever') },
                { text: 'Cancel', style: 'cancel' },
              ] });
            }
          },
        },
        {
          text: 'Archive',
          onPress: () => ConversationHub.archive(conv.conversationId),
        },
        {
          text: 'Mark as Read',
          onPress: () => ConversationHub.markRead(conv.conversationId),
        },
        { text: 'Cancel', style: 'cancel' },
      ] });
    // `showAlert` comes from the notification provider. Naming it only changes
    // this callback's identity, which nothing here depends on.
  }, [showAlert]);

  // Stable, so the list redraws a row only when its conversation changes (FARCH-004).
  const renderConversation = useCallback(
    ({ item }: ListRenderItemInfo<Conversation>) => (
      <ConversationCard conversation={item} onLongPress={handleLongPress} />
    ),
    [handleLongPress]
  );

  // Not authenticated
  if (!isAuthenticated) {
    return (
      <SafeAreaView className="flex-1 bg-surface-background items-center justify-center px-8">
        <Icon name="chatbubble-outline" size="xl" tone="primary" style={{ marginBottom: 24 }} />
        <Text className="text-xl font-bold text-content-primary text-center mb-3">
          Sign in to Message
        </Text>
        <Text className="text-sm text-content-muted text-center mb-8 leading-relaxed">
          Connect with providers, sellers, and community members directly inside Diaspora.
        </Text>
        <Button label="Sign in" fullWidth={false} onPress={() => router.push('/(auth)/login')} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-surface-background">
      {/* Header */}
      <View className="bg-surface-card px-4 py-4 border-b border-faint"
        style={{ shadowColor: fixedColours.black, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 }}>
        <View className="flex-row items-center justify-between mb-3">
          <View>
            <Text className="text-xl font-bold text-content-primary">Messages</Text>
            {totalUnread > 0 && (
              <Text className="text-xs font-semibold text-warning-default">{totalUnread} unread</Text>
            )}
          </View>
          <View className="flex-row gap-2">
            {requests.length > 0 && (
              <TouchableOpacity
                onPress={() => router.push('/conversation/request')}
                className="flex-row items-center gap-1 bg-surface-muted border border-subtle rounded-xl px-3 py-2"
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Message requests, ${requests.length}`}
              >
                <Icon name="mail-unread-outline" size="xs" tone="warning" />
                <Text className="text-xs font-bold text-warning-default">{requests.length}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => router.push('/conversation/archived')}
              className="w-10 h-10 bg-surface-muted border border-subtle rounded-full items-center justify-center"
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Archived conversations"
            >
              <Icon name="archive-outline" size="xs" tone="primary" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Search */}
        <View className="bg-surface-muted rounded-2xl flex-row items-center px-4 py-2.5 border border-subtle">
          <Icon name="search" size="xs" tone="faint" style={{ marginRight: 8 }} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search conversations..."
            placeholderTextColor={tokens.color.text.placeholder}
            style={{ flex: 1, fontSize: 14, color: tokens.color.text.primary, padding: 0 }}
          />
          {searchQuery ? (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Icon name="close" size="xs" tone="faint" style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Filter bar */}
      {!searchQuery && (
        <InboxFilterBar
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          unreadCount={conversations.filter((c) => c.unreadCount > 0).length}
          requestCount={requests.length}
        />
      )}

      {/* Conversation list. A failed read is said rather than drawn as "No
          conversations yet" (FARCH-007, 27 Nov 2026): the store kept
          `conversationsError` and nothing read it. */}
      <ListState
        loading={isLoadingConversations && !refreshing}
        skeleton={
          <View
            className="flex-1 px-4 pt-4"
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Loading conversations"
          >
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {[1, 2, 3, 4, 5].map((i) => (
                <View key={i} className="flex-row items-center mb-4">
                  <Skeleton width={52} height={52} borderRadius={26} />
                  <View className="flex-1 ml-3">
                    <View style={{ marginBottom: 8 }}>
                      <Skeleton width="60%" height={14} borderRadius={7} />
                    </View>
                    <View style={{ marginBottom: 6 }}>
                      <Skeleton width="80%" height={12} borderRadius={6} />
                    </View>
                    <Skeleton width="50%" height={12} borderRadius={6} />
                  </View>
                </View>
              ))}
            </View>
          </View>
        }
        error={
          conversationsError && conversations.length === 0
            ? { title: 'Conversations could not be loaded', message: conversationsError }
            : null
        }
        onRetry={() => void loadConversations()}
      >
        {/* A FlashList since 27 Nov 2026 (FARCH-004): a member's inbox only grows,
            and its rows are recycled rather than mounted one by one. */}
        <FlashList
          data={filtered}
          keyExtractor={(item) => item.conversationId}
          renderItem={renderConversation}
          ListEmptyComponent={
            <ConversationEmptyState
              filter={searchQuery ? 'All' : activeFilter}
              onExplore={() => router.push('/(tabs)/discover')}
            />
          }
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palettes.primary[500]} />
          }
          contentContainerStyle={{ paddingBottom: bottomInset }}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={undefined}
        />
      </ListState>
    </SafeAreaView>
  );
}
