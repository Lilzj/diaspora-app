import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { CreatorTimelineEvent } from '@/types/creator';
import { Icon, type IconName } from '@/components/Icon';
import { Card } from '@/components/Card';
import { dateWords } from '@/lib/domain/date-words';

interface TimelineItemProps {
  event: CreatorTimelineEvent;
  onPressContent?: (contentId: string) => void;
}

export const TimelineItem: React.FC<TimelineItemProps> = ({ event, onPressContent }) => {
  // The icon tells an event's type. Its dot and badge words were a status colour
  // per type, decoration; now the dot is the line grey and the words secondary,
  // on the badge's Text, as a text colour on a View paints nothing (VI-077).
  const getEventIcon = (): IconName => {
    switch (event.type) {
      case 'published':
        return 'megaphone-outline';
      case 'updated':
        return 'pencil-outline';
      case 'archived':
      case 'deleted':
        return 'archive-outline';
      case 'status_changed':
        return 'flash-outline';
      case 'verification_earned':
        return 'checkmark-circle';
      case 'milestone_achieved':
        return 'trophy-outline';
      default:
        return 'create-outline';
    }
  };

  const icon = getEventIcon();

  return (
    <View className="relative border-l border-subtle pl-4 py-2.5 mb-2">
      {/* Timeline Dot */}
      <View className="absolute -left-[5px] top-4 w-2.5 h-2.5 rounded-full bg-line" />

      <Card padding="sm">
        <View className="flex-row justify-between items-start">
          <View className="flex-row items-center flex-1 mr-2">
            <Icon name={icon} size="xs" tone="primary" style={{ marginRight: 8 }} />
            <View className="flex-1">
              <Text className="text-xs font-bold text-content-primary">{event.title}</Text>
              <Text className="text-[11px] text-content-muted font-semibold">{dateWords(event.timestamp) || event.timestamp} · {event.identityName}</Text>
            </View>
          </View>

          {event.badge && (
            <View className="px-2 py-0.5 rounded-full bg-surface-muted">
              <Text className="text-[11px] font-bold text-content-secondary">{event.badge}</Text>
            </View>
          )}
        </View>

        <Text className="text-xs text-content-tertiary leading-relaxed mt-2">{event.description}</Text>

        {event.contentId && (
          <TouchableOpacity
            onPress={() => onPressContent?.(event.contentId!)}
            className="mt-2 pt-2 border-t border-faint flex-row items-center"
          >
            <Text className="text-[11px] font-bold text-content-secondary">View associated item</Text>
            <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
          </TouchableOpacity>
        )}
      </Card>
    </View>
  );
};
