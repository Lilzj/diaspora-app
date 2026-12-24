/**
 * PagePhoto — a picture on the page of an event, an organisation, a guide or a
 * business.
 *
 * Most of these pages are open to anybody, and so are their pictures, at an
 * address that needs no token. An event for members only, a private
 * organisation and a draft are not, and an image tag cannot say who is asking:
 * the server refuses the picture, and these pages showed an empty box
 * (24 Dec 2026). `ReaderPhoto` then asks for a link signed for the reader.
 *
 * The open address is tried first, because it is one request and a link is two.
 * The page's own visibility is not read for this. That would be a second copy of
 * the server's rule, and it would miss a page that was put away or taken down.
 */

import React from 'react';
import { View } from 'react-native';
import { ReaderPhoto, type PhotoLook } from '@/components/ReaderPhoto';
import { isMediaId, photoUriOf, type MediaImageVariant } from '@/lib/platform/media-url';

interface PagePhotoProps extends PhotoLook {
  /** A media identifier, as the server sends it, or an address in development data. Nothing where there is no picture. */
  photo: string | null | undefined;
  /** Which size to ask the open address for. */
  variant?: MediaImageVariant;
}

export function PagePhoto({ photo, variant = 'original', ...look }: PagePhotoProps) {
  // Its place is kept and nothing is said: this page has no such picture, which is not a picture that is missing.
  if (!photo) return <View style={look.style} />;

  return <ReaderPhoto uri={photoUriOf(photo, variant)} mediaId={isMediaId(photo) ? photo.trim() : null} {...look} />;
}
