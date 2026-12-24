// Screen-capture protection (FSEC-008): what a member should not leave in a
// screenshot, a screen recording or the recent-apps preview.

import { useEffect } from 'react';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';

/**
 * One key per protected area.
 *
 * `expo-screen-capture` keeps a set of active keys and allows capture again only
 * once the set is empty. Two areas sharing a key would undo each other: the first
 * to unmount would allow capture under the other while it is still showing. Any
 * area that can be mounted alongside another therefore has a key of its own.
 */
export const SCREEN_CAPTURE_KEYS = {
  wallet: 'wallet',
  identityVerification: 'verification-identity',
  diasporaVerification: 'verification-diaspora',
  countryVerification: 'verification-country',
  appealPhotos: 'appeal-photos',
} as const;

export type ScreenCaptureKey = (typeof SCREEN_CAPTURE_KEYS)[keyof typeof SCREEN_CAPTURE_KEYS];

/**
 * Blocks screenshots and screen recording while the caller is mounted and
 * `active` is true. On Android this sets `FLAG_SECURE`, which also blanks the
 * app's preview in recent apps; on iOS it blocks recording, and screenshots from
 * iOS 13.
 *
 * What is protected, decided 30 Nov 2026:
 * - every wallet screen except a receipt, which a member may need to keep as
 *   proof of a payment and which the app offers no other way to save;
 * - the identity, diaspora and country verification screens, which handle
 *   identity documents. Phone verification shows none;
 * - an appeal while it has photos, which may show the same documents (23 Dec 2026).
 *
 * Conversations are deliberately left capturable: members screenshot messages,
 * including to keep evidence of abuse.
 *
 * Where the native module is missing (web), the screen shows unprotected rather
 * than failing, since there is nothing else it could do.
 */
export function useScreenCaptureProtection(key: ScreenCaptureKey, active = true): void {
  useEffect(() => {
    if (!active) return undefined;

    preventScreenCaptureAsync(key).catch((error: unknown) => {
      if (__DEV__) console.warn(`[screen-capture] could not protect "${key}":`, error);
    });

    return () => {
      allowScreenCaptureAsync(key).catch(() => undefined);
    };
  }, [key, active]);
}
