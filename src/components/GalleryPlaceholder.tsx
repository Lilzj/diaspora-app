import React from 'react';
import { View, Text } from 'react-native';
import type { ImageStyle, StyleProp, ViewStyle } from 'react-native';

import type { SignedPhotosState } from '@/hooks/media';
import { Button } from './Button';
import { Icon } from './Icon';
import { Gutter } from './layout/gutter';
import { ListingPhoto } from './ListingPhoto';

interface GalleryPlaceholderProps {
  /** Anything but `shown`: with a photograph to show, the gallery shows it. */
  state: Exclude<SignedPhotosState, 'shown'>;
  /** The listing in the screen's own word: "property", "item". */
  noun: string;
  onRetry: () => void;
  style: StyleProp<ImageStyle> & StyleProp<ViewStyle>;
}

/**
 * A listing's gallery with no photograph on it: none were posted, they are on
 * their way, or they did not load. Only the last offers to try again, and none
 * of them says "No photos" about a listing that has some (`useSignedPhotos`).
 */
export function GalleryPlaceholder({ state, noun, onRetry, style }: GalleryPlaceholderProps) {
  if (state !== 'failed') {
    return (
      <ListingPhoto uri={null} style={style} label={state === 'loading' ? 'Loading photos…' : `No photos of this ${noun}`} />
    );
  }

  return (
    <View style={style} className="bg-surface-muted justify-center border border-faint">
      {/* On the gutter: the band runs edge to edge, and what is in it does not. */}
      <Gutter className="items-center">
        <Icon name="cloud-offline-outline" size="sm" tone="faint" />
        <Text className="text-[11px] font-bold uppercase tracking-wider text-content-muted mt-1">
          Photos did not load
        </Text>
        {/* Outline: the page's one primary action is its own (OD-2). */}
        <Button label="Try again" variant="outline" size="sm" fullWidth={false} className="mt-3" onPress={onRetry} />
      </Gutter>
    </View>
  );
}
