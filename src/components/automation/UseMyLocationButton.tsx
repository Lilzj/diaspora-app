// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — "Use my location while the app is open", and its answer
//
// The builder and an automation's page each called the switch and dropped what came
// of it. The phone said no, the server refused or there was no connection, and a
// press changed nothing that anybody could see (25 Dec 2026). The answer is in the
// button now, so no page can leave it out.
//
// What went wrong opens over the page: the button may stand right above the bar at
// the foot of the screen, with no room left under it. When it worked, the line that
// the button stands in says so, and the button goes.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { ActivityIndicator, Linking, Pressable, Text } from 'react-native';

import { useTheme } from '@/design-system';
import { usePresenceSwitch } from '@/hooks/automation';
import { toAutomationError } from '@/lib/automation/errors';
import { useNotification } from '@/providers/notification-provider';

export function UseMyLocationButton({ label }: { label: string }) {
  const { tokens } = useTheme();
  const { showAlert } = useNotification();
  const { mutateAsync: switchOn, isPending } = usePresenceSwitch();

  const press = async () => {
    try {
      if ((await switchOn()) !== 'denied') return;

      // It does not say that the phone will not ask again. Android reports that of a question
      // that was only closed, too, and then asks after all. The settings help in every case.
      showAlert({
        type: 'info',
        title: 'Diaspora cannot use your location',
        message:
          'Your phone has not allowed it, so Diaspora will not notice when you arrive. Allow location for Diaspora in your phone’s settings, then press the button again.',
        buttons: [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings().catch(() => undefined) },
        ],
      });
    } catch (cause) {
      const { message, recoveryHint, blame } = toAutomationError(cause);
      // It is their own setting. The usual hint sends them to an administrator, and there is none.
      const isRefused = (cause as { response?: { status?: number } } | null)?.response?.status === 403;
      showAlert({
        type: blame === 'platform' ? 'info' : 'error',
        title: message,
        message: isRefused ? 'Open the Trust Centre to see how your account stands.' : (recoveryHint ?? ''),
      });
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: isPending }}
      onPress={press}
      disabled={isPending}
      className="mt-1.5 self-start flex-row items-center"
    >
      <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] font-bold">
        {label}
      </Text>
      {/* Taller than the words: the margins keep the page from moving under a press. */}
      {isPending ? (
        <ActivityIndicator size="small" color={tokens.color.text.secondary} style={{ marginLeft: 8, marginVertical: -4 }} />
      ) : null}
    </Pressable>
  );
}
