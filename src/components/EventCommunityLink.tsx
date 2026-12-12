// The community an event was posted in ("Post in community", 21 Oct 2026).
//
// `EventResponse.communityId` carries only the id, so the name and slug come
// from the communities the app already holds, or from a read of that one
// community by id when it holds no name for it. A community this member cannot
// read is still named as "a community" rather than hidden — the event says
// where it was posted, it just cannot open a page it cannot read.

import React from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { ListGroup, ListRow } from './ListRow';
import { Gutter } from '@/components/layout/gutter';

import { useNamedCommunity } from '@/hooks/communities';

export function EventCommunityLink({ communityId }: { communityId: string | null | undefined }) {
  const community = useNamedCommunity(communityId);

  if (!communityId) return null;

  const name = community?.name?.trim() || 'a community';
  const slug = community?.slug ?? null;

  return (
    <Gutter className="bg-surface-card py-4 border-b border-faint mb-3">
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2">
        Posted in
      </Text>
      <ListGroup>
        <ListRow
          accessible
          icon="people-outline"
          title={community ? name : 'A community'}
          accessibilityRole={slug ? 'link' : 'text'}
          accessibilityLabel={`Posted in ${name}`}
          onPress={slug ? () => router.push(`/community/${slug}` as never) : undefined}
        />
      </ListGroup>
    </Gutter>
  );
}
