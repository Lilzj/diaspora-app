/**
 * MessageBubble — Renders a single message with all variants.
 * Handles: text, image, voice, document, system, verification, deleted.
 * Shows: edit indicator, reply preview, delivery status (sender only).
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { Icon } from '@/components/Icon';
import { ReadReceipt } from './ReadReceipt';
import { ReplyBubble } from './ReplyBubble';
import { ChatPhoto } from './ChatPhoto';
import { CHAT_PHOTO_WIDTH, chatPhotoHeight } from '@/lib/domain/chat-photo';
import { initialsOf } from '@/lib/domain/conversation-identity';
import type { Message } from '@/types/conversation';
import { useThemeTokens } from '@/design-system';
import { palettes } from '@/design-system/tokens';
import { ownBubbleInk } from './own-bubble-ink';
import { Card } from '@/components/Card';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

interface Props {
  message: Message;
  isCurrentUser: boolean;
  showAvatar?: boolean;
  onLongPress?: (message: Message) => void;
  onReplyPress?: (messageId: string) => void;
  onImagePress?: (url: string) => void;
  /**
   * Sends a message that did not go again. Without it a failed message says only
   * that it was not sent: it used to say "Tap to retry" with nothing listening.
   */
  onRetry?: (message: Message) => void;
}

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function formatVoiceDuration(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * A voice note's track: twenty bars of one height, the same for every note.
 *
 * It drew a note's `waveformData`, which no route sends, and otherwise twenty
 * `Math.random()` bars computed during render. So every note showed a waveform
 * that was not its own and changed shape whenever the bubble re-rendered:
 * pressing play was enough. These bars say "voice note" and claim nothing
 * about the recording.
 */
const VOICE_TRACK = Array.from({ length: 20 }, (_, index) => `bar-${index}`);

export function MessageBubble({ message, isCurrentUser, showAvatar = true, onLongPress, onReplyPress, onImagePress, onRetry }: Props) {
  // Which voice note is playing, not whether one is: the thread is a FlashList
  // (FARCH-004), which hands this bubble the next message as one scrolls away,
  // and a flag would have carried "playing" onto a voice note nobody pressed.
  const [playingId, setPlayingId] = useState<string | null>(null);
  const voicePlaying = playingId === message.messageId;
  const tokens = useThemeTokens();
  // Every row spans the thread; its side inset is the screen gutter.
  const gutter = useScreenGutter();
  const retryable = message.delivery.status === 'failed' && Boolean(onRetry);

  // System messages
  if (message.type === 'system') {
    return (
      <Gutter className="items-center my-3">
        <View className="bg-surface-muted border border-subtle px-4 py-1.5 rounded-full">
          <Text className="text-[11px] text-content-muted font-semibold text-center">{message.text}</Text>
        </View>
      </Gutter>
    );
  }

  // Verification messages
  if (message.type === 'verification') {
    return (
      <Gutter className="my-2">
        <Card variant="inset" className="items-center">
          <Icon name="checkmark-circle" size="md" tone="success" style={{ marginBottom: 4 }} />
          <Text className="text-sm font-bold text-success-default text-center">{message.text}</Text>
          <Text className="text-[11px] text-success-default font-semibold mt-1">{formatMessageTime(message.createdAt)}</Text>
        </Card>
      </Gutter>
    );
  }

  // A received bubble follows the scheme; it was a pale grey with dark text in
  // dark mode too (Android UAT, 3 Nov 2026). The member's own stays brand amber,
  // with near-black words (OD-1): white on amber was 2.32:1 (VI-079).
  const bgColor = isCurrentUser ? palettes.primary[500] : tokens.color.neutral[100];
  const textColor = isCurrentUser ? tokens.color.onPrimary : tokens.color.text.primary;
  // The own bubble's quieter words and marks: near-black at 75 % (5.2:1 on amber)
  // and its discs at a tint, as `ownBubbleInk` computes them.
  const own = ownBubbleInk(tokens.color.onPrimary);
  const borderRadius = isCurrentUser
    ? { borderRadius: 20, borderBottomRightRadius: 4 }
    : { borderRadius: 20, borderBottomLeftRadius: 4 };

  return (
    <Pressable
      onLongPress={() => !message.isDeleted && onLongPress?.(message)}
      onPress={retryable ? () => onRetry?.(message) : undefined}
      accessibilityHint={retryable ? 'Sends this message again' : undefined}
      className={`flex-row items-end mb-1 ${isCurrentUser ? 'justify-end' : 'justify-start'}`}
      style={{ paddingHorizontal: gutter }}
    >
      {/* Avatar (other user) */}
      {!isCurrentUser && showAvatar && (
        <View className="w-7 h-7 rounded-full bg-surface-muted border border-subtle items-center justify-center mr-2 mb-1 overflow-hidden">
          {message.senderAvatarUrl ? (
            <Image
              source={{ uri: message.senderAvatarUrl }}
              recyclingKey={message.senderAvatarUrl}
              style={{ width: 28, height: 28 }}
              contentFit="cover"
            />
          ) : (
            // No "?" about a real person. The screen names the author from the
            // conversation's participants; with no name there are no initials.
            <Text className="text-[11px] font-bold text-warning-default">{initialsOf(message.senderName)}</Text>
          )}
        </View>
      )}
      {!isCurrentUser && !showAvatar && <View className="w-7 mr-2" />}

      {/* Bubble */}
      <View style={{ maxWidth: '78%' }}>
        {/* Reply preview */}
        {message.replyTo && (
          <ReplyBubble
            replyTo={message.replyTo}
            isCurrentUser={isCurrentUser}
            onPress={() => onReplyPress?.(message.replyTo!.messageId)}
          />
        )}

        <View style={[{ backgroundColor: bgColor }, borderRadius, { padding: 0, overflow: 'hidden' }]}>
          {/* DELETED */}
          {message.isDeleted && (
            <View className="px-4 py-3">
              <Text style={{ color: isCurrentUser ? own.quiet : tokens.color.text.muted, fontSize: 13, fontStyle: 'italic' }}>
                This message was deleted
              </Text>
            </View>
          )}

          {/* IMAGE */}
          {!message.isDeleted && message.type === 'image' && message.attachment?.type === 'image' && (
            <TouchableOpacity
              onPress={() => onImagePress?.(message.attachment?.url || '')}
              disabled={!onImagePress}
              activeOpacity={0.9}
            >
              {/* Private to the conversation, so drawn from a signed link or from the sender's own
                  file, never from the anonymous media address (chat-photo.ts). */}
              <ChatPhoto
                attachment={message.attachment}
                style={{
                  width: CHAT_PHOTO_WIDTH,
                  height: chatPhotoHeight(message.attachment.width, message.attachment.height),
                }}
                testID={`chat-photo-${message.messageId}`}
              />
              {message.text && (
                <Text className="px-3 py-2" style={{ color: textColor, fontSize: 14 }}>{message.text}</Text>
              )}
            </TouchableOpacity>
          )}

          {/* VOICE NOTE */}
          {!message.isDeleted && message.type === 'voice' && message.attachment?.type === 'voice' && (
            <View className="px-4 py-3 flex-row items-center" style={{ minWidth: 160 }}>
              <TouchableOpacity
                onPress={() => setPlayingId(voicePlaying ? null : message.messageId)}
                className="w-9 h-9 rounded-full items-center justify-center mr-3"
                style={{ backgroundColor: isCurrentUser ? own.disc : tokens.color.surface.card }}
                accessibilityRole="button"
                accessibilityLabel={voicePlaying ? 'Pause voice note' : 'Play voice note'}
              >
                {/* The bubble's own ink, on a tint (own) or a neutral disc (received). The received side's disc was amber on every voice note. */}
                <Icon name={voicePlaying ? 'pause' : 'play'} size="xs" color={textColor} />
              </TouchableOpacity>
              <View className="flex-1">
                <View testID="voice-track" className="flex-row items-center h-6 gap-0.5">
                  {VOICE_TRACK.map((key) => (
                    <View
                      key={key}
                      style={{
                        width: 3,
                        height: 10,
                        backgroundColor: isCurrentUser ? own.mark : palettes.primary[500],
                        borderRadius: 2,
                      }}
                    />
                  ))}
                </View>
                <Text style={{ color: isCurrentUser ? own.quiet : tokens.color.text.muted, fontSize: 11, marginTop: 3 }}>
                  {formatVoiceDuration(message.attachment.durationSeconds)}
                </Text>
              </View>
            </View>
          )}

          {/* DOCUMENT */}
          {!message.isDeleted && message.type === 'document' && message.attachment?.type === 'document' && (
            <View className="px-4 py-3 flex-row items-center">
              <View className="w-10 h-10 rounded-xl items-center justify-center mr-3"
                style={{ backgroundColor: isCurrentUser ? own.disc : tokens.color.surface.card }}>
                <Icon name="document-text-outline" size="sm" color={textColor} />
              </View>
              <View className="flex-1">
                <Text style={{ color: textColor, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                  {message.attachment.fileName}
                </Text>
                <Text style={{ color: isCurrentUser ? own.quiet : tokens.color.text.muted, fontSize: 11 }}>
                  {message.attachment.sizeBytes
                    ? `${(message.attachment.sizeBytes / 1024).toFixed(0)} KB`
                    : ''} · PDF
                </Text>
              </View>
            </View>
          )}

          {/* TEXT */}
          {!message.isDeleted && message.type === 'text' && (
            <View className="px-4 py-3">
              <Text style={{ color: textColor, fontSize: 15, lineHeight: 22 }}>{message.text}</Text>
            </View>
          )}

          {/* Timestamp + edit + receipt */}
          <View className={`flex-row items-center px-3 pb-2 ${isCurrentUser ? 'justify-end' : 'justify-start'}`}>
            {message.isEdited && (
              <Text style={{ color: isCurrentUser ? own.quiet : tokens.color.text.muted, fontSize: 11 }} className="mr-1">
                edited
              </Text>
            )}
            <Text style={{ color: isCurrentUser ? own.quiet : tokens.color.text.muted, fontSize: 11 }}>
              {formatMessageTime(message.createdAt)}
            </Text>
            {isCurrentUser && (
              <View className="ml-1.5">
                <ReadReceipt status={message.delivery.status} size="xs" color={textColor} />
              </View>
            )}
          </View>
        </View>

        {/* Sending indicator */}
        {message.delivery.status === 'sending' && (
          <Text className="text-[11px] text-content-muted font-semibold mt-1 text-right">Sending...</Text>
        )}
        {message.delivery.status === 'failed' && (
          <Text className="text-[11px] text-error-default font-bold mt-1 text-right">
            {retryable ? 'Not sent. Tap to try again.' : 'Not sent.'}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
