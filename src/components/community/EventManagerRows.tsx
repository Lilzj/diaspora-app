import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Gutter } from '@/components/layout/gutter';
import { PromoteEntry } from '@/components/monetization/PromoteEntry';
import { canBeFound } from '@/lib/domain/can-be-found';
import type { Event } from '@/types/community-life';

/** What whoever runs an event opens from its page: who is coming, and promoting it while others can find it. */
export function EventManagerRows({ event }: { event: Pick<Event, 'id' | 'title' | 'status' | 'visibility'> }) {
  return (
    <Gutter className="bg-surface-card py-4 border-b border-faint mb-3">
      <ListGroup>
        <ListRow
          icon="people-outline"
          title="Who is coming"
          subtitle="Check people in"
          accessibilityLabel="See who is coming and check people in"
          onPress={() => router.push(`/community-life/attendees?eventId=${event.id}` as never)}
        />
      </ListGroup>
      {canBeFound(event) ? (
        <View className="mt-3">
          <PromoteEntry target="event" subjectId={event.id} title={event.title} isOwner />
        </View>
      ) : null}
    </Gutter>
  );
}
