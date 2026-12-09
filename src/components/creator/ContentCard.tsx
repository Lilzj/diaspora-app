import React from 'react';
import { View, Text, TouchableOpacity, Image } from 'react-native';
import { UnifiedContentItem } from '@/types/creator';
import { Icon } from '@/components/Icon';
import { StatusBadge } from './StatusBadge';
import { ContentTypeChip } from './ContentTypeChip';
import { ContentHealthBadge } from './ContentHealthBadge';
import { ContentMetrics } from './ContentMetrics';

interface ContentCardProps {
  item: UnifiedContentItem;
  isMultiSelectMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  onOpenQuickActions: (item: UnifiedContentItem) => void;
  onOpenHealthModal: (item: UnifiedContentItem) => void;
  onOpenComments: (item: UnifiedContentItem) => void;
  onCardPress?: (item: UnifiedContentItem) => void;
}

export const ContentCard: React.FC<ContentCardProps> = ({
  item,
  isMultiSelectMode = false,
  isSelected = false,
  onToggleSelect,
  onOpenQuickActions,
  onOpenHealthModal,
  onOpenComments,
  onCardPress,
}) => {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => {
        if (isMultiSelectMode) {
          onToggleSelect?.(item.id);
        } else {
          onCardPress ? onCardPress(item) : onOpenQuickActions(item);
        }
      }}
      className={`bg-surface-card rounded-3xl p-4 mb-3 shadow-sm ${
        isSelected
          ? 'border-2 border-selection-indicator'
          : isMultiSelectMode
            ? 'border-2 border-line'
            : 'border border-subtle'
      }`}
    >
      <View className="flex-row items-start">
        {/* Checkbox in multi-select mode */}
        {isMultiSelectMode && (
          <TouchableOpacity
            onPress={() => onToggleSelect?.(item.id)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected }}
            accessibilityLabel={`Select ${item.title}`}
            className="mr-3"
          >
            <Icon
              name={isSelected ? 'checkbox' : 'square-outline'}
              tone={isSelected ? 'selection-control' : 'muted'}
            />
          </TouchableOpacity>
        )}

        {/* Thumbnail Image */}
        {item.thumbnail ? (
          <Image
            source={{ uri: item.thumbnail }}
            className="w-16 h-16 rounded-2xl mr-3 bg-surface-muted"
            resizeMode="cover"
          />
        ) : (
          <View className="w-16 h-16 rounded-2xl mr-3 bg-surface-muted items-center justify-center">
            <Icon name="create-outline" size="md" tone="primary" />
          </View>
        )}

        {/* Title & Core Details */}
        <View className="flex-1">
          <View className="flex-row flex-wrap items-center gap-1.5 mb-1">
            <ContentTypeChip type={item.contentType} size="sm" />
            <StatusBadge status={item.currentStatus} size="sm" />
            {item.performanceBadge && (
              <View className="bg-surface-inverse px-1.5 py-0.2 rounded-md">
                <Text className="text-[11px] font-bold text-content-inverse uppercase">{item.performanceBadge}</Text>
              </View>
            )}
          </View>

          <Text className="text-sm font-bold text-content-primary leading-snug" numberOfLines={2}>
            {item.title}
          </Text>

          {/* Pricing or Salary if available */}
          {(item.price || item.salaryRange) && (
            <Text className="text-xs font-bold text-primary-500 mt-0.5">
              {item.price || item.salaryRange}
            </Text>
          )}

          {/* Publishing Identity */}
          <View className="flex-row items-center mt-1.5">
            <Text className="text-[11px] text-content-faint font-semibold mr-1">Published as:</Text>
            <View className="bg-surface-muted px-1.5 py-0.2 rounded flex-row items-center">
              <Text className="text-[11px] font-bold text-content-secondary">{item.publishingIdentity.name}</Text>
              {item.publishingIdentity.verified && (
                <Icon
                  name="checkmark-circle"
                  size="xs"
                  tone="success"
                  accessibilityLabel="Verified"
                  style={{ marginLeft: 2 }}
                />
              )}
            </View>
          </View>
        </View>

        {/* Quick actions trigger */}
        <TouchableOpacity
          onPress={() => onOpenQuickActions(item)}
          accessibilityRole="button"
          accessibilityLabel={`Actions for ${item.title}`}
          className="p-1.5 bg-surface-background rounded-xl border border-subtle ml-1"
        >
          <Icon name="ellipsis-horizontal" size="xs" tone="muted" />
        </TouchableOpacity>
      </View>

      {/* Metrics Row */}
      <ContentMetrics item={item} />

      {/* Footer bar with Health score badge & Quick response button */}
      <View className="flex-row justify-between items-center mt-3 pt-2.5 border-t border-faint">
        {/* Content Health Indicator */}
        <ContentHealthBadge
          score={item.healthScore}
          status={item.healthStatus}
          recommendationCount={item.healthRecommendations?.length ?? 0}
          onPress={() => onOpenHealthModal(item)}
        />

        {/* Unread conversation trigger shortcut */}
        <TouchableOpacity
          onPress={() => onOpenComments(item)}
          className="bg-surface-background border border-subtle px-2.5 py-1 rounded-xl flex-row items-center"
        >
          <Text className="text-[11px] font-bold text-content-secondary">Manage Comments ({item.commentsCount})</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
};
