// Editing a series or one of its dates: what both do around a save.

import { useEffect, useRef } from 'react';
import { editErrorMessage } from '@/lib/api/community-life-api';
import { CHANGED_SINCE } from '@/lib/api/event-series-edit';
import { FinancialError } from '@/lib/transport/financial-errors';
import type { AlertOptions } from '@/providers/notification-provider';

/** Whether the form is still there. A save can outlast it, and must not take anybody off the next screen. */
export function useIsOpen() {
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  return isOpen;
}

/** What to say when a save did not come back as done. */
export function notSaved(cause: unknown, thing: 'series' | 'date', onOpenAgain: () => void): AlertOptions {
  const failure = cause instanceof FinancialError ? cause : null;

  if (failure?.code === CHANGED_SINCE) {
    const changed = thing === 'series' ? 'changed it' : 'changed it, or its series,';
    return {
      type: 'warning',
      title: `This ${thing} has changed`,
      message: `Somebody ${changed} after you opened it, or an earlier save of yours went through after all. Nothing was saved just now. If you open it again to see what it says, what you typed here will be gone.`,
      buttons: [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Open it again', onPress: onOpenAgain },
      ],
    };
  }

  if (failure?.isIndeterminate) {
    return {
      type: 'warning',
      title: 'We cannot tell whether it was saved',
      // It is always checked against the version the form was filled in from, so the server takes it once.
      message: 'No answer came back. Check your connection and save again. It cannot be saved twice.',
    };
  }

  // A date is read again before it is saved. Nobody answered that, and nothing had been sent.
  if (failure && failure.httpStatus === undefined) {
    return {
      type: 'error',
      title: 'Not saved',
      message: 'Check your connection and try again. What you typed is still here.',
    };
  }

  return { type: 'error', title: 'Not saved', message: editErrorMessage(cause) };
}
