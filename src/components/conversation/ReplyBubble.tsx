/**
 * ReplyBubble — Quoted reply preview inside a message bubble
 */

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import type { AttachmentType, ReplyReference } from '@/types/conversation';
import { palettes } from '@/design-system/tokens';
import { Icon, type IconName } from '@/components/Icon';

interface Props {
  replyTo: ReplyReference;
  isCurrentUser: boolean;
  onPress?: () => void;
}

/** What a quoted attachment shows in place of its text. Other kinds show the preview text. */
const ATTACHMENT_PREVIEW: Partial<Record<AttachmentType, { icon: IconName; label: string }>> = {
  image: { icon: 'camera-outline', label: 'Photo' },
  voice: { icon: 'mic-outline', label: 'Voice message' },
  document: { icon: 'document-text-outline', label: 'Document' },
};

export function ReplyBubble({ replyTo, onPress }: Props) {
  // One quote on either side. Above the member's own bubble it sits on the page,
  // not on the bubble, and drew translucent white words there: unreadable in light
  // mode (VI-079). It now draws as the received side's does. The author is a word,
  // so it is the brand text colour, not the bar's amber (2.32:1 on white, VI-005).
  const barColor = palettes.primary[500];
  const bgColor = 'rgba(245,147,0,0.08)';
  const subColor = palettes.neutral[500];
  const attachment = replyTo.attachmentType ? ATTACHMENT_PREVIEW[replyTo.attachmentType] : undefined;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      className="rounded-t-2xl mb-0.5 overflow-hidden"
      style={{ backgroundColor: bgColor }}
    >
      <View className="flex-row">
        <View style={{ width: 3, backgroundColor: barColor, borderTopLeftRadius: 20 }} />
        <View className="flex-1 px-3 py-2">
          <Text className="text-content-brand" style={{ fontSize: 11, fontWeight: '700', marginBottom: 1 }}>
            {/* Was `senderName || 'You'`. The server never sends the name, so
                every reply — including one to the other person — said "You". The
                screen now names the quoted author; an unnamed one is not you. */}
            {replyTo.senderName || 'Earlier message'}
          </Text>
          <View className="flex-row items-center gap-1">
            {attachment ? <Icon name={attachment.icon} size="xs" color={subColor} /> : null}
            <Text style={{ color: subColor, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
              {attachment ? attachment.label : replyTo.previewText}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}
