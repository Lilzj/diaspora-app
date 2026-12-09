import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet, Dimensions } from 'react-native';
import { useExploreStore } from '@/store/explore';
import { router } from 'expo-router';
import { statusColours } from '@/design-system/tokens';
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
      className="bg-surface-card border border-success-default/30 rounded-3xl p-4 shadow-2xl z-[99999] flex-row items-start justify-between"
      accessible={true}
      accessibilityRole="alert"
      accessibilityLabel={`Feature Unlocked! ${title}. ${description}`}
    >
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

        {/* Dynamic Navigation button */}
        <TouchableOpacity
          onPress={handleAction}
          className="bg-success-default/10 border border-success-default/20 rounded-xl px-4 py-2 mt-3.5 self-start"
        >
          <Text className="text-xs font-bold text-success-default">
            Discover what this unlocks →
          </Text>
        </TouchableOpacity>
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
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    elevation: 24,
    shadowColor: statusColours.success.solid,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
  },
});
export default ProgressiveUnlockCard;
