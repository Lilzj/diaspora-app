// ─────────────────────────────────────────────────────────────────────────────
// Sending a photo in a conversation (16 Dec 2026)
//
// The chat screen answered a chosen photo with "Not sent: photos cannot be sent
// in a message yet". The server could hold a message's attachment, but nothing
// let the person it was sent to read it, and nothing kept it past the next day's
// sweep. The server now does both (`ConversationMessageMediaPolicy`,
// `ConversationMediaClaimer`), and this is the device's half: the photo shows at
// once from the file, is uploaded once, and is sent under one id however many
// times it is tried.
//
// Also here: "Failed to send. Tap to retry." had nothing listening. A retry now
// goes under the id the message was first sent with, which the server dedupes.
// ─────────────────────────────────────────────────────────────────────────────

import { apiClient } from '@/lib/transport/apiClient';
import { uploadDirect } from '@/lib/api/media-api';
import { ConversationHub } from '@/lib/transport/conversation-hub';
import { useConversationStore } from '@/store/conversation';
import type { Conversation, Message, ThreadMessage } from '@/types/conversation';

jest.mock('@/lib/transport/realtime', () => ({
  conversationGroup: (id: string) => `conversation:${id}`,
  getRealtimeClient: () => ({ simulateDeliveryProgression: jest.fn() }),
}));

jest.mock('@/store/auth', () => ({
  useAuthStore: { getState: () => ({ user: { userId: '01a0576f-2c1d-7f00-8000-0000000000a1', fullName: 'Aisha Okonkwo' } }) },
}));

jest.mock('@/lib/transport/apiClient', () => ({
  API_BASE_URL: 'https://api.example.test/v1',
  apiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

jest.mock('@/providers/notification-provider', () => ({ showAlertOutsideReact: jest.fn() }));

jest.mock('@/lib/api/media-api', () => ({
  ...jest.requireActual('@/lib/api/media-api'),
  uploadDirect: jest.fn(),
}));

const CONVERSATION = '01a0a1b2-0000-7000-8000-00000000c001';
const AISHA = '01a0576f-2c1d-7f00-8000-0000000000a1';
const DAVID = '01a05770-33f2-7600-8000-0000000000da';
const ASSET = '01a0b0b0-0000-7000-8000-0000000000f1';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const post = apiClient.post as jest.Mock;
const get = apiClient.get as jest.Mock;
const upload = uploadDirect as jest.Mock;

const PHOTO = { uri: 'file:///cache/ImagePicker/one.jpg', mimeType: 'image/jpeg', fileSize: 2_400_000, width: 3000, height: 4000 };

function thread(): ThreadMessage[] {
  return useConversationStore.getState().messages[CONVERSATION] ?? [];
}

/** What the server answers a send with: the message, with no address on its photo. */
function confirmation(body: { localId: string; attachment?: { attachmentId: string; mediaAssetId: string } }, id: string) {
  const message: Message = {
    messageId: id,
    conversationId: CONVERSATION,
    senderId: AISHA,
    senderName: 'Aisha Okonkwo',
    type: body.attachment ? 'image' : 'text',
    attachment: body.attachment
      ? {
          attachmentId: body.attachment.attachmentId,
          type: 'image',
          uploadState: 'completed',
          mediaAssetId: body.attachment.mediaAssetId,
          createdAt: '2026-12-16T15:00:00.000Z',
        }
      : undefined,
    delivery: { status: 'sent' },
    createdAt: '2026-12-16T15:00:00.000Z',
    localId: body.localId,
  };
  return { data: { data: message } };
}

function asset(mediaId = ASSET) {
  return { mediaId, contentType: 'image/jpeg', sizeBytes: 310_000, status: 'processing', metadata: { width: 1200, height: 1600 } };
}

beforeEach(() => {
  post.mockReset();
  get.mockReset();
  upload.mockReset();
  useConversationStore.setState({
    conversations: [
      {
        conversationId: CONVERSATION,
        participants: [
          { userId: AISHA, displayName: 'Aisha Okonkwo', isCurrentUser: true, trust: { isVerified: true } },
          { userId: DAVID, displayName: 'David Mensah', isCurrentUser: false, trust: { isVerified: true } },
        ],
      } as Conversation,
    ],
    messages: { [CONVERSATION]: [] },
  });
});

describe('a photo is sent', () => {
  it('appears at once, drawn from the file on this phone, before the upload has finished', async () => {
    let finishUpload: (value: unknown) => void = () => {};
    upload.mockReturnValue(new Promise((resolve) => { finishUpload = resolve; }));
    post.mockImplementation(async (_url: string, body: Parameters<typeof confirmation>[0]) => confirmation(body, 'm-1'));

    const sending = ConversationHub.sendPhotos(CONVERSATION, [PHOTO]);

    expect(thread()).toHaveLength(1);
    expect(thread()[0]).toMatchObject({
      type: 'image',
      senderId: AISHA,
      isOptimistic: true,
      delivery: { status: 'sending' },
      attachment: { type: 'image', url: PHOTO.uri, width: 3000, height: 4000 },
    });

    finishUpload(asset());
    await sending;
  });

  it('is uploaded, then sent with its media id and never with the address on this phone', async () => {
    upload.mockResolvedValue(asset());
    post.mockImplementation(async (_url: string, body: Parameters<typeof confirmation>[0]) => confirmation(body, 'm-1'));

    await ConversationHub.sendPhotos(CONVERSATION, [PHOTO]);

    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({ uri: PHOTO.uri, name: 'one.jpg', mimeType: 'image/jpeg' }),
      { kind: 'image' }
    );
    const [url, body] = post.mock.calls[0];
    expect(url).toBe(`/conversations/${CONVERSATION}/messages`);
    expect(body.type).toBe('image');
    expect(body.localId).toMatch(/^local-/);
    expect(body.attachment).toEqual({
      attachmentId: expect.stringMatching(GUID),
      type: 'image',
      mediaAssetId: ASSET,
      mimeType: 'image/jpeg',
      sizeBytes: 310_000,
      // The uploaded photo's own size: the upload shrinks a large one.
      width: 1200,
      height: 1600,
    });
    expect(JSON.stringify(body)).not.toContain('file://');
  });

  it('still shows the sender their own file once it is sent, where the server gives no address', async () => {
    upload.mockResolvedValue(asset());
    post.mockImplementation(async (_url: string, body: Parameters<typeof confirmation>[0]) => confirmation(body, 'm-1'));

    await ConversationHub.sendPhotos(CONVERSATION, [PHOTO]);

    expect(thread()).toHaveLength(1);
    expect(thread()[0]).toMatchObject({ messageId: 'm-1', isOptimistic: false, delivery: { status: 'sent' } });
    expect(thread()[0].attachment).toMatchObject({ mediaAssetId: ASSET, url: PHOTO.uri });
  });

  it('sends several photos in the order they were chosen, one message and one id each, quoting a reply on the first', async () => {
    upload
      .mockResolvedValueOnce(asset('01a0b0b0-0000-7000-8000-0000000000a1'))
      .mockResolvedValueOnce(asset('01a0b0b0-0000-7000-8000-0000000000a2'))
      .mockResolvedValueOnce(asset('01a0b0b0-0000-7000-8000-0000000000a3'));
    let count = 0;
    post.mockImplementation(async (_url: string, body: Parameters<typeof confirmation>[0]) => confirmation(body, `m-${++count}`));

    const photos = ['a', 'b', 'c'].map((name) => ({ ...PHOTO, uri: `file:///cache/${name}.jpg` }));
    await ConversationHub.sendPhotos(CONVERSATION, photos, 'reply-target');

    const bodies = post.mock.calls.map(([, body]) => body);
    expect(bodies.map((body) => body.attachment.mediaAssetId)).toEqual([
      '01a0b0b0-0000-7000-8000-0000000000a1',
      '01a0b0b0-0000-7000-8000-0000000000a2',
      '01a0b0b0-0000-7000-8000-0000000000a3',
    ]);
    expect(new Set(bodies.map((body) => body.localId)).size).toBe(3);
    expect(bodies.map((body) => body.replyToMessageId)).toEqual(['reply-target', undefined, undefined]);
    expect(thread().map((message) => message.messageId)).toEqual(['m-1', 'm-2', 'm-3']);
  });
});

describe('a photo that did not go', () => {
  it('says so when the upload fails, sends nothing, and on a tap uploads and sends under its first id', async () => {
    upload.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(asset());
    post.mockImplementation(async (_url: string, body: Parameters<typeof confirmation>[0]) => confirmation(body, 'm-1'));

    await ConversationHub.sendPhotos(CONVERSATION, [PHOTO]);

    expect(post).not.toHaveBeenCalled();
    expect(thread()[0].delivery.status).toBe('failed');
    const localId = thread()[0].localId!;

    await ConversationHub.retrySend(CONVERSATION, localId);

    expect(upload).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][1].localId).toBe(localId);
    expect(thread()[0]).toMatchObject({ messageId: 'm-1', delivery: { status: 'sent' } });
  });

  it('is not uploaded twice when the upload worked and the send did not', async () => {
    upload.mockResolvedValue(asset());
    post
      .mockRejectedValueOnce(new Error('timeout'))
      .mockImplementationOnce(async (_url: string, body: Parameters<typeof confirmation>[0]) => confirmation(body, 'm-1'));

    await ConversationHub.sendPhotos(CONVERSATION, [PHOTO]);
    expect(thread()[0].delivery.status).toBe('failed');

    await ConversationHub.retrySend(CONVERSATION, thread()[0].localId!);

    expect(upload).toHaveBeenCalledTimes(1);
    const [first, second] = post.mock.calls.map(([, body]) => body);
    // The same message and the same attachment: if the first try reached the
    // server after all, it answers with that message instead of posting another.
    expect(second.localId).toBe(first.localId);
    expect(second.attachment).toEqual(first.attachment);
    expect(thread()).toHaveLength(1);
    expect(thread()[0].delivery.status).toBe('sent');
  });
});

describe('a text message that did not go', () => {
  it('goes again under the id it was first sent with, and a message that did go is left alone', async () => {
    post
      .mockRejectedValueOnce(new Error('timeout'))
      .mockImplementationOnce(async (_url: string, body: Parameters<typeof confirmation>[0]) => confirmation(body, 'm-1'));

    await ConversationHub.sendMessage(CONVERSATION, 'Still available?');
    const localId = thread()[0].localId!;
    expect(thread()[0].delivery.status).toBe('failed');

    await ConversationHub.retrySend(CONVERSATION, localId);
    expect(post.mock.calls.map(([, body]) => body.localId)).toEqual([localId, localId]);
    expect(post.mock.calls[1][1]).toMatchObject({ text: 'Still available?' });
    expect(thread()[0]).toMatchObject({ messageId: 'm-1', delivery: { status: 'sent' } });

    await ConversationHub.retrySend(CONVERSATION, localId);
    expect(post).toHaveBeenCalledTimes(2);
  });
});

describe('the conversation gallery', () => {
  it('keeps a photo’s media id and does not put the anonymous address on it, which refuses a private photo', async () => {
    get.mockResolvedValue({
      data: {
        data: {
          images: [{ attachmentId: 'a1', type: 'image', mediaAssetId: ASSET, url: null, createdAt: '2026-12-16T15:00:00.000Z' }],
          documents: [],
          voice: [],
        },
      },
    });

    const gallery = await ConversationHub.media(CONVERSATION);

    expect(gallery.images).toHaveLength(1);
    expect(gallery.images[0].mediaAssetId).toBe(ASSET);
    expect(gallery.images[0].url ?? null).toBeNull();
  });
});
