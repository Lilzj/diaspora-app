import React from 'react';
import { View, Text } from 'react-native';
import { UnifiedContentItem } from '@/types/creator';
import { Icon } from '@/components/Icon';
import { countNoun } from '@/lib/domain/value-words';

interface ContentMetricsProps {
  item: UnifiedContentItem;
}

export const ContentMetrics: React.FC<ContentMetricsProps> = ({ item }) => {
  return (
    <View className="flex-row flex-wrap items-center gap-3 mt-2">
      {/* The first four numbers have no word beside them, so their icons are labelled. */}
      <View className="flex-row items-center gap-1">
        <Icon name="eye-outline" size="xs" tone="tertiary" accessibilityLabel="Views" />
        <Text className="text-[11px] font-bold text-content-tertiary">{item.views}</Text>
      </View>

      <View className="flex-row items-center gap-1">
        <Icon name="bookmark-outline" size="xs" tone="tertiary" accessibilityLabel="Bookmarks" />
        <Text className="text-[11px] font-bold text-content-tertiary">{item.bookmarks}</Text>
      </View>

      <View className="flex-row items-center gap-1">
        <Icon name="chatbubble-outline" size="xs" tone="tertiary" accessibilityLabel="Comments" />
        <Text className="text-[11px] font-bold text-content-tertiary">{item.commentsCount}</Text>
      </View>

      <View className="flex-row items-center gap-1">
        <Icon name="mail-outline" size="xs" tone="tertiary" accessibilityLabel="Messages" />
        <Text className="text-[11px] font-bold text-content-tertiary">
          {item.messagesCount} {item.unreadMessagesCount > 0 && `(${item.unreadMessagesCount} unread)`}
        </Text>
      </View>

      {item.offersCount !== undefined && (
        <View className="flex-row items-center gap-1">
          <Icon name="pricetag-outline" size="xs" tone="secondary" />
          <Text className="text-[11px] font-bold text-content-secondary">{item.offersCount} {countNoun(item.offersCount, 'offer')}</Text>
        </View>
      )}

      {item.applicantsCount !== undefined && (
        <View className="flex-row items-center gap-1">
          <Icon name="person-outline" size="xs" tone="secondary" />
          <Text className="text-[11px] font-bold text-content-secondary">{item.applicantsCount} {countNoun(item.applicantsCount, 'applicant')}</Text>
        </View>
      )}

      {item.applicationsCount !== undefined && (
        <View className="flex-row items-center gap-1">
          <Icon name="document-text-outline" size="xs" tone="secondary" />
          <Text className="text-[11px] font-bold text-content-secondary">{item.applicationsCount} {countNoun(item.applicationsCount, 'application')}</Text>
        </View>
      )}
    </View>
  );
};
