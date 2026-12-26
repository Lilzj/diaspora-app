import { useEffect, useRef, useState } from 'react';
import { useNotification } from '@/providers/notification-provider';

/**
 * Does what a sheet asked about, and closes the sheet once it is done.
 *
 * A refusal is for the sheet to draw rather than an alert, because iOS will not open one over it.
 */
export function useSheetSend({
  failedTitle,
  onClose,
}: {
  /**
   * The title of an alert, for a refusal that arrives once the sheet is closed. Left out where the
   * screen says so itself.
   */
  failedTitle?: string;
  onClose: () => void;
}) {
  const { showAlert } = useNotification();
  const [isSending, setIsSending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  /** `act` does it. It resolves to why that did not happen, or to null once it has. */
  const send = async (act: () => Promise<string | null>) => {
    setIsSending(true);
    setRefusal(null);
    const refused = await act();
    // Closed while it was on its way. Another one may be open by now, and is not this one's to close.
    if (!isOpen.current) {
      if (refused && failedTitle) showAlert({ type: 'error', title: failedTitle, message: refused });
      return;
    }
    setIsSending(false);
    if (refused) setRefusal(refused);
    else onClose();
  };

  return { isSending, refusal, send };
}
