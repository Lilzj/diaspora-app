import React from 'react';
import { ListGroup, ListRow } from '@/components/ListRow';
import { Gutter } from '@/components/layout/gutter';
import { useOrganizationRoster } from '@/hooks/community-life';
import { countNoun } from '@/lib/domain/value-words';

/**
 * Opens an organisation's people, for whoever runs it, and says how many are waiting to be let in.
 *
 * The count is on the organisation's own page because nobody is sent a notice of a request: an
 * administrator who is not told here never finds out. It is counted from the requests themselves.
 * The organisation's `pendingRequestCount` includes people who were invited, and those are not for
 * an administrator to answer.
 */
export function OrganizationPeopleRow({
  organizationId,
  onPress,
}: {
  organizationId: string;
  onPress: () => void;
}) {
  const waiting = useOrganizationRoster(organizationId, { status: 'Requested' });

  const subtitle = () => {
    if (!waiting.isRead) return 'See who belongs and who has asked to join';
    const count = waiting.memberships.length;
    if (count === 0) return 'Nobody is waiting to join';
    return `${count}${waiting.hasNextPage ? '+' : ''} ${countNoun(count, 'person', 'people')} waiting to join`;
  };

  return (
    <Gutter className="mb-3">
      <ListGroup>
        <ListRow icon="people-outline" title="Members and requests" subtitle={subtitle()} onPress={onPress} />
      </ListGroup>
    </Gutter>
  );
}
