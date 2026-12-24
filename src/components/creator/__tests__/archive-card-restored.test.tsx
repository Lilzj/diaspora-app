/**
 * What "Restore content" says afterwards (24 Dec 2026). A home and a listing come back as drafts that nobody else can
 * see, and "is back in your workspace" left their owner to think that they were on offer again.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import MockAdapter from 'axios-mock-adapter';

import { ArchiveCard } from '@/components/creator/ArchiveCard';
import { apiClient } from '@/lib/transport/apiClient';
import type { ArchivedItem } from '@/types/creator';

const mockShowToast = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: jest.fn(), showToast: mockShowToast }),
}));

const ID = '01a13a4e-b829-79a1-9800-8fe91eed58d1';

let api: MockAdapter;
beforeEach(() => {
  jest.clearAllMocks();
  api = new MockAdapter(apiClient);
  api.onPost(new RegExp(`/${ID}/restore$`)).reply(200, { data: {} });
  api.onAny().reply(200, { data: { items: [] } });
});
afterEach(() => api.restore());

it.each([
  ['Marketplace', '"A thing" is a draft again. Open it under My listings to publish it.'],
  ['Housing', '"A thing" is a draft again. Open it under My listings to publish it.'],
  ['Guide', '"A thing" is back in your workspace.'],
] as const)('for %s', async (contentType, message) => {
  const item: ArchivedItem = {
    id: ID,
    title: 'A thing',
    contentType,
    archiveDate: '3 Dec',
    archiveReason: 'User Archived',
    originalStatus: 'Active' as never,
    publishingIdentityName: 'Zoe',
  };
  render(<ArchiveCard item={item} />);

  await act(async () => void fireEvent.press(screen.getByText('Restore content')));

  await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith({ type: 'success', title: 'Restored', message }));
});
