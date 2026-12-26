// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — "Location while the app is open": the setting and its loop
//
// `usePresence` / `useSetPresence` read and switch the server's setting. It has
// no screen of its own since 4 Nov 2026: saving an arrival automation switches
// it on (`useSwitchPresenceOn`), as does the button where it is off
// (`usePresenceSwitch`), and deleting the last one switches it off.
// `usePresenceReporter` drives `PresenceLoop` from AppState, mounted once at the
// root; it reports nothing for a signed-out member or while the setting is off.
// See `lib/location/presence-loop.ts` for how the reporting is bounded.
// `useArrivalPresence` is what a page may say of it all: whether an arrival is
// noticed, or what is in the way.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type * as ExpoLocation from 'expo-location';

import { useAuthStore } from '@/store/auth';
import {
  switchPresenceOn,
  type ArrivalPresence,
  type ArrivalPresencePorts,
  type PhoneLocation,
} from '@/lib/automation/arrival-presence';
import {
  fetchPresence,
  reportPresence,
  setPresence,
  type PresenceSetting,
} from '@/lib/location/presence';
import { PresenceLoop, type PresencePermission } from '@/lib/location/presence-loop';

export const presenceKeys = {
  setting: () => ['location', 'presence'] as const,
  phone: () => ['location', 'phone'] as const,
};

/** The setting on the server. It is half of the answer, so a page asks `useArrivalPresence`. */
function usePresence() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const query = useQuery({
    queryKey: presenceKeys.setting(),
    queryFn: ({ signal }) => fetchPresence(signal),
    enabled: isAuthenticated,
    staleTime: 60_000,
    retry: 1,
  });

  return {
    presence: query.data ?? null,
    /** True only when the server has said so. Unanswered is not "on". */
    isEnabled: query.data?.enabled === true,
    isError: query.isError,
  };
}

export function useSetPresence() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (enabled: boolean) => setPresence(enabled),
    onSuccess: (setting: PresenceSetting) => {
      queryClient.setQueryData(presenceKeys.setting(), setting);
    },
  });
}

/**
 * `expo-location`, required on first use rather than at import.
 *
 * The automation hooks import this file for `useArrivalPresence`, and a static import
 * would load the native module into every screen and test that touches them.
 * Null where the module cannot load, which reads as "no permission" — so no
 * ping is ever sent from a build or harness without it.
 */
let cachedLocation: typeof ExpoLocation | null | undefined;
function expoLocation(): typeof ExpoLocation | null {
  if (cachedLocation === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
      cachedLocation = require('expo-location') as typeof ExpoLocation;
    } catch {
      cachedLocation = null;
    }
  }
  return cachedLocation;
}

/** The foreground grant, read without ever prompting. */
export async function readForegroundPermission(): Promise<PresencePermission> {
  const Location = expoLocation();
  if (!Location) return 'undetermined';
  const response = await Location.getForegroundPermissionsAsync();
  if (response.granted) return 'granted';
  return response.status === 'denied' ? 'denied' : 'undetermined';
}

/** What the phone allows, read without ever prompting. Throws where it cannot be read. */
async function readPhoneLocation(): Promise<PhoneLocation> {
  const Location = expoLocation();
  if (!Location) throw new Error('expo-location cannot be loaded');
  // First: while location is off for the whole phone, an iPhone answers "denied" for the app as well.
  if (!(await Location.hasServicesEnabledAsync())) return 'switchedOff';

  const { granted, android, ios } = await Location.getForegroundPermissionsAsync();
  if (!granted) return 'notAllowed';
  return android?.accuracy === 'coarse' || ios?.accuracy === 'reduced' ? 'approximate' : 'precise';
}

/** Reads the phone now, for whoever has just asked it, and keeps the cached answer current. */
export async function refreshPhoneLocation(queryClient: QueryClient): Promise<PhoneLocation> {
  const phone = await readPhoneLocation();
  queryClient.setQueryData(presenceKeys.phone(), phone);
  return phone;
}

/**
 * Whether an arrival is noticed now, or what is in the way. Null until it is known, which is
 * neither: a page says nothing of it then.
 */
export function useArrivalPresence(): ArrivalPresence | null {
  const { presence, isEnabled, isError } = usePresence();
  // `usePresenceReporter` has it read again whenever the app comes back.
  const phone = useQuery({
    queryKey: presenceKeys.phone(),
    queryFn: readPhoneLocation,
    // With the setting off, the phone decides nothing.
    enabled: isEnabled,
    // The member changes it outside the app. And unlike the app's other reads it needs no connection.
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });

  if (!presence) return isError ? 'unknown' : null;
  if (!isEnabled) return 'off';
  if (phone.isError) return 'unknown';
  if (!phone.data) return null;
  return phone.data === 'precise' ? 'noticed' : phone.data;
}

/** Asks for the foreground grant. Saving an arrival automation calls this. */
export async function requestForegroundPermission(): Promise<PresencePermission> {
  const Location = expoLocation();
  if (!Location) return 'undetermined';
  const response = await Location.requestForegroundPermissionsAsync();
  if (response.granted) return 'granted';
  return response.status === 'denied' ? 'denied' : 'undetermined';
}

/**
 * The setting's reads and writes, keeping the cached setting current. Used to
 * switch presence with an arrival automation, now that the screen that held
 * the switch is gone (UAT, 3 Nov 2026, item 5).
 */
export function presencePorts(queryClient: QueryClient): ArrivalPresencePorts {
  return {
    requestPermission: async () => {
      const permission = await requestForegroundPermission();
      // Before the setting goes on. A page that has the one without the other says something wrong.
      await refreshPhoneLocation(queryClient).catch(() => undefined);
      return permission;
    },
    isEnabled: async () => {
      // Kept: a page that could not read the setting went on saying so after this had.
      const setting = await fetchPresence();
      queryClient.setQueryData(presenceKeys.setting(), setting);
      return setting.enabled;
    },
    setEnabled: async (enabled) => {
      queryClient.setQueryData(presenceKeys.setting(), await setPresence(enabled));
    },
  };
}

/** Asks the phone, then switches presence on. Never throws; see `switchPresenceOn`. */
export function useSwitchPresenceOn() {
  const queryClient = useQueryClient();
  return useCallback(() => switchPresenceOn(presencePorts(queryClient)), [queryClient]);
}

async function readCoarsePosition() {
  const Location = expoLocation();
  if (!Location) return null;
  if (!(await Location.hasServicesEnabledAsync())) return null;
  const fix = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
    mayShowUserSettingsDialog: false,
  });
  return {
    latitude: fix.coords.latitude,
    longitude: fix.coords.longitude,
    accuracyMetres: fix.coords.accuracy ?? null,
  };
}

/** Mounted once, at the root. */
export function usePresenceReporter(): void {
  const queryClient = useQueryClient();
  const { presence } = usePresence();
  const arrivals = useArrivalPresence();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const loopRef = useRef<PresenceLoop | null>(null);

  if (loopRef.current === null) {
    loopRef.current = new PresenceLoop({
      readPermission: readForegroundPermission,
      readPosition: readCoarsePosition,
      ping: reportPresence,
      onNotEnabled: () => {
        // The server says it is off: believe it, and re-read the setting.
        queryClient.setQueryData<PresenceSetting | undefined>(presenceKeys.setting(), (current) =>
          current ? { ...current, enabled: false, lastArea: null } : current
        );
        void queryClient.invalidateQueries({ queryKey: presenceKeys.setting() });
      },
    });
  }

  useEffect(() => {
    const loop = loopRef.current!;
    // Its answer changes outside the app, and nothing else tells a page that is open.
    const readPhoneAgain = () => void queryClient.invalidateQueries({ queryKey: presenceKeys.phone() });

    loop.setForeground(AppState.currentState === 'active');
    const subscriptions = [
      AppState.addEventListener('change', (state) => {
        loop.setForeground(state === 'active');
        if (state === 'active') readPhoneAgain();
      }),
    ];
    // Android's shade has a switch for location, and lies over the app without leaving it. The
    // event is Android's alone: an iPhone reports an error for whoever asks for it.
    if (Platform.OS === 'android') subscriptions.push(AppState.addEventListener('focus', readPhoneAgain));

    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      loop.setForeground(false);
    };
  }, [queryClient]);

  useEffect(() => {
    loopRef.current!.setEnabled(
      isAuthenticated && presence?.enabled === true,
      presence?.minimumIntervalSeconds
    );
  }, [isAuthenticated, presence?.enabled, presence?.minimumIntervalSeconds]);

  // The pages say "On" from here, so the loop must not rest after a no. The phone may have come
  // to allow it beside the app, as on a split screen.
  useEffect(() => {
    if (arrivals === 'noticed') loopRef.current!.wake();
  }, [arrivals]);
}

/** The root mounts this rather than calling the hook, to keep `_layout` declarative. */
export function PresenceReporter(): null {
  usePresenceReporter();
  return null;
}
