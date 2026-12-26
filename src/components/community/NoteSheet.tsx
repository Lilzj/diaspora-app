import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Sheet } from '@/components/overlays/AppModal';
import { useSheetSend } from './useSheetSend';

/** The longest note the server keeps (`CommunityLifeLimits.MaxNoteLength`). */
const MAX_NOTE = 1000;

interface NoteSheetProps {
  title: string;
  /** What happens, and who reads the note. It is above the field, so nobody writes before knowing. */
  explanation: string;
  /** What the note is: "Reason". It may always be left out. */
  noteLabel: string;
  /** The button: "Decline". */
  action: string;
  variant?: 'primary' | 'danger';
  /** Does it. Resolves to why that did not happen, or to null once it has. */
  onSend: (note: string) => Promise<string | null>;
  /** The title of an alert, for a refusal that arrives once this is closed. */
  failedTitle?: string;
  onClose: () => void;
}

/**
 * Asks before something is done, and for a few words to go with it.
 *
 * Mount it for one person at a time, with a key, so that what is written to one is never there for
 * the next.
 */
export function NoteSheet({
  title,
  explanation,
  noteLabel,
  action,
  variant = 'primary',
  onSend,
  failedTitle,
  onClose,
}: NoteSheetProps) {
  const [note, setNote] = useState('');
  const { isSending, refusal, send } = useSheetSend({ failedTitle, onClose });

  return (
    <Sheet visible onClose={onClose} title={title}>
      <View className="pb-2">
        <Text className="text-sm text-content-secondary leading-relaxed mb-4">{explanation}</Text>

        <Input
          label={`${noteLabel} (optional)`}
          value={note}
          onChangeText={setNote}
          multiline
          rows={3}
          maxLength={MAX_NOTE}
        />

        {refusal ? (
          <Text accessibilityRole="alert" className="text-xs font-bold text-error-default mt-3">
            {refusal}
          </Text>
        ) : null}

        <Button
          label={action}
          variant={variant}
          className="mt-4"
          isLoading={isSending}
          onPress={() => void send(() => onSend(note))}
        />
      </View>
    </Sheet>
  );
}
