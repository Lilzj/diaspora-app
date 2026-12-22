import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Sheet } from '@/components/overlays/AppModal';

/** The longest reason the server keeps (`CommunityLifeLimits.MaxNoteLength`). */
const MAX_REASON = 1000;

/**
 * Asks before a request to join is declined, and for a reason if there is one.
 *
 * **It says where the reason goes before one is written.** Whoever asked is told that they were
 * declined, and reads the reason word for word, as the organisation's and not as this
 * administrator's. Until 22 Dec 2026 this sheet said that the reason was not sent, which was true
 * then. So the server sends only a reason that comes with `shareReason`.
 *
 * A refusal is drawn here rather than in an alert, because iOS will not open one over a sheet.
 *
 * Mount it for one request at a time, with a key, so that a reason typed about one person is never
 * there for the next.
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
  const [reason, setReason] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const decline = async () => {
    setIsSending(true);
    setRefusal(null);
    const refused = await onDecline(reason);
    setIsSending(false);
    if (refused) setRefusal(refused);
    else onClose();
  };

  return (
    <Sheet visible onClose={onClose} title="Decline this request?">
      <View className="pb-2">
        <Text className="text-sm text-content-secondary leading-relaxed mb-4">
          {name} will not join, and can ask again. Diaspora tells them, and sends them your reason word for
          word, in the organisation’s name.
        </Text>

        <Input
          label="Reason (optional)"
          value={reason}
          onChangeText={setReason}
          multiline
          rows={3}
          maxLength={MAX_REASON}
        />

        {refusal ? (
          <Text accessibilityRole="alert" className="text-xs font-bold text-error-default mt-3">
            {refusal}
          </Text>
        ) : null}

        <Button
          label="Decline"
          variant="danger"
          className="mt-4"
          isLoading={isSending}
          onPress={() => void decline()}
        />
      </View>
    </Sheet>
  );
}
