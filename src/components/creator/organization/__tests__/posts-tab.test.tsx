/**
 * What the Posts tab says of an organisation that takes nothing new: why, in place of its button
 * (1 Jan 2027). Only the network is stubbed.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import {
  belonging,
  MY_ORGANISATIONS,
  ORG_ID,
  refusal,
  renderScreen,
  resetSession,
  signIn,
} from '@/app/__tests__/support/community-life';
import { apiClient } from '@/lib/transport/apiClient';
import type { OrganizationCapabilities } from '@/types/community-advanced';
import { usePostsTab } from '../PostsTab';

const ANNOUNCEMENTS = '/communities/announcements';
const NEW_POST = '+ New post';

let mock: MockAdapter;

beforeEach(() => {
  signIn({ accountState: 'DiasporaVerified' });
  mock = new MockAdapter(apiClient);
  mock.onGet(ANNOUNCEMENTS).reply(200, { data: { items: [], nextCursor: null, hasMore: false } });
});

afterEach(() => {
  mock.restore();
  resetSession();
});

function Tab() {
  const { header } = usePostsTab({
    organizationId: ORG_ID,
    organizationName: 'Accra United',
    capabilities: belonging(ORG_ID, 'Accra United', 'Owner').capabilities as OrganizationCapabilities,
    onOpenRoute: () => undefined,
    active: true,
  });
  return <>{header}</>;
}

/** Opens the tab of an organisation that the server lists in this state. */
function open(eventsBlockedBy: string | null) {
  mock
    .onGet(MY_ORGANISATIONS)
    .reply(200, { data: [belonging(ORG_ID, 'Accra United', 'Owner', eventsBlockedBy)] });
  renderScreen(<Tab />);
}

describe('the Posts tab', () => {
  it('says why there is nothing to post, in place of the button', async () => {
    open('Archived');

    expect(await screen.findByText('Accra United is archived')).toBeTruthy();
    expect(screen.getByText('You cannot publish an announcement for it.')).toBeTruthy();
    expect(screen.queryByText(NEW_POST)).toBeNull();
  });

  it('gives the server’s reason when it went away meanwhile', async () => {
    const why = 'This organization is archived. Restore it before you add anything new to it.';
    mock.onPost(ANNOUNCEMENTS).reply(409, refusal('communities.organization.archived', why));
    open(null);

    fireEvent.press(await screen.findByText(NEW_POST));
    fireEvent.changeText(screen.getByLabelText('Post title'), 'Annual meeting');
    fireEvent.changeText(screen.getByLabelText('Post body'), 'Saturday at ten, in the hall.');
    fireEvent.press(screen.getByRole('button', { name: 'Publish' }));

    expect(await screen.findByText(why)).toBeTruthy();
  });
});
