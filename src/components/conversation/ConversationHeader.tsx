/**
 * ConversationHeader — Top bar for the conversation screen
 *
 * Its own bar rather than `ScreenHeader`: the other person's avatar, name and
 * presence are its title. It is built from the same pieces, though: back and
 * options are `IconButton`s at `lg`, it sits on the card surface with a
 * hairline under it, and it pads the status bar itself, on both platforms, so
 * the screen's `SafeAreaView` leaves the top out (Wave 2f).
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { IconButton } from '@/components/IconButton';
import { useScreenGutter } from '@/components/layout/gutter';
import { StatusPill } from '@/components/StatusPill';
import { OnlineIndicator } from './OnlineIndicator';
import type { Conversation } from '@/types/conversation';
import {
  conversationInitials,
  conversationSubtitle,
  conversationTitle,
  otherParticipant,
} from '@/lib/platform/conversation-title';
import { backOr } from '@/lib/platform/navigation';

interface Props {
  conversation: Conversation;
  onInfoPress?: () => void;
  onMorePress?: () => void;
}

/** How far in from its edge an `lg` IconButton draws its glyph: a 24 dp icon centred in 48 dp. */
const BUTTON_GLYPH_INSET = 12;

export function ConversationHeader({ conversation, onInfoPress, onMorePress }: Props) {
  // The context rather than `useSafeAreaInsets()`, as in ScreenHeader: drawn
  // without a provider, as tests do, the bar gets no inset instead of an error.
  const insetTop = React.useContext(SafeAreaInsetsContext)?.top ?? 0;
  // The back and options glyphs sit on the screen gutter. On a phone that is
  // 8 dp of padding, ScreenHeader's `px-2`; on a wider window the bar's buttons
  // stay over the thread's content column.
  const gutter = useScreenGutter();
  const other = otherParticipant(conversation);

  // **Not every conversation has another person in it.** Messaging an
  // organisation addresses the organisation, which is not a user and so is not
  // a participant — this said "Unknown" with a "?" avatar, directly above a
  // card displaying the organisation's name.
  const title = conversationTitle(conversation);
  const subtitle = conversationSubtitle(conversation);
  const initials = conversationInitials(conversation);

  return (
    <View style={[{ paddingTop: insetTop }, styles.bar]} className="bg-surface-card border-subtle">
      <View className="min-h-14 flex-row items-center" style={{ paddingHorizontal: gutter - BUTTON_GLYPH_INSET }}>
        <IconButton icon="arrow-back" label="Go back" size="lg" onPress={() => backOr()} />

        {/* Avatar + presence */}
        <TouchableOpacity onPress={onInfoPress} activeOpacity={0.8} className="relative ml-1 mr-3">
          <View className="w-10 h-10 rounded-full bg-surface-muted border border-subtle items-center justify-center overflow-hidden">
            {other?.avatarUrl ? (
              <Image source={{ uri: other.avatarUrl }} style={{ width: 40, height: 40 }} contentFit="cover" />
            ) : (
              <Text className="text-sm font-bold text-warning-default">{initials}</Text>
            )}
          </View>
          {other && (
            <View className="absolute bottom-0 right-0">
              <OnlineIndicator userId={other.userId} size="sm" />
            </View>
          )}
        </TouchableOpacity>

        {/* Name + status */}
        <TouchableOpacity onPress={onInfoPress} activeOpacity={0.8} className="flex-1">
          <View className="flex-row items-center">
            <Text className="text-base font-bold text-content-primary mr-1.5" numberOfLines={1}>
              {title}
            </Text>
            {other?.trust.isVerified && (
              <StatusPill tone="positive" label="Verified" icon="checkmark-circle" size="sm" className="self-center" />
            )}
          </View>
          {other ? (
            <View className="flex-row items-center mt-0.5">
              <OnlineIndicator userId={other.userId} size="sm" showLabel />
            </View>
          ) : subtitle ? (
            // An organisation has no presence to report. What it is says more
            // than an empty row would.
            <Text className="text-[11px] font-semibold text-content-muted mt-0.5" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </TouchableOpacity>

        <IconButton icon="ellipsis-vertical" label="Conversation options" size="lg" onPress={onMorePress} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
});
