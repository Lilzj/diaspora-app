import React from 'react';
import { Text, View } from 'react-native';
import { Chip } from '@/components/Chip';
import { rsvpActionLabel } from '@/lib/domain/event-capacity';
import type { EventCapacity, RSVPStatus } from '@/types/community-life';
import { InlineRefusal, SecondaryButton } from './CommunityPrimitives';

/** The two answers the platform takes. Any other status is one the server gives. */
const CHOICES = [
  { status: 'Going', icon: 'checkmark-circle' },
  { status: 'Interested', icon: 'star' },
] as const;

/** What somebody has said already, and how they take it back. */
const TAKE_BACK: Partial<Record<NonNullable<RSVPStatus>, { said: string; undo: string }>> = {
  Going: { said: 'You are marked as going.', undo: 'Cancel my RSVP' },
  Interested: { said: 'You are marked as interested.', undo: 'Cancel my RSVP' },
  Waitlisted: { said: 'You are on the waitlist.', undo: 'Leave the waitlist' },
};

export interface EventAnswerProps {
  answer: RSVPStatus;
  capacity: EventCapacity | null | undefined;
  /** Why nobody signs up for now, in the server's words. */
  whyNot?: string | null;
  /** Null takes the answer back. */
  onChange: (next: 'Going' | 'Interested' | null) => void;
}

/**
 * Saying whether you are coming.
 *
 * While its organisation is away nobody signs up, but whoever did can still take it back (2 Jan 2027). They could not
 * change their mind again, so that is a button that says what it does, and not a chip that a tap switches off.
 */
export function EventAnswer({ answer, capacity, whyNot, onChange }: EventAnswerProps) {
  if (whyNot) {
    const held = answer ? TAKE_BACK[answer] : undefined;

    return (
      <View className="gap-3">
        <InlineRefusal reason={whyNot} />
        {held ? (
          <>
            <Text className="text-[11px] font-bold text-content-muted">{held.said}</Text>
            <SecondaryButton label={held.undo} icon="close-outline" onPress={() => onChange(null)} />
          </>
        ) : null}
      </View>
    );
  }

  return (
    <View className="flex-row gap-3">
      {CHOICES.map(({ status, icon }) => (
        <Chip
          key={status}
          label={rsvpActionLabel(status, answer, capacity)}
          icon={icon}
          selected={answer === status}
          onPress={() => onChange(answer === status ? null : status)}
          className="flex-1 justify-center"
        />
      ))}
    </View>
  );
}
