import React from 'react';
import { Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { useScreenGutter } from '@/components/layout/gutter';
import { isVerificationGranted } from '@/lib/api/trust-api';
import { dateWords } from '@/lib/domain/date-words';
import { backOr } from '@/lib/platform/navigation';
import type { WireVerification } from '@/types/trust';

/**
 * In place of a verification form, while the last check is with a reviewer and once it is approved.
 * A second one would be refused, and only after the member had added every document again.
 */
export function VerificationOnFile({ check, of }: { check: WireVerification; of: 'residency' | 'identity' }) {
  const gutter = useScreenGutter();
  const approved = isVerificationGranted(check.status);

  return (
    <SafeAreaView className="flex-1 bg-surface-background items-center justify-center py-6" style={{ paddingHorizontal: gutter }}>
      <Icon
        name={approved ? 'checkmark-circle' : 'hourglass-outline'}
        size="xl"
        tone={approved ? 'success' : 'primary'}
        style={{ marginBottom: 12 }}
      />
      <Text className="text-lg font-bold text-content-primary text-center">
        {approved ? `Your ${of} is verified` : `Your ${of} is being reviewed`}
      </Text>
      <Text className="text-sm text-content-muted text-center mt-2 leading-relaxed max-w-[300px]">
        {approved
          ? 'Nothing more to do here.'
          : `You sent it on ${dateWords(check.submittedAt)}. We will tell you as soon as it is decided.`}
      </Text>
      <Button
        label="Back"
        fullWidth={false}
        onPress={() => backOr('/profile/trust-center')}
        className="mt-6"
      />
    </SafeAreaView>
  );
}
