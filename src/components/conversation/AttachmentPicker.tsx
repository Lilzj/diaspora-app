/**
 * AttachmentPicker — Bottom sheet for selecting attachment type
 */

import React from 'react';
import { useNotification } from '@/providers/notification-provider';
import { View, Text, TouchableOpacity } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Icon, type IconName } from '@/components/Icon';
import { Sheet } from '@/components/overlays/AppModal';

interface Props {
  visible: boolean;
  onClose: () => void;
  /**
   * Every photo taken or chosen, whole: its size and type travel with it to the
   * upload. It handed over the first photo's address alone, so a member who
   * chose five sent at most one.
   */
  onPhotosSelected: (photos: ImagePicker.ImagePickerAsset[]) => void;
  onDocumentSelected?: (name: string, size: number) => void;
  onVoiceNote?: () => void;
}

const OPTIONS: { key: string; icon: IconName; label: string; sublabel: string }[] = [
  { key: 'camera', icon: 'camera-outline', label: 'Camera', sublabel: 'Take a photo' },
  { key: 'gallery', icon: 'image-outline', label: 'Gallery', sublabel: 'Choose from library' },
  { key: 'document', icon: 'document-text-outline', label: 'Document', sublabel: 'PDF, Word, Excel' },
  { key: 'location', icon: 'location-outline', label: 'Location', sublabel: 'Share your location' },
];

export function AttachmentPicker({ visible, onClose, onPhotosSelected, onDocumentSelected }: Props) {
  const { showAlert } = useNotification();
  const handleOption = async (key: string) => {
    onClose();
    await new Promise((r) => setTimeout(r, 200)); // Let modal close first

    if (key === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        showAlert({ type: 'error', title: 'Permission required', message: 'Camera access is needed to take photos.' });
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsEditing: true,
      });
      if (!result.canceled && result.assets[0]) {
        onPhotosSelected([result.assets[0]]);
      }
    } else if (key === 'gallery') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        showAlert({ type: 'error', title: 'Permission required', message: 'Photo library access is needed.' });
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsMultipleSelection: true,
        selectionLimit: 5,
      });
      if (!result.canceled && result.assets.length > 0) {
        onPhotosSelected(result.assets);
      }
    } else if (key === 'document') {
      // Mock document selection — expo-document-picker not installed
      showAlert({ type: 'info', title: 'Select Document', message: 'Document sharing is available in the full release.', buttons: [{ text: 'OK' }] });
    } else if (key === 'location') {
      showAlert({ type: 'info', title: 'Location Sharing', message: 'Location sharing coming soon!' });
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Attach">
      <View className="flex-row flex-wrap justify-between gap-y-4">
        {OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.key}
            onPress={() => handleOption(opt.key)}
            activeOpacity={0.75}
            className="items-center"
            style={{ width: 72 }}
          >
            <View className="w-16 h-16 rounded-2xl bg-surface-muted border border-subtle items-center justify-center mb-1.5">
              <Icon name={opt.icon} size="lg" tone="primary" />
            </View>
            <Text className="text-[11px] font-bold text-content-strong text-center">{opt.label}</Text>
            <Text className="text-[11px] text-content-muted text-center">{opt.sublabel}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </Sheet>
  );
}
