/**
 * MessageComposer — Multi-mode message input
 * Text, voice hold-to-record (mocked), attachments, emoji, send.
 */

import React, { useState, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, Platform, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeTokens } from '@/design-system';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Input } from '@/components/Input';
import { ReplyBubble } from './ReplyBubble';
import type { ReplyReference } from '@/types/conversation';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';

interface Props {
  onSend: (text: string) => void;
  onAttachmentPress: () => void;
  onTypingStart?: () => void;
  onTypingEnd?: () => void;
  replyTo?: ReplyReference;
  onClearReply?: () => void;
  disabled?: boolean;
}

export function MessageComposer({
  onSend,
  onAttachmentPress,
  onTypingStart,
  onTypingEnd,
  replyTo,
  onClearReply,
  disabled = false,
}: Props) {
  const tokens = useThemeTokens();
  const [text, setText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const insets = useSafeAreaInsets();
  const typingRef = useRef(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTextChange = useCallback((value: string) => {
    setText(value);

    // Emit typing events with debounce
    if (!typingRef.current) {
      typingRef.current = true;
      onTypingStart?.();
    }

    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      typingRef.current = false;
      onTypingEnd?.();
    }, 1500);
  }, [onTypingStart, onTypingEnd]);

  const handleSend = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;

    // Clear typing
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingRef.current = false;
    onTypingEnd?.();

    onSend(trimmed);
    setText('');
    Keyboard.dismiss();
  }, [text, disabled, onSend, onTypingEnd]);

  const canSend = text.trim().length > 0;

  return (
    // The bar spans the screen, pinned under the thread; its rows sit on the screen gutter.
    <Gutter
      style={{
        backgroundColor: tokens.color.surface.card,
        borderTopWidth: 1,
        borderTopColor: tokens.color.neutral[200],
        paddingBottom: Platform.OS === 'ios' ? insets.bottom + 4 : 8,
      }}
    >
      {/* Reply preview */}
      {replyTo && (
        <View className="flex-row items-center pt-3 pb-1">
          <Card variant="inset" padding="none" className="flex-1 px-3 py-2">
            <View className="flex-row items-center gap-1 mb-0.5">
              <Icon name="arrow-undo-outline" size="xs" tone="warning" />
              <Text className="text-[11px] font-bold text-warning-default">Replying to {replyTo.senderName}</Text>
            </View>
            <Text className="text-xs text-content-tertiary" numberOfLines={1}>{replyTo.previewText}</Text>
          </Card>
          <TouchableOpacity
            onPress={onClearReply}
            className="ml-2 p-2"
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Cancel reply"
          >
            <Icon name="close" size="sm" tone="faint" />
          </TouchableOpacity>
        </View>
      )}

      {/* Input row */}
      <View className="flex-row items-end pt-2 gap-2">
        {/* Attachment button */}
        <IconButton
          icon="attach"
          label="Add an attachment"
          variant="neutral"
          size="md"
          className="border border-subtle mb-0.5"
          onPress={onAttachmentPress}
        />

        {/* Text input */}
        <Input
          testID="message-composer"
          value={text}
          onChangeText={handleTextChange}
          placeholder="Message..."
          // The composer had no label at all, so the one field on the
          // messaging critical path announced itself as an unnamed input.
          accessibilityLabel="Message"
          multiline
          size="sm"
          rows={1}
          maxRows={4}
          editable={!disabled}
          returnKeyType="default"
          // Return adds a line and the send button sends. React Native 0.89
          // removed `blurOnSubmit`, which said this as `false`.
          submitBehavior="newline"
          className="flex-1"
        />

        {/* Send or voice */}
        {canSend ? (
          <IconButton
            icon="arrow-up"
            label="Send message"
            variant="primary"
            size="md"
            className="mb-0.5"
            onPress={handleSend}
          />
        ) : (
          <IconButton
            icon={isRecording ? 'stop' : 'mic'}
            label="Hold to record a voice message"
            variant="primary"
            size="md"
            selected={isRecording}
            className="mb-0.5"
            onPressIn={() => setIsRecording(true)}
            onPressOut={() => {
              setIsRecording(false);
              // Mock: show toast that recording is demo-only
            }}
          />
        )}
      </View>

      {isRecording && (
        <View className="flex-row items-center justify-center py-2">
          <View className="w-2 h-2 rounded-full bg-error-solid mr-2" />
          <Text className="text-xs font-bold text-error-default">Recording... Slide left to cancel</Text>
        </View>
      )}
    </Gutter>
  );
}
