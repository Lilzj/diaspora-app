/**
 * ReadReceipt — Message delivery/read status icons
 * Only shown to the sender.
 */

import React from 'react';
import type { MessageStatus } from '@/types/conversation';
import { palettes } from '@/design-system/tokens';
import { Icon } from '@/components/Icon';

interface Props {
  status: MessageStatus;
  /** An icon size. 16 px, the smallest, is the floor: the ticks were 9 to 13 px glyphs. */
  size?: 'xs' | 'sm' | 'md';
  /**
   * The colour of the text the receipt sits in: a message bubble passes its own.
   * Read keeps its teal, because colour is all that tells it from delivered.
   */
  color?: string;
}

/** The ticks are the only thing on screen that says how far a message got, so each is named. */
export function ReadReceipt({ status, size = 'xs', color }: Props) {
  if (status === 'queued' || status === 'sending') {
    return <Icon name="hourglass-outline" size={size} tone="faint" color={color} accessibilityLabel="Sending" />;
  }
  if (status === 'failed') {
    return <Icon name="warning-outline" size={size} tone="error" accessibilityLabel="Not sent" />;
  }
  if (status === 'sent') {
    return <Icon name="checkmark" size={size} tone="faint" color={color} accessibilityLabel="Sent" />;
  }
  if (status === 'delivered') {
    return <Icon name="checkmark-done" size={size} tone="faint" color={color} accessibilityLabel="Delivered" />;
  }
  if (status === 'read') {
    // On a fill, the own bubble's amber, the ticks take the fill's ink: teal there
    // was 2.2:1 (VI-079). Read then differs from delivered by its glyph, not colour alone.
    return color ? (
      <Icon name="checkmark-done-circle" size={size} color={color} accessibilityLabel="Read" />
    ) : (
      <Icon name="checkmark-done" size={size} color={palettes.secondary[500]} accessibilityLabel="Read" />
    );
  }
  return null;
}
