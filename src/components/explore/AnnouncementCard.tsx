import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { ReleaseAnnouncement, ReleaseItem } from '@/types/explore';
import { useExploreStore } from '@/store/explore';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Card } from '@/components/Card';
import { dateWords } from '@/lib/domain/date-words';

interface AnnouncementCardProps {
  announcement: ReleaseAnnouncement;
  onDismiss?: () => void;
}

export const AnnouncementCard: React.FC<AnnouncementCardProps> = ({
  announcement,
  onDismiss,
}) => {
  const startTour = useExploreStore((state) => state.startTour);
  const dismissAnnouncement = useExploreStore((state) => state.dismissAnnouncement);

  const handleAction = () => {
    // Dismiss the card
    handleDismiss();
    
    // Trigger relevant tour or go to release notes details
    if (announcement.exploreTourId) {
      startTour(announcement.exploreTourId);
    } else {
      router.push('/explore/release-notes');
    }
  };

  const handleDismiss = () => {
    void dismissAnnouncement(announcement.version);
    if (onDismiss) {
      onDismiss();
    }
  };

  return (
    <Card
      padding="lg"
      className="mb-2"
      accessible={true}
      accessibilityLabel={`What's new in version ${announcement.version}: ${announcement.title}`}
    >
      {/* Header Row */}
      <View className="flex-row items-center justify-between mb-2">
        <View className="flex-row items-center">
          <Text className="text-[11px] bg-surface-muted text-content-secondary px-2 py-0.5 rounded-full font-bold mr-2">
            V{announcement.version}
          </Text>
          <Text className="text-[11px] text-content-muted font-bold">
            Released {dateWords(announcement.releaseDate) || announcement.releaseDate}
          </Text>
        </View>
        
        {/* Dismiss Button */}
        <TouchableOpacity
          onPress={handleDismiss}
          className="p-1"
          accessibilityRole="button"
          accessibilityLabel="Dismiss release card"
        >
          <Icon name="close" size="xs" tone="faint" />
        </TouchableOpacity>
      </View>

      {/* Main Title */}
      <Text className="text-base font-bold text-content-primary leading-snug mb-1.5">
        {announcement.title}
      </Text>
      
      <Text className="text-xs text-content-muted leading-relaxed mb-4">
        {announcement.description}
      </Text>

      {/* Highlights List (Show first 3 items maximum) */}
      <View className="flex-col gap-2 mb-4 border-t border-faint pt-3">
        {announcement.items.slice(0, 3).map((item, idx) => {
          const typeIcons: Record<ReleaseItem['type'], IconName> = {
            feature: 'sparkles-outline',
            improvement: 'trending-up-outline',
            fix: 'construct-outline',
            tip: 'bulb-outline',
          };
          const typeLabels = {
            feature: 'New Feature',
            improvement: 'Improvement',
            fix: 'Fixed',
            tip: 'Tip',
          };

          return (
            <View key={idx} className="flex-row items-start">
              <Icon name={typeIcons[item.type]} size="xs" tone="primary" style={{ marginRight: 8, marginTop: 2 }} />
              <View className="flex-1">
                <Text className="text-[11px] font-bold text-content-secondary">
                  {typeLabels[item.type]}: {item.title}
                </Text>
                <Text className="text-[11px] text-content-muted leading-normal">
                  {item.description}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* Action Buttons */}
      <View className="flex-row items-center gap-2">
        <Button
          label="Explore new features now"
          icon="arrow-forward"
          iconPosition="trailing"
          onPress={handleAction}
          className="flex-1"
          fullWidth={false}
        />
        
        <Card
          variant="inset"
          padding="none"
          className="px-4 py-3 items-center justify-center"
          onPress={() => router.push('/explore/release-notes')}
        >
          <Text className="text-content-muted text-xs font-bold">All logs</Text>
        </Card>
      </View>
    </Card>
  );
};

export default AnnouncementCard;
