// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — a community's own events (21 Oct 2026)
//
// Events a host posted *in* this community ("Post in community" on the event
// form), read from `GET /community-life/events?communityId=`. Not the
// country-of-origin projection `CommunityContentSection` applies to the other
// domains: an event now says which community it is for, so the list is exact,
// and it renders for a multi-country community too.
//
// The empty state says only what is true: nobody has posted an event here yet.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Gutter } from '@/components/layout/gutter';

import { useTheme } from '@/design-system';
import { useCommunityEvents } from '@/hooks/community-life';
import type { Event } from '@/types/community-life';
import { spokenDate } from '@/lib/domain/date-words';

export interface CommunityEventsSectionProps {
  communityId: string | null | undefined;
  communityName?: string;
  /** How many to show; the profile previews two, the route shows a page. */
  limit?: number;
  hideHeading?: boolean;
  onSeeAll?: () => void;
}

export function communityEventsEmptyText(communityName?: string): string {
  return `No events have been posted in ${communityName ?? 'this community'} yet. Members can post one from “Create event” by choosing this community under “Post in community”.`;
}

export function CommunityEventsSection({
  communityId,
  communityName,
  limit,
  hideHeading = false,
  onSeeAll,
}: CommunityEventsSectionProps) {
  const { tokens } = useTheme();
  const { events, isLoading, isError, refetch } = useCommunityEvents(communityId, limit);

  // A section of the community's screen, on the screen gutter (Wave 2l).
  return (
    <Gutter>
      {!hideHeading ? (
        <View className="flex-row items-center justify-between mb-2">
          <Text accessibilityRole="header" style={{ color: tokens.color.text.primary }} className="text-sm font-bold">
            Events
          </Text>
          {/* An "open" link is neutral with ListRow's chevron (Wave 3). */}
          {onSeeAll && events.length > 0 ? (
            <TouchableOpacity accessibilityRole="button" onPress={onSeeAll} className="flex-row items-center">
              <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-bold">
                See all
              </Text>
              <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {isLoading ? (
        <ActivityIndicator />
      ) : isError ? (
        <Card>
          <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-semibold">
            This community’s events could not be loaded. That is not the same as there being none.
          </Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => void refetch()} className="mt-2">
            <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-bold">
              Try again
            </Text>
          </TouchableOpacity>
        </Card>
      ) : events.length === 0 ? (
        <Card>
          <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-semibold">
            {communityEventsEmptyText(communityName)}
          </Text>
        </Card>
      ) : (
        <ListGroup className="mb-2">
          {events.map((event) => (
            <CommunityEventRow key={event.id} event={event} />
          ))}
        </ListGroup>
      )}
    </Gutter>
  );
}

function CommunityEventRow({ event }: { event: Event }) {
  const where = [event.location?.areaName, event.location?.cityName].filter(Boolean).join(', ');

  return (
    <ListRow
      icon="calendar-outline"
      title={event.title}
      subtitle={`${[event.date, event.time].filter(Boolean).join(' · ')}${where ? ` · ${where}` : ''}`}
      accessibilityLabel={`${event.title}, ${spokenDate(event.date, { weekday: true }) || event.date}`}
      onPress={() => event.id && router.push(`/community-life/event/${event.id}` as never)}
    />
  );
}
