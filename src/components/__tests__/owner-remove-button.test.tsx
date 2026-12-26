// The owner's "Remove this listing" (13 Oct 2026): asks first, then removes,
// says so and leaves. When the server refuses it says why, and when nobody
// answers it says that; it stays either way (24 Dec 2026).

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { OwnerRemoveButton } from '@/components/OwnerRemoveButton';
import { performWorkspaceAction } from '@/lib/creator/workspace-actions';
import { FinancialError } from '@/lib/transport/financial-errors';

const mockInvalidate = jest.fn();
function withClient(element: React.ReactElement) {
  const client = new QueryClient();
  client.invalidateQueries = mockInvalidate as never;
  return <QueryClientProvider client={client}>{element}</QueryClientProvider>;
}

const mockShowAlert = jest.fn();
const mockShowToast = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: mockShowAlert, showToast: mockShowToast }),
}));

const mockBackOr = jest.fn();
jest.mock('@/lib/platform/navigation', () => ({ backOr: (...args: unknown[]) => mockBackOr(...args) }));

type AlertButton = { text: string; onPress?: () => void };

function pressInAlert(text: string) {
  const buttons = (mockShowAlert.mock.calls.at(-1)?.[0]?.buttons ?? []) as AlertButton[];
  buttons.find((button) => button.text === text)?.onPress?.();
}

beforeEach(() => {
  mockInvalidate.mockReset();
  mockShowAlert.mockReset();
  mockShowToast.mockReset();
  mockBackOr.mockReset();
});

describe('OwnerRemoveButton', () => {
  it('asks before removing anything', () => {
    const onRemove = jest.fn().mockResolvedValue(undefined);
    render(withClient(<OwnerRemoveButton noun="listing" onRemove={onRemove} />));

    fireEvent.press(screen.getByText('Remove this listing'));

    expect(mockShowAlert).toHaveBeenCalledWith(expect.objectContaining({ title: 'Remove this listing?' }));
    expect(onRemove).not.toHaveBeenCalled();

    pressInAlert('Keep it');
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('removes on confirmation, says so and goes back', async () => {
    const onRemove = jest.fn().mockResolvedValue(undefined);
    render(withClient(<OwnerRemoveButton noun="event" onRemove={onRemove} />));

    fireEvent.press(screen.getByText('Remove this event'));
    pressInAlert('Remove');

    await waitFor(() => expect(mockBackOr).toHaveBeenCalled());
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
    // Lists that held it refetch, so it does not linger until a manual refresh.
    expect(mockInvalidate).toHaveBeenCalled();
  });

  /** Presses it, and answers yes, on a page whose call to the server ends in `cause`. */
  async function failWith(cause: unknown) {
    render(withClient(<OwnerRemoveButton noun="guide" onRemove={() => Promise.reject(cause)} />));
    fireEvent.press(screen.getByText('Remove this guide'));
    pressInAlert('Remove');
    // The question, and what became of it.
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalledTimes(2));

    // It is still there, so nothing says or does otherwise.
    expect(mockShowToast).not.toHaveBeenCalled();
    expect(mockInvalidate).not.toHaveBeenCalled();
    expect(mockBackOr).not.toHaveBeenCalled();
    return mockShowAlert.mock.calls[1]?.[0] as { title: string; message: string };
  }

  const WHY = 'People are still coming to that event. Cancel it instead, so they are told.';
  const passedOn = (httpStatus: number | undefined, message: string) =>
    new FinancialError({
      kind: httpStatus ? 'conflict' : 'network',
      httpStatus,
      message,
      isRetryable: false,
      isTerminal: false,
      isIndeterminate: !httpStatus,
    });

  // Two kinds of error reach it: the API client's own, and what Community Life makes of one.
  it.each([
    ['the API client', { response: { status: 409, data: { detail: WHY } } }],
    ['Community Life', passedOn(409, WHY)],
  ])('stays, and gives the reason, when the server refuses: %s', async (_from, cause) => {
    expect(await failWith(cause)).toMatchObject({ title: 'Could not remove this guide', message: WHY });
  });

  it('says that nothing was changed when the server refuses without a reason', async () => {
    expect(await failWith({ response: { status: 403, data: '' } })).toMatchObject({
      title: 'Could not remove this guide',
      message: 'Nothing was changed. Please try again in a moment.',
    });
  });

  it.each([
    ['nobody answers', new Error('Network Error')],
    ['nobody answers Community Life', passedOn(undefined, 'No connection.')],
    ['the server breaks off', { response: { status: 503, data: { detail: 'Service unavailable' } } }],
  ])('stays, and says that it may have gone through, when %s', async (_when, cause) => {
    expect(await failWith(cause)).toMatchObject({
      title: 'We could not reach Diaspora',
      message: 'It may not have gone through. Try again in a moment.',
    });
  });

  it('takes no call that answers "refused" instead of throwing', () => {
    const answers = () => performWorkspaceAction('delete', 'Guide', '01a13a4e-b829-79a1-9800-8fe91eed58d1');

    // The type check is the test: this line fails it as soon as the button takes such a call again.
    // @ts-expect-error
    expect(<OwnerRemoveButton noun="guide" onRemove={answers} />).toBeTruthy();
  });
});
