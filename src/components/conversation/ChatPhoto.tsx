/**
 * ChatPhoto — a photograph sent in a conversation.
 *
 * A chat photograph is private to the people in the conversation, so it is
 * drawn from a link signed for the reader, or from the file on this phone while
 * it is the sender's own (`chatPhotoSource`). It never uses the anonymous media
 * address: that answers "not found" for a private photo, and an empty box would
 * look like a photo that was never sent.
 *
 * Says which of three things is true when there is no picture to draw: the link
 * is being made, the photo did not load (and a tap tries again), or there is no
 * photo to show.
 */

import React, { useState } from 'react';
import { Pressable, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Icon } from '@/components/Icon';
import { useSignedPhotos } from '@/hooks/media';
import { chatPhotoSource, signedSource } from '@/lib/domain/chat-photo';

interface ChatPhotoProps {
  attachment: { url?: string | null; mediaAssetId?: string | null };
  /** Applied to the photograph and to every panel in its place, so the layout never jumps. */
  style: StyleProp<ImageStyle> & StyleProp<ViewStyle>;
  /** Hidden in a gallery cell, where a sentence would not fit. */
  showLabel?: boolean;
  testID?: string;
}

const NOTHING_TO_SIGN: readonly string[] = [];

export function ChatPhoto({ attachment, style, showLabel = true, testID }: ChatPhotoProps) {
  // The addresses that would not load, held by address: a recycled row showing
  // another photo still gets its own try (the reasoning in `ListingPhoto`), and
  // a file that will not open is not tried again by itself.
  const [unloadable, setUnloadable] = useState<readonly string[]>([]);

  const preferred = chatPhotoSource(attachment);
  // The sender's own file, or an address the server gave, that will not load
  // falls back to the copy the server holds, signed for the reader.
  const source = 'uri' in preferred && unloadable.includes(preferred.uri) ? signedSource(attachment) : preferred;
  const signed = useSignedPhotos(source.kind === 'sign' ? [source.mediaId] : NOTHING_TO_SIGN);

  const uri = 'uri' in source ? source.uri : source.kind === 'sign' ? (signed.uris[0] ?? null) : null;
  const failed = (uri !== null && unloadable.includes(uri)) || (source.kind === 'sign' && signed.state === 'failed');

  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        recyclingKey={uri}
        style={style}
        contentFit="cover"
        transition={{ duration: 150, skipOnCacheHit: 'all' }}
        accessibilityLabel="Photo"
        onError={() => setUnloadable((addresses) => (addresses.includes(uri) ? addresses : [...addresses, uri]))}
        testID={testID}
      />
    );
  }

  if (failed) {
    // A signed link expires and a phone loses signal; neither means the photo is gone.
    const tryAgain = () => {
      setUnloadable([]);
      if (source.kind === 'sign') signed.retry();
    };

    return (
      <Pressable
        onPress={tryAgain}
        style={style}
        className="bg-surface-muted items-center justify-center border border-faint"
        accessibilityRole="button"
        accessibilityLabel="Photo did not load. Tap to try again"
        testID={testID}
      >
        <Icon name="refresh-outline" size="sm" tone="faint" />
        {showLabel && (
          <Text className="text-[11px] font-bold text-content-muted mt-1 text-center px-3">
            Photo did not load. Tap to try again
          </Text>
        )}
      </Pressable>
    );
  }

  const loading = source.kind === 'sign' && signed.state === 'loading';
  const label = loading ? 'Loading photo' : 'Photo unavailable';

  return (
    <View
      style={style}
      className="bg-surface-muted items-center justify-center border border-faint"
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      testID={testID}
    >
      <Icon name="image-outline" size="sm" tone="faint" />
      {showLabel && (
        <Text className="text-[11px] font-bold uppercase tracking-wider text-content-muted mt-1">{label}</Text>
      )}
    </View>
  );
}
