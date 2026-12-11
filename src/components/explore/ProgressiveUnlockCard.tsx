import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet, Dimensions } from 'react-native';
import { useExploreStore } from '@/store/explore';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';

interface ProgressiveUnlockCardProps {
  featureKey: string;
  title: string;
  description: string;
  tourId?: 'app' | 'marketplace' | 'jobs' | 'housing' | 'creator' | 'trust' | 'neighborhood' | 'community-life';
  tutorialId?: string;
}

export const ProgressiveUnlockCard: React.FC<ProgressiveUnlockCardProps> = ({
  featureKey,
  title,
  description,
  tourId,
  tutorialId,
}) => {
  const dismissUnlock = useExploreStore((state) => state.dismissUnlock);
  const startTour = useExploreStore((state) => state.startTour);

  const slideAnim = useRef(new Animated.Value(-150)).current;

  useEffect(() => {
    // Slide in animation on mount
    Animated.spring(slideAnim, {
      toValue: 24, // Margin top from safe area
      useNativeDriver: true,
      tension: 50,
      friction: 8,
    }).start();
    // A ref-held Animated.Value. It cannot be named here: a dependency array is
    // evaluated during render and `react-hooks/refs` forbids reading a ref during
    // render, so naming it trades this rule for that one. It never changes
    // identity, so nothing is lost by leaving it out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDismiss = () => {
    Animated.timing(slideAnim, {
      toValue: -150,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      dismissUnlock(featureKey);
    });
  };

  const handleAction = () => {
    handleDismiss();
    
    // Redirect context
    if (tourId) {
      startTour(tourId);
    } else if (tutorialId) {
      router.push(`/explore/tutorial/${tutorialId}`);
    } else {
      router.push('/explore');
    }
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateY: slideAnim }],
        },
      ]}
      className="z-[99999]"
      accessible={true}
      accessibilityRole="alert"
      accessibilityLabel={`Feature Unlocked! ${title}. ${description}`}
    >
      {/* Over the screen, so the raised card; the slide stays on the wrapper (Wave 2g). */}
      <Card variant="elevated" className="flex-row items-start justify-between">
        {/* Visual icon representation */}
        <View className="w-10 h-10 bg-surface-muted rounded-full items-center justify-center mr-3 mt-0.5">
          <Icon name="trophy-outline" size="sm" tone="primary" />
        </View>

        {/* Info Column */}
        <View className="flex-1 mr-2">
          <Text className="text-[11px] font-bold text-success-default uppercase tracking-widest">
            Congratulations!
          </Text>
          <Text className="text-sm font-bold text-content-primary leading-snug mt-0.5">
            {title}
          </Text>
          <Text className="text-xs text-content-muted mt-1 leading-relaxed">
            {description}
          </Text>

          {/* A button, not a green panel: the screen under this card keeps its own primary action. */}
          <Button
            label="Discover what this unlocks"
            icon="arrow-forward"
            iconPosition="trailing"
            variant="outline"
            size="sm"
            fullWidth={false}
            className="mt-3.5 self-start"
            onPress={handleAction}
          />
        </View>

        {/* Close button */}
        <TouchableOpacity
          onPress={handleDismiss}
          className="p-1"
          accessibilityRole="button"
          accessibilityLabel="Dismiss feature unlock announcement"
        >
          <Icon name="close" size="xs" tone="faint" />
        </TouchableOpacity>
      </Card>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    // Keeps the banner above the screen on Android, which orders by elevation.
    // The wrapper has no fill, so it casts no shadow: the Card draws its own.
    elevation: 24,
  },
});
export default ProgressiveUnlockCard;
