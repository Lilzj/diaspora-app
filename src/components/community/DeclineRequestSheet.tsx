import React from 'react';
import { NoteSheet } from './NoteSheet';

/**
 * Asks before a request to join is declined, and for a reason if there is one.
 *
 * **It says where the reason goes before one is written.** Whoever asked is told that they were
 * declined, and reads the reason word for word, as the organisation's and not as this
 * administrator's. Until 22 Dec 2026 this sheet said that the reason was not sent, which was true
 * then. So the server sends only a reason that comes with `shareReason`.
 */
export function DeclineRequestSheet({
  name,
  onDecline,
  onClose,
}: {
  /** Who asked to join. */
  name: string;
  /** Declines them. Resolves to why that did not happen, or to null once it has. */
  onDecline: (reason: string) => Promise<string | null>;
  onClose: () => void;
}) {
  return (
    <NoteSheet
      title="Decline this request?"
      explanation={`${name} will not join, and can ask again. Diaspora tells them, and sends them your reason word for word, in the organisation’s name.`}
      noteLabel="Reason"
      action="Decline"
      variant="danger"
      onSend={onDecline}
      onClose={onClose}
    />
  );
}
