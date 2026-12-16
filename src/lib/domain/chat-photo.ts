// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — where a photograph sent in a conversation is
//
// A chat photograph is private: the server lets the people in the conversation
// read it (`ConversationMessageMediaPolicy`, 16 Dec 2026) and nobody else. So
// the anonymous address listing cards use (`mediaImageUrl`) cannot show it. An
// image tag sends no token, so the private bytes answer "not found" to it.
// What does work is a signed link, minted for the reader a moment before it is
// shown (`useSignedPhotos`).
//
// Three places a photograph can be, in the order they are preferred:
//
//   1. On this device. The sender's own photo, while it uploads and after it is
//      sent, is the file they chose. Showing that costs no request, and it is
//      the only thing there is to show before the upload has finished.
//   2. An address the server gave. `MessageAttachmentResponse.Url` is null by
//      default; a deployment that fills it may be signing it, and a signed link
//      cannot be rebuilt, so it is used as given.
//   3. A media identifier, to be signed for the reader.
// ─────────────────────────────────────────────────────────────────────────────

import { isMediaId } from '@/lib/platform/media-url';

/** Where to get a chat photograph's bytes from. */
export type ChatPhotoSource =
  | { kind: 'device'; uri: string }
  | { kind: 'remote'; uri: string }
  | { kind: 'sign'; mediaId: string }
  | { kind: 'none' };

/** A file on this phone, as the image picker and the camera hand it over. */
export function isDeviceFile(uri: unknown): uri is string {
  return typeof uri === 'string' && /^(file|content|ph|assets-library):/i.test(uri.trim());
}

/** Where a chat photograph's bytes are, from what its attachment carries. */
export function chatPhotoSource(attachment: {
  url?: string | null;
  mediaAssetId?: string | null;
}): ChatPhotoSource {
  const url = typeof attachment.url === 'string' ? attachment.url.trim() : '';

  if (isDeviceFile(url)) return { kind: 'device', uri: url };
  if (/^https?:\/\//i.test(url)) return { kind: 'remote', uri: url };

  return signedSource(attachment);
}

/**
 * The copy the server holds, to be signed for the reader. Also where a photo
 * goes when its preferred address will not load: the cache the picker wrote the
 * file to can be cleared, and a link the server gave can lapse.
 */
export function signedSource(attachment: { mediaAssetId?: string | null }): ChatPhotoSource {
  return isMediaId(attachment.mediaAssetId)
    ? { kind: 'sign', mediaId: attachment.mediaAssetId.trim() }
    : { kind: 'none' };
}

/** The width a photograph is drawn at in a message bubble. */
export const CHAT_PHOTO_WIDTH = 220;

/**
 * The height a photograph is drawn at in a message bubble: its own shape, held
 * between a letterbox and a column, or a plain landscape when its size is not
 * known.
 */
export function chatPhotoHeight(width?: number | null, height?: number | null): number {
  if (!width || !height || width <= 0 || height <= 0) return 170;

  return Math.min(300, Math.max(130, Math.round((CHAT_PHOTO_WIDTH * height) / width)));
}
