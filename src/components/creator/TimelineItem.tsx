import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { CreatorTimelineEvent } from '@/types/creator';
import { Icon, type IconName } from '@/components/Icon';

interface TimelineItemProps {
  event: CreatorTimelineEvent;
  onPressContent?: (contentId: string) => void;
}

export const TimelineItem: React.FC<TimelineItemProps> = ({ event, onPressContent }) => {
  // `badgeText` is applied to the badge's Text. It used to sit on the badge's
  // View together with the fill, where React Native ignores a text colour, so
  // every badge rendered in default black — invisible in dark mode (visual
  // audit VI-077). A milestone is neutral rather than amber: amber text fails
  // contrast on light surfaces (VI-005).
  const getEventMeta = (): { icon: IconName; dotColor: string; badgeText: string } => {
    switch (event.type) {
      case 'published':
        return { icon: 'megaphone-outline', dotColor: 'bg-emerald-500', badgeText: 'text-success-default' };
      case 'updated':
        return { icon: 'pencil-outline', dotColor: 'bg-blue-500', badgeText: 'text-info-default' };
      case 'archived':
      case 'deleted':
        return { icon: 'archive-outline', dotColor: 'bg-content-muted', badgeText: 'text-content-strong' };
      case 'status_changed':
        return { icon: 'flash-outline', dotColor: 'bg-warning-default', badgeText: 'text-warning-default' };
      case 'verification_earned':
        return { icon: 'checkmark-circle', dotColor: 'bg-success-default', badgeText: 'text-success-default' };
      case 'milestone_achieved':
        return { icon: 'trophy-outline', dotColor: 'bg-primary-500', badgeText: 'text-content-primary' };
      default:
        return { icon: 'create-outline', dotColor: 'bg-purple-500', badgeText: 'text-info-default' };
    }
  };

  const meta = getEventMeta();

  return (
    <View className="relative border-l border-subtle pl-4 py-2.5 mb-2">
      {/* Timeline Dot */}
      <View className={`absolute -left-[5px] top-4 w-2.5 h-2.5 rounded-full ${meta.dotColor}`} />

      <View className="bg-surface-card border border-subtle rounded-2xl p-3.5 shadow-sm">
        <View className="flex-row justify-between items-start">
          <View className="flex-row items-center flex-1 mr-2">
            <Icon name={meta.icon} size="xs" tone="primary" style={{ marginRight: 8 }} />
            <View className="flex-1">
              <Text className="text-xs font-bold text-content-primary">{event.title}</Text>
              <Text className="text-[11px] text-content-faint font-semibold">{event.timestamp} · {event.identityName}</Text>
            </View>
          </View>

          {event.badge && (
            <View className="px-2 py-0.5 rounded-full bg-surface-muted">
              <Text className={`text-[11px] font-bold ${meta.badgeText}`}>{event.badge}</Text>
            </View>
          )}
        </View>

        <Text className="text-xs text-content-tertiary leading-relaxed mt-2">{event.description}</Text>

        {event.contentId && (
          <TouchableOpacity
            onPress={() => onPressContent?.(event.contentId!)}
            className="mt-2 pt-2 border-t border-faint flex-row items-center"
          >
            <Text className="text-[11px] font-bold text-primary-500">View Associated Item →</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};
