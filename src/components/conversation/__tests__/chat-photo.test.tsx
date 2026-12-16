// ─────────────────────────────────────────────────────────────────────────────
// Drawing a photograph sent in a conversation (16 Dec 2026)
//
// A chat photo is private to the people in the conversation. The anonymous
// media address that listing cards use answers "not found" for it, so a bubble
// or a gallery cell built on it would draw an empty box for a photo that was
// sent. It is drawn from a link signed for the reader, or, for the sender, from
// the file on their phone.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Image } from 'expo-image';
import { ThemeProvider } from '@/design-system';
import { createSignedUrl } from '@/lib/api/media-api';
import { chatPhotoHeight, chatPhotoSource, isDeviceFile } from '@/lib/domain/chat-photo';
import { MessageBubble } from '../MessageBubble';
import type { Message } from '@/types/conversation';

jest.mock('@/lib/api/media-api', () => ({
  ...jest.requireActual('@/lib/api/media-api'),
  createSignedUrl: jest.fn(),
}));

const ASSET = '01a0b0b0-0000-7000-8000-0000000000f1';
const SIGNED = `https://api.example.test/v1/media/${ASSET}/content?exp=1&sig=abc`;
const sign = createSignedUrl as jest.Mock;

function photoMessage(overrides: Partial<Message> = {}, url?: string): Message {
  return {
    messageId: 'm-photo',
    conversationId: 'c1',
    senderId: 'user-david',
    senderName: 'David Mensah',
    type: 'image',
    attachment: {
      attachmentId: 'a-photo',
      type: 'image',
      uploadState: 'completed',
      mediaAssetId: ASSET,
      url,
      width: 1200,
      height: 1600,
      createdAt: '2026-12-16T15:00:00.000Z',
    },
    delivery: { status: 'read' },
    createdAt: '2026-12-16T15:00:00.000Z',
    ...overrides,
  };
}

function drawn(): string | undefined {
  return (screen.UNSAFE_getByType(Image).props as { source?: { uri?: string } }).source?.uri;
}

beforeEach(() => {
  sign.mockReset();
});

describe('where a chat photo is', () => {
  it('prefers the file on this phone, then an address the server gave, then a media id to sign', () => {
    expect(chatPhotoSource({ url: 'file:///cache/one.jpg', mediaAssetId: ASSET })).toEqual({ kind: 'device', uri: 'file:///cache/one.jpg' });
    expect(chatPhotoSource({ url: 'content://media/42', mediaAssetId: ASSET })).toEqual({ kind: 'device', uri: 'content://media/42' });
    expect(chatPhotoSource({ url: SIGNED, mediaAssetId: ASSET })).toEqual({ kind: 'remote', uri: SIGNED });
    expect(chatPhotoSource({ url: null, mediaAssetId: ASSET })).toEqual({ kind: 'sign', mediaId: ASSET });
    expect(chatPhotoSource({ url: undefined, mediaAssetId: 'not-an-id' })).toEqual({ kind: 'none' });
  });

  it('knows a device file from an address', () => {
    expect(isDeviceFile('file:///x.jpg')).toBe(true);
    expect(isDeviceFile('ph://ABC')).toBe(true);
    expect(isDeviceFile('https://x/y.jpg')).toBe(false);
    expect(isDeviceFile(undefined)).toBe(false);
  });

  it('draws a photo at its own shape, held between a letterbox and a column', () => {
    expect(chatPhotoHeight(1200, 1600)).toBe(293);
    expect(chatPhotoHeight(4000, 1000)).toBe(130);
    expect(chatPhotoHeight(1000, 4000)).toBe(300);
    expect(chatPhotoHeight(undefined, undefined)).toBe(170);
  });
});

describe('a photo in a message bubble', () => {
  it('is drawn from a link signed for the reader, never from the anonymous address', async () => {
    sign.mockResolvedValue({ mediaId: ASSET, url: SIGNED, variant: 'original', expiresAt: '2026-12-16T16:00:00.000Z' });

    render(
      <ThemeProvider>
        <MessageBubble message={photoMessage()} isCurrentUser={false} />
      </ThemeProvider>
    );

    expect(screen.getByLabelText('Loading photo')).toBeTruthy();
    await waitFor(() => expect(drawn()).toBe(SIGNED));
    expect(sign).toHaveBeenCalledWith(ASSET);
  });

  it('is drawn from the sender’s own file without asking for a link', () => {
    render(
      <ThemeProvider>
        <MessageBubble message={photoMessage({ senderId: 'me' }, 'file:///cache/one.jpg')} isCurrentUser />
      </ThemeProvider>
    );

    expect(drawn()).toBe('file:///cache/one.jpg');
    expect(sign).not.toHaveBeenCalled();
  });

  it('falls back to the copy signed for the reader when the file on this phone will not open', async () => {
    sign.mockResolvedValue({ mediaId: ASSET, url: SIGNED, variant: 'original', expiresAt: '2026-12-16T16:00:00.000Z' });

    render(
      <ThemeProvider>
        <MessageBubble message={photoMessage({ senderId: 'me' }, 'file:///cache/cleared.jpg')} isCurrentUser />
      </ThemeProvider>
    );

    expect(drawn()).toBe('file:///cache/cleared.jpg');
    fireEvent(screen.UNSAFE_getByType(Image), 'error');

    await waitFor(() => expect(drawn()).toBe(SIGNED));
    expect(sign).toHaveBeenCalledWith(ASSET);
  });

  it('says it did not load when no link could be made, and a tap asks again', async () => {
    sign
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ mediaId: ASSET, url: SIGNED, variant: 'original', expiresAt: '2026-12-16T16:00:00.000Z' });

    render(
      <ThemeProvider>
        <MessageBubble message={photoMessage()} isCurrentUser={false} />
      </ThemeProvider>
    );

    const again = await screen.findByLabelText('Photo did not load. Tap to try again');
    fireEvent.press(again);

    await waitFor(() => expect(drawn()).toBe(SIGNED));
    expect(sign).toHaveBeenCalledTimes(2);
  });
});

describe('a message that did not go', () => {
  const failed = (): Message => ({
    messageId: 'local-1',
    conversationId: 'c1',
    senderId: 'me',
    senderName: 'Aisha Okonkwo',
    type: 'text',
    text: 'Still available?',
    delivery: { status: 'failed' },
    createdAt: '2026-12-16T15:00:00.000Z',
    localId: 'local-1',
  });

  it('offers a tap only when something will answer it', () => {
    render(
      <ThemeProvider>
        <MessageBubble message={failed()} isCurrentUser />
      </ThemeProvider>
    );

    expect(screen.getByText('Not sent.')).toBeTruthy();
    expect(screen.queryByText(/tap/i)).toBeNull();
  });

  it('is sent again by a tap on it', () => {
    const onRetry = jest.fn();
    render(
      <ThemeProvider>
        <MessageBubble message={failed()} isCurrentUser onRetry={onRetry} />
      </ThemeProvider>
    );

    fireEvent.press(screen.getByText('Not sent. Tap to try again.'));

    expect(onRetry).toHaveBeenCalledWith(expect.objectContaining({ localId: 'local-1' }));
  });
});
