/**
 * FloatingNewMessageBadge — "2 new messages" indicator when scrolled up
 */

import React from 'react';
import { Button } from '@/components/Button';

interface Props {
  count: number;
  onPress: () => void;
}

export function FloatingNewMessageBadge({ count, onPress }: Props) {
  if (count <= 0) return null;

  return (
    <Button
      label={`${count} new ${count === 1 ? 'message' : 'messages'}`}
      icon="arrow-down"
      size="sm"
      fullWidth={false}
      className="absolute bottom-20 self-center shadow-elevated"
      onPress={onPress}
    />
  );
}
