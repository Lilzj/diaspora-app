import React from 'react';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Gutter } from '@/components/layout/gutter';
import type { OrganizationWire } from '@/types/community-life';
import { OrganizationPeopleRow } from './OrganizationPeopleRow';

/** What whoever runs an organisation opens from its page: its people, and inviting more of them. */
export function OrganizationManagerRows({
  org,
  onOpen,
}: {
  org: OrganizationWire;
  onOpen: (route: string) => void;
}) {
  const { organizationId, status } = org;
  // The server refuses to invite anybody into a draft.
  const isLive = status === 'Published' || status === 'Active';

  return (
    <>
      <OrganizationPeopleRow
        organizationId={organizationId}
        onPress={() => onOpen(`/community-life/org/members/${organizationId}`)}
      />
      {isLive ? (
        <Gutter className="mb-3">
          <ListGroup>
            <ListRow
              icon="mail-outline"
              title="Invite people"
              subtitle="Send somebody a private link to join"
              onPress={() => onOpen(`/community-life/org/invitations/${organizationId}`)}
            />
          </ListGroup>
        </Gutter>
      ) : null}
    </>
  );
}
