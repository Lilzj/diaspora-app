import React from 'react';
import { Notice } from '@/components/Notice';

/**
 * Stands where an event's controls would be when the app could not find out whether the reader runs
 * it. With nothing there, somebody who does would take it that they do not.
 */
export function EventOrganiserUnchecked({ onRetry, className }: { onRetry: () => void; className?: string }) {
  return (
    <Notice
      tone="warning"
      icon="cloud-offline-outline"
      title="We could not check whether you can manage this event"
      actions={[{ label: 'Try again', onPress: onRetry }]}
      accessibilityLiveRegion="polite"
      className={className}
    >
      Check your connection and try again.
    </Notice>
  );
}
