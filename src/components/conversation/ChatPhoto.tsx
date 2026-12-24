/**
 * ChatPhoto — a photograph sent in a conversation.
 *
 * A chat photograph is private to the people in the conversation, so it is
 * drawn from a link signed for the reader, or from the file on this phone while
 * it is the sender's own (`chatPhotoSource`). It never uses the anonymous media
 * address: that answers "not found" for a private photo, and an empty box would
 * look like a photo that was never sent.
 */

import React from 'react';
import { ReaderPhoto, type PhotoLook } from '@/components/ReaderPhoto';
import { chatPhotoSource, signedSource } from '@/lib/domain/chat-photo';

interface ChatPhotoProps extends PhotoLook {
  attachment: { url?: string | null; mediaAssetId?: string | null };
}

export function ChatPhoto({ attachment, ...look }: ChatPhotoProps) {
  // The sender's own file, or an address the server gave, that will not load
  // falls back to the copy the server holds, signed for the reader.
  const source = chatPhotoSource(attachment);
  const copy = signedSource(attachment);

  return (
    <ReaderPhoto
      uri={'uri' in source ? source.uri : null}
      mediaId={copy.kind === 'sign' ? copy.mediaId : null}
      {...look}
    />
  );
}
