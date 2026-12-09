import React from 'react';
import { View, Text, TouchableOpacity, Image, Pressable, StyleSheet, type GestureResponderEvent } from 'react-native';
import { useExploreStore } from '@/store/explore';
import { Tutorial } from '@/types/explore';
import { router } from 'expo-router';
import { Icon } from '@/components/Icon';
import { fixedColours } from '@/design-system';

interface TutorialCardProps {
  tutorial: Tutorial;
  variant?: 'grid' | 'list';
}

export const TutorialCard: React.FC<TutorialCardProps> = ({
  tutorial,
  variant = 'list',
}) => {
  const completedTutorials = useExploreStore((state) => state.completedTutorials);
  const bookmarks = useExploreStore((state) => state.bookmarks);
  const toggleSaveTutorial = useExploreStore((state) => state.toggleSaveTutorial);
  const viewTutorial = useExploreStore((state) => state.viewTutorial);

  const isCompleted = completedTutorials.includes(tutorial.id);
  const isBookmarked = bookmarks.includes(tutorial.id);

  const handlePress = () => {
    // Record view in recentlyViewed queue
    void viewTutorial(tutorial.id);
    router.push(`/explore/tutorial/${tutorial.id}`);
  };

  const handleBookmark = (e: GestureResponderEvent) => {
    e.stopPropagation();
    void toggleSaveTutorial(tutorial.id);
  };

  // Box and words separately: a text colour on the badge's View never reached
  // its Text (React Native does not cascade it), so the label rendered black —
  // invisible on a dark card (visual audit VI-077).
  const difficultyTone = {
    Beginner: { box: 'bg-surface-muted border-success-default/10', text: 'text-success-default' },
    Intermediate: { box: 'bg-surface-muted border-warning-default/10', text: 'text-warning-default' },
    Advanced: { box: 'bg-surface-muted border-info-default/10', text: 'text-info-default' },
  };

  if (variant === 'grid') {
    return (
      <View
        className="bg-surface-card border border-subtle rounded-3xl overflow-hidden shadow-sm flex-col w-[170px] m-1.5 relative"
      >
        {/* Sibling 1: Absolute fill pressable for the whole card click */}
        <Pressable
          onPress={handlePress}
          style={[StyleSheet.absoluteFill, { zIndex: 1 }]}
          accessibilityRole="button"
          accessibilityLabel={`${tutorial.title}, ${tutorial.difficulty} tutorial, ${tutorial.readingTimeMinutes} minutes. ${isCompleted ? 'Completed' : 'Not completed'}`}
        />

        {/* Card Visual Contents */}
        <View className="flex-1 flex-col">
          {/* Cover image if available */}
          <View className="relative h-24 bg-surface-muted">
            {tutorial.imageUrl ? (
              <Image
                source={{ uri: tutorial.imageUrl }}
                className="w-full h-full object-cover"
              />
            ) : (
              <View className="w-full h-full items-center justify-center bg-surface-muted">
                <Icon name="book-outline" size="md" tone="primary" />
              </View>
            )}

            {/* Completion checkmark overlay */}
            {isCompleted && (
              <View className="absolute top-2 left-2 bg-success-solid rounded-full w-5 h-5 items-center justify-center border border-white shadow-sm">
                <Icon name="checkmark" size="xs" color={fixedColours.white} />
              </View>
            )}
          </View>

          {/* Text Details */}
          <View className="p-3.5 flex-1 justify-between">
            <Text
              className="text-xs font-bold text-content-primary leading-snug mb-2"
              numberOfLines={2}
            >
              {tutorial.title}
            </Text>

            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1">
                <Icon name="timer-outline" size="xs" tone="muted" />
                <Text className="text-[11px] text-content-muted font-bold">{tutorial.readingTimeMinutes} min</Text>
              </View>
              <View className={`px-1.5 py-0.5 rounded border ${difficultyTone[tutorial.difficulty].box}`}>
                <Text className={`text-[11px] font-bold ${difficultyTone[tutorial.difficulty].text}`}>{tutorial.difficulty}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Sibling 2: High-layered absolute positioned bookmark overlay */}
        <TouchableOpacity
          onPress={handleBookmark}
          className="absolute top-2 right-2 bg-surface-card/80 rounded-full w-7 h-7 items-center justify-center border border-faint"
          style={{ zIndex: 10 }}
          accessibilityRole="button"
          accessibilityLabel={isBookmarked ? 'Remove bookmark' : 'Bookmark tutorial'}
        >
          <Icon name={isBookmarked ? 'bookmark' : 'bookmark-outline'} size="xs" tone="primary" />
        </TouchableOpacity>
      </View>
    );
  }

  // List Layout variant
  return (
    <View
      className="bg-surface-card border border-subtle rounded-3xl p-4 mb-3 flex-row items-center justify-between shadow-sm relative"
    >
      {/* Sibling 1: Absolute fill pressable for the whole card click */}
      <Pressable
        onPress={handlePress}
        style={[StyleSheet.absoluteFill, { zIndex: 1 }]}
        accessibilityRole="button"
        accessibilityLabel={`${tutorial.title}, ${tutorial.difficulty} tutorial, ${tutorial.readingTimeMinutes} minutes. ${isCompleted ? 'Completed' : 'Not completed'}`}
      />

      <View className="flex-1 mr-4">
        {/* Top Badging row */}
        <View className="flex-row items-center gap-1.5 mb-1.5">
          {isCompleted && (
            <View className="flex-row items-center gap-1 bg-surface-muted px-2 py-0.5 rounded">
              <Icon name="checkmark-circle" size="xs" tone="success" />
              <Text className="text-[11px] text-success-default font-bold">COMPLETED</Text>
            </View>
          )}
          <View className={`px-1.5 py-0.5 rounded border ${difficultyTone[tutorial.difficulty].box}`}>
            <Text className={`text-[11px] font-bold ${difficultyTone[tutorial.difficulty].text}`}>{tutorial.difficulty}</Text>
          </View>
          <Text className="text-[11px] text-content-faint font-semibold">·</Text>
          <Icon name="timer-outline" size="xs" tone="faint" />
          <Text className="text-[11px] text-content-faint font-semibold">{tutorial.readingTimeMinutes} min read</Text>
        </View>

        {/* Title & Summary */}
        <Text className="text-sm font-bold text-content-primary leading-snug mb-1">
          {tutorial.title}
        </Text>
        <Text className="text-xs text-content-faint leading-relaxed" numberOfLines={2}>
          {tutorial.summary}
        </Text>
      </View>

      {/* Sibling 2: High-layered bookmark Action button */}
      <TouchableOpacity
        onPress={handleBookmark}
        className="w-10 h-10 items-center justify-center bg-surface-background rounded-xl border border-subtle"
        style={{ zIndex: 10 }}
        accessibilityRole="button"
        accessibilityLabel={isBookmarked ? 'Remove bookmark' : 'Bookmark tutorial'}
      >
        <Icon name={isBookmarked ? 'bookmark' : 'bookmark-outline'} size="xs" tone="primary" />
      </TouchableOpacity>
    </View>
  );
};

export default TutorialCard;
