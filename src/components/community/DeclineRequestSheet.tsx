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
 * **It says that the reason goes nowhere.** The server keeps it in the membership's history, which
 * no screen and no notice shows. An administrator who believes it was sent writes to the person
 * asking, and never learns that nobody read it.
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
          {name} will not join, and can ask again. Diaspora does not tell them, and your reason is kept with
          the request but not sent.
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
