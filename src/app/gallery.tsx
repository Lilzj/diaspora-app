import React, { useState } from 'react';
import { Text, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndFlatList } from '@/components/ScrollEndNavigationMenu';
import { Image } from 'expo-image';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';

export default function GalleryScreen() {
  const { width } = useWindowDimensions();
  const { images, index } = useLocalSearchParams<{ images: string; index: string }>();
  // Blanks dropped: `''.split(',')` is one empty name, which drew one black photograph.
  const imageList = (images ?? '').split(',').map((uri) => uri.trim()).filter(Boolean);
  // A number in range, or the first. "abc" was NaN, and the count read "NaN of 3".
  const asked = Number.parseInt(index ?? '0', 10);
  const initialIndex = Number.isFinite(asked) ? Math.min(Math.max(asked, 0), Math.max(imageList.length - 1, 0)) : 0;
  // The photograph on screen. The count was written once, from the link, so it
  // said "1 of 3" whichever one was showing.
  const [shown, setShown] = useState(initialIndex);

  // Opened with nothing to show, it was a black screen reading "1 of 0" (VI-043).
  if (imageList.length === 0) {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-background">
        <ScreenHeader title="Photos" />
        <EmptyState
          layout="screen"
          icon="images-outline"
          title="No photos to show"
          message="The link that opened this named no photos."
        />
      </SafeAreaView>
    );
  }

  const onPageEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(event.nativeEvent.contentOffset.x / width);
    setShown(Math.min(Math.max(page, 0), imageList.length - 1));
  };

  return (
    // The viewer runs up under the status bar and the header floats over it,
    // padding the status bar itself. The count sits under the images, clear of both.
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-black">
      <ScrollEndFlatList
        data={imageList}
        keyExtractor={(_, i) => String(i)}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={initialIndex}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onMomentumScrollEnd={onPageEnd}
        renderItem={({ item }) => (
          <Image
            source={{ uri: item }}
            style={{ width, height: '100%' }}
            contentFit="contain"
          />
        )}
      />

      <Text className="text-white text-sm text-center py-3" accessibilityLiveRegion="polite">
        {shown + 1} of {imageList.length}
      </Text>

      <ScreenHeader transparent />
    </SafeAreaView>
  );
}
