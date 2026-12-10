import React from 'react';
import { Text, Dimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndFlatList } from '@/components/ScrollEndNavigationMenu';
import { Image } from 'expo-image';
import { ScreenHeader } from '@/components/ScreenHeader';

const { width } = Dimensions.get('window');

export default function GalleryScreen() {
  const { images, index } = useLocalSearchParams<{ images: string; index: string }>();
  const imageList = images?.split(',') ?? [];
  const initialIndex = parseInt(index ?? '0', 10);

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
        renderItem={({ item }) => (
          <Image
            source={{ uri: item }}
            style={{ width, height: '100%' }}
            contentFit="contain"
          />
        )}
      />

      <Text className="text-white text-sm text-center py-3">
        {initialIndex + 1} of {imageList.length}
      </Text>

      <ScreenHeader transparent />
    </SafeAreaView>
  );
}
