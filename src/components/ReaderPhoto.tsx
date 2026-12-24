/**
 * ReaderPhoto — a photograph that this reader may see and another may not.
 *
 * An image tag sends no token, so a plain address opens only what anybody may
 * see. This draws `uri` where that opens. Where there is none, or it does not
 * load, it asks for a link signed for the reader and draws that. The server
 * knows who is asking then, and decides: the app keeps no rule of its own about
 * who may see what.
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

/** How a photograph is drawn, whichever kind of page it is on. */
export interface PhotoLook {
  /** Applied to the photograph and to every panel in its place, so the layout never jumps. */
  style: StyleProp<ImageStyle> & StyleProp<ViewStyle>;
  /** Hidden in a small space, where a sentence would not fit. */
  showLabel?: boolean;
  testID?: string;
}

interface ReaderPhotoProps extends PhotoLook {
  /** Where to look first: a file on this phone, or an address. */
  uri: string | null;
  /** The copy the server holds, to be signed for the reader when `uri` is missing or will not load. */
  mediaId: string | null;
}

const NOTHING_TO_SIGN: readonly string[] = [];

export function ReaderPhoto({ uri: address, mediaId, style, showLabel = true, testID }: ReaderPhotoProps) {
  // The addresses that would not load, held by address: a recycled row showing
  // another photo still gets its own try (the reasoning in `ListingPhoto`), and
  // a file that will not open is not tried again by itself.
  const [unloadable, setUnloadable] = useState<readonly string[]>([]);

  const opens = address !== null && !unloadable.includes(address);
  const signed = useSignedPhotos(!opens && mediaId ? [mediaId] : NOTHING_TO_SIGN);

  const uri = opens ? address : (signed.uris[0] ?? null);
  const failed = (uri !== null && unloadable.includes(uri)) || signed.state === 'failed';

  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        recyclingKey={uri}
        style={style}
        contentFit="cover"
        transition={{ duration: 150, skipOnCacheHit: 'all' }}
        accessibilityLabel="Photo"
        accessibilityIgnoresInvertColors
        onError={() => setUnloadable((addresses) => (addresses.includes(uri) ? addresses : [...addresses, uri]))}
        testID={testID}
      />
    );
  }

  if (failed) {
    // A signed link expires and a phone loses signal; neither means the photo is gone.
    const tryAgain = () => {
      setUnloadable([]);
      signed.retry();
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
          <Text className="text-[11px] font-bold text-content-muted mt-1 text-center max-w-[90%]">
            Photo did not load. Tap to try again
          </Text>
        )}
      </Pressable>
    );
  }

  const label = signed.state === 'loading' ? 'Loading photo' : 'Photo unavailable';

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
        <Text className="text-[11px] font-bold uppercase tracking-wider text-content-muted mt-1 text-center">
          {label}
        </Text>
      )}
    </View>
  );
}
