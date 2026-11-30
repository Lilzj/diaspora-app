import { Stack, useSegments } from 'expo-router';
import { RequireMember } from '@/components/RequireMember';
import { SCREEN_CAPTURE_KEYS, useScreenCaptureProtection } from '@/hooks/screen-capture';

/**
 * The wallet stack.
 *
 * The route names are not a client-side choice. B13's billing notification
 * templates already deep-link to `/wallet`, `/wallet/payments/{id}`,
 * `/wallet/subscription`, `/wallet/placements/{id}` and
 * `/wallet/receipts/{reference}` — those routes were declared by the backend
 * before this surface existed, and PSR-1.1's readiness report names them as
 * "the names the backend already emits". Building against anything else would
 * mean every billing notification falling back to the inbox.
 */
export default function WalletLayout() {
  // Balances, history and payout accounts stay out of screenshots, recordings
  // and the recent-apps preview (FSEC-008), on every screen this stack holds or
  // will hold. A receipt is the one exception: a member may need to keep it as
  // proof of a payment, and a screenshot is the only way the app offers.
  const segments = useSegments();
  useScreenCaptureProtection(SCREEN_CAPTURE_KEYS.wallet, !isReceipt(segments));

  return (
    <RequireMember>
      <Stack screenOptions={{ headerShown: false }} />
    </RequireMember>
  );
}

/** Whether the screen showing is a receipt, `/wallet/receipts/{reference}`. */
function isReceipt(segments: readonly string[]): boolean {
  const wallet = segments.indexOf('wallet');
  return wallet >= 0 && segments[wallet + 1] === 'receipts';
}
