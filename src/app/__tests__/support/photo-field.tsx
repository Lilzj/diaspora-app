/**
 * Stands in for the field that takes a photo, whose upload is the media pipeline's. Here one is
 * chosen by typing its id, and removed by emptying the field.
 *
 * As the real field, it goes on drawing what was chosen in it, whatever the form holds by then.
 */
import React, { useState } from 'react';
import { TextInput } from 'react-native';

export function ImagePickerInput({
  label,
  onChangeImage,
}: {
  label: string;
  onChangeImage: (mediaId: string | null) => void;
}) {
  const [chosen, setChosen] = useState('');

  return (
    <TextInput
      accessibilityLabel={label}
      value={chosen}
      onChangeText={(mediaId) => {
        setChosen(mediaId);
        onChangeImage(mediaId || null);
      }}
    />
  );
}
