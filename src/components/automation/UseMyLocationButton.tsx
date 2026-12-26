// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — "Use my location while the app is open", and its answer
//
// The page called the switch and dropped what came of it. The phone said no, the
// server refused or there was no connection, and a press changed nothing that
// anybody could see (25 Dec 2026). The answer is in the button now, so no page can
// leave it out.
//
// What went wrong opens over the page: the button may stand right above the bar at
// the foot of the screen, with no room left under it. When it worked, the line that
// the button stands in says so, and the button goes.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text } from 'react-native';

import { useTheme } from '@/design-system';
import { usePresenceSwitch } from '@/hooks/automation';
import type { PhoneLocation } from '@/lib/automation/arrival-presence';
import { toAutomationError } from '@/lib/automation/errors';
import { useNotification } from '@/providers/notification-provider';

/** The app's own page, with what it may use. */
const openAppSettings = () => void Linking.openSettings().catch(() => undefined);

/** The phone's own switch for location. An iPhone opens nothing nearer to it than the app's page. */
export function openLocationSwitch(): void {
  if (Platform.OS !== 'android') return openAppSettings();
  // Android does not promise that every phone has this page.
  void Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(openAppSettings);
}

/**
 * What is still in the way once the phone was asked.
 *
 * It does not say that the phone will not ask again. Android reports that of a question that was
 * only closed, too, and then asks after all. The settings help in every case.
 */
const IN_THE_WAY: Record<Exclude<PhoneLocation, 'precise'>, { title: string; message: string; open: () => void }> = {
  notAllowed: {
    title: 'Diaspora cannot use your location',
    message:
      'Your phone has not allowed it, so Diaspora will not notice when you arrive. Allow location for Diaspora in your phone’s settings. If the button is still there when you come back, press it again.',
    open: openAppSettings,
  },
  approximate: {
    title: 'Diaspora has only your approximate location',
    message:
      'That is usually too rough to notice when you arrive. Allow the precise location for Diaspora in your phone’s settings.',
    open: openAppSettings,
  },
  switchedOff: {
    title: 'Location is switched off on your phone',
    message:
      'Diaspora will not notice when you arrive. Switch location on in your phone’s settings. If the button is still there when you come back, press it again.',
    open: openLocationSwitch,
  },
};

export function UseMyLocationButton({ label }: { label: string }) {
  const { tokens } = useTheme();
  const { showAlert } = useNotification();
  const { mutateAsync: switchOn, isPending } = usePresenceSwitch();

  const press = async () => {
    try {
      const phone = await switchOn();
      if (phone === 'precise') return;

      const { title, message, open } = IN_THE_WAY[phone];
      showAlert({
        type: 'info',
        title,
        message,
        buttons: [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: open },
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
