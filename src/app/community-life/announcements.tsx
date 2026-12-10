// ─────────────────────────────────────────────────────────────────────────────
// Community announcements (§33)
//
// The *feed*. Delivery is not here and never will be: every announcement that
// reaches a member reaches them through B13, the platform's existing
// notification infrastructure, and §33 says plainly not to build a second
// delivery system. `notification-routes.ts` already routes an announcement
// notification to this screen.
//
// Publishing is role-gated and refused server-side when the caller's
// organization capabilities do not include `canPublishAnnouncements`.
//
// The feed pages, so it is the screen's list (FARCH-004, 27 Nov 2026): the
// filter is drawn above the rows, and the rows are recycled as they scroll
// rather than every page staying mounted. The compose form is not a list.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/design-system';
import {
  AnnouncementCard,
  Card,
  ChipRow,
  CommunityScreen,
  InlineRefusal,
  PrimaryButton,
  SecondaryButton,
} from '@/components/community';
import { FinancialErrorInline } from '@/components/financial';
import { ListState } from '@/components/ListState';
import {
  useAnnouncements,
  useOrganizationCapabilities,
  usePublishAnnouncement,
} from '@/hooks/community-life';
import { trackCommunityEvent } from '@/lib/platform/community-analytics';
import type { AnnouncementScope, CommunityAnnouncement } from '@/types/community-advanced';
import type { FinancialError } from '@/lib/transport/financial-errors';

/** One announcement. Module-level, so the list keeps a row until its announcement changes. */
function renderAnnouncement({ item }: ListRenderItemInfo<CommunityAnnouncement>) {
  return (
    <View className="px-5 mb-2.5">
      <AnnouncementCard
        announcement={item}
        onPress={() => {
          trackCommunityEvent('community.announcement.viewed', {
            announcementId: item.announcementId,
            scope: item.scope,
          });
          if (item.actionRoute) router.push(item.actionRoute as never);
        }}
      />
    </View>
  );
}

export default function AnnouncementsScreen() {
  const { scope, scopeId } = useLocalSearchParams<{ scope?: AnnouncementScope; scopeId?: string }>();
  const { tokens } = useTheme();

  const [filter, setFilter] = useState<AnnouncementScope | ''>(scope ?? '');
  const [isComposing, setIsComposing] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const { capabilities } = useOrganizationCapabilities(scopeId);
  const publish = usePublishAnnouncement();

  const {
    announcements,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useAnnouncements({ scope: filter || undefined, scopeId });

  const canPublish = Boolean(scopeId) && capabilities.canPublishAnnouncements;

  return (
    <CommunityScreen
      title="Announcements"
      load={{ isLoading, error: isError ? error : null, onRetry: refetch, onRefresh: refetch }}
      headerRight={
        canPublish && !isComposing ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Write an announcement"
            hitSlop={10}
            style={{ marginRight: 12 }}
            onPress={() => setIsComposing(true)}
          >
            <Icon name="create-outline" size="md" tone="primary" />
          </Pressable>
        ) : undefined
      }
      footer={
        isComposing ? (
          <View>
            {publish.isError ? (
              <View className="mb-3">
                <FinancialErrorInline error={publish.error as FinancialError} />
              </View>
            ) : null}
            <PrimaryButton
              label="Publish"
              icon="megaphone-outline"
              busy={publish.isPending}
              disabled={publish.isPending || !title.trim() || !body.trim()}
              accessibilityHint="Sends this to your members' Diaspora inbox"
              onPress={() =>
                publish.mutate(
                  {
                    scope: 'Organization',
                    scopeId,
                    title: title.trim(),
                    body: body.trim(),
                  },
                  {
                    onSuccess: () => {
                      setIsComposing(false);
                      setTitle('');
                      setBody('');
                    },
                  }
                )
              }
            />
            <View className="mt-2.5">
              <SecondaryButton label="Cancel" onPress={() => setIsComposing(false)} />
            </View>
          </View>
        ) : null
      }
      list={
        isComposing
          ? undefined
          : {
              data: announcements,
              keyExtractor: (announcement) => announcement.announcementId,
              renderItem: renderAnnouncement,
              // The shell draws the feed's loading and error; the list says when it is empty.
              ListEmptyComponent: (
                <View className="px-5">
                  <ListState
                    isEmpty
                    empty={{
                      icon: 'megaphone-outline',
                      title: 'Nothing announced',
                      message: 'When a community you belong to has something to say, it will be here and in your notifications.',
                    }}
                  />
                </View>
              ),
              ListFooterComponent: (
                <View className="px-5">
                  {hasNextPage && announcements.length > 0 ? (
                    <View className="mb-4">
                      {isFetchingNextPage ? (
                        <View className="py-4 items-center" accessibilityLabel="Loading more">
                          <ActivityIndicator size="small" color={tokens.color.primary[500]} />
                        </View>
                      ) : (
                        <SecondaryButton label="Show more" onPress={() => void fetchNextPage()} />
                      )}
                    </View>
                  ) : null}

                  <InlineRefusal
                    icon="notifications-outline"
                    reason="Announcements also arrive in your Diaspora notifications. You choose which ones reach you in Settings."
                  />
                </View>
              ),
            }
      }
    >
      {isComposing ? (
        <View className="px-5 pt-4">
          <InlineRefusal
            icon="notifications-outline"
            reason="This goes to every member of the organisation through their normal Diaspora notifications. They can change how they are notified in their own settings."
          />

          <View className="mt-5">
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-xs font-bold mb-1"
              nativeID="announcement-title"
            >
              Title *
            </Text>
            <TextInput
              accessibilityLabel="Announcement title, required"
              value={title}
              onChangeText={setTitle}
              maxLength={90}
              placeholder="Annual general meeting — 2 August"
              placeholderTextColor={tokens.color.text.placeholder}
              style={{
                backgroundColor: tokens.color.surface.card,
                borderColor: tokens.color.border.default,
                color: tokens.color.text.primary,
                minHeight: 48,
              }}
              className="rounded-xl border px-4 text-sm font-semibold"
            />
          </View>

          <View className="mt-4">
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-xs font-bold mb-1"
              nativeID="announcement-body"
            >
              What do they need to know? *
            </Text>
            <TextInput
              accessibilityLabel="Announcement body, required"
              value={body}
              onChangeText={setBody}
              multiline
              numberOfLines={7}
              placeholder="Where, when, and what they should bring or do."
              placeholderTextColor={tokens.color.text.placeholder}
              style={{
                backgroundColor: tokens.color.surface.card,
                borderColor: tokens.color.border.default,
                color: tokens.color.text.primary,
                minHeight: 160,
                textAlignVertical: 'top',
              }}
              className="rounded-xl border px-4 py-3 text-sm font-semibold"
            />
          </View>

          <View className="mt-5">
            <Text
              accessibilityRole="header"
              style={{ color: tokens.color.text.primary }}
              className="text-xs font-bold tracking-tight mb-2"
            >
              Preview
            </Text>
            <Card>
              <Text
                style={{ color: tokens.color.text.primary }}
                className="text-sm font-bold tracking-tight"
              >
                {title.trim() || 'Your title'}
              </Text>
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-xs font-semibold mt-1.5 leading-relaxed"
              >
                {body.trim() || 'What you write will appear here.'}
              </Text>
            </Card>
          </View>
        </View>
      ) : (
        <View className="px-5 pt-4 pb-4">
          <ChipRow
            accessibilityLabel="Filter announcements"
            options={[
              { value: '' as const, label: 'Everything' },
              { value: 'Organization' as const, label: 'Organisations' },
              { value: 'Neighborhood' as const, label: 'Neighbourhood' },
              { value: 'Campaign' as const, label: 'Fundraising' },
              { value: 'Event' as const, label: 'Events' },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>
      )}
    </CommunityScreen>
  );
}
