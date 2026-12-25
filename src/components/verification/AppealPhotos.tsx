import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { PhotoDropZone } from '@/components/PhotoDropZone';
import { fixedColours } from '@/design-system/tokens';
import { usePhotoUpload } from '@/hooks/photo-upload';
import { SCREEN_CAPTURE_KEYS, useScreenCaptureProtection } from '@/hooks/screen-capture';
import {
  APPEAL_MAX_EVIDENCE,
  CHECK_DOCUMENTS_KEPT_DAYS,
  mediaDocumentReference,
  UPLOAD_FOR_APPEAL,
} from '@/lib/api/trust-api';
import { useAuthStore } from '@/store/auth';
import type { ChosenPhoto } from '@/types/media';

/** The photos of an appeal that is being written, 23 Dec 2026. Each is uploaded as it is chosen; sending only names it. */
export function useAppealPhotos() {
  const [photos, setPhotos] = useState<ChosenPhoto[]>([]);
  // A server from before 24 Dec 2026 does not have this upload. There a photo goes up as the document of a check does,
  // which a suspended member may not do.
  const canAddWhileSuspended = useAuthStore(
    (state) => state.access?.permissions?.includes(UPLOAD_FOR_APPEAL) ?? false
  );
  // Private either way, for whoever reviews it.
  const { choose, upload, dropZone } = usePhotoUpload('Add a photo', {
    kind: 'verificationDocument',
    isForAppeal: canAddWhileSuspended,
  });

  return {
    photos,
    canAddWhileSuspended,
    dropZone,
    /** Not in `photos` yet, so an appeal sent now would go without it. */
    isUploading: upload.phase === 'uploading',
    add: () => choose((photo) => setPhotos((held) => [...held, photo])),
    remove: (mediaId: string) => setPhotos((held) => held.filter((photo) => photo.mediaId !== mediaId)),
    clear: () => setPhotos([]),
    /** What the server takes. */
    references: photos.map((photo) => mediaDocumentReference(photo.mediaId)),
  };
}

/** Adds photos to an appeal, and shows each with a way to take it out again. */
export function AppealPhotos({
  appeal: { photos, dropZone, add, remove },
  areDocumentsGone,
}: {
  appeal: ReturnType<typeof useAppealPhotos>;
  /** The appeal is about a check whose documents were deleted since the decision. */
  areDocumentsGone: boolean;
}) {
  // They may show the same documents as the verification forms, which nobody can take a screenshot of (FSEC-008).
  useScreenCaptureProtection(SCREEN_CAPTURE_KEYS.appealPhotos, photos.length > 0);
  const isFull = photos.length >= APPEAL_MAX_EVIDENCE;

  return (
    <>
      {areDocumentsGone ? (
        <Notice tone="warning" title="Add your documents again" className="mb-4">
          {`We deleted what you sent, because the decision is more than ${CHECK_DOCUMENTS_KEPT_DAYS} days old. Whoever reviews your appeal sees only the photos you add here.`}
        </Notice>
      ) : null}

      <PhotoDropZone
        label="Photos (optional)"
        prompt={isFull ? `An appeal takes at most ${APPEAL_MAX_EVIDENCE} photos` : 'Tap to add a photo'}
        hint="Only the people who review your appeal can open them"
        {...dropZone}
        disabled={isFull}
        onPress={add}
      >
        {photos.length > 0 ? (
          <View className="flex-row flex-wrap gap-3 mb-3">
            {photos.map((photo, index) => (
              <Card key={photo.mediaId} variant="inset" padding="none" className="w-[30%] h-24 overflow-hidden relative">
                <Image
                  source={{ uri: photo.previewUri }}
                  accessibilityLabel={`Photo ${index + 1}`}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                />
                <TouchableOpacity
                  onPress={() => remove(photo.mediaId)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove photo ${index + 1}`}
                  hitSlop={12}
                  className="absolute top-1 right-1 bg-black/60 w-5 h-5 rounded-full items-center justify-center"
                >
                  <Icon name="close" size="xs" color={fixedColours.white} />
                </TouchableOpacity>
              </Card>
            ))}
          </View>
        ) : null}
      </PhotoDropZone>
    </>
  );
}
