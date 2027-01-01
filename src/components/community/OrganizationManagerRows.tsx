import React from 'react';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Gutter } from '@/components/layout/gutter';
import { PromoteEntry } from '@/components/monetization/PromoteEntry';
import { canBeFound } from '@/lib/domain/can-be-found';
import type { OrganizationWire } from '@/types/community-life';
import { OrganizationPeopleRow } from './OrganizationPeopleRow';

/** What whoever runs an organisation opens from its page: its people, inviting more of them, and promoting it. */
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
      {canBeFound(org) ? (
        <Gutter className="mb-3">
          <PromoteEntry target="organization" subjectId={organizationId} title={org.name} isOwner />
        </Gutter>
      ) : null}
    </>
  );
}
