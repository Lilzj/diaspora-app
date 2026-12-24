/**
 * What "Restore content" says afterwards (24 Dec 2026). A home and a listing come back as drafts that nobody else can
 * see, and "is back in your workspace" left their owner to think that they were on offer again. Only the page of each
 * publishes it, so that is where the message leads.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import MockAdapter from 'axios-mock-adapter';
import { router } from 'expo-router';

import { ArchiveCard } from '@/components/creator/ArchiveCard';
import { apiClient } from '@/lib/transport/apiClient';
import type { ArchivedItem } from '@/types/creator';

const mockShowAlert = jest.fn();
const mockShowToast = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: mockShowAlert, showToast: mockShowToast }),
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

async function restore(contentType: ArchivedItem['contentType']) {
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
}

it.each([
  ['Marketplace', `/marketplace/${ID}`],
  ['Housing', `/housing/${ID}`],
] as const)('for %s it leads to the page that publishes it', async (contentType, page) => {
  await restore(contentType);

  await waitFor(() => expect(mockShowAlert).toHaveBeenCalledTimes(1));
  const alert = mockShowAlert.mock.calls[0][0] as { message: string; buttons: { text: string; onPress?: () => void }[] };
  // Not "publish it": one that has sold stays sold, and one our team has hidden waits for them.
  expect(alert.message).toBe('"A thing" is a draft again, so only you can see it. Its page shows what you can do next.');

  alert.buttons.find((button) => button.text === 'Open it')?.onPress?.();
  expect(router.push).toHaveBeenCalledWith(page);
  expect(mockShowToast).not.toHaveBeenCalled();
});

it('for a guide, which is back as it was, it says so', async () => {
  await restore('Guide');

  await waitFor(() =>
    expect(mockShowToast).toHaveBeenCalledWith({
      type: 'success',
      title: 'Restored',
      message: '"A thing" is back in your workspace.',
    })
  );
});
