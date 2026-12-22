import { useEffect, useRef } from 'react';
import { router, useSegments } from 'expo-router';
import { Notice } from '@/components/Notice';
import { memberRouteDecision } from '@/lib/platform/member-route';
import { useAuthStore } from '@/store/auth';
import { useKeptInvitation, type KeptInvitation } from '@/store/kept-invitation';

/**
 * Opens an invitation that came by link, once whoever holds the phone is in.
 *
 * The only thing that does. A link tapped in the running app, one that started it, and one kept from
 * before all wait in the same store, so none is opened twice.
 *
 * Tried once for each time they come in: a session that ends while the invitation is being opened
 * takes them to the login screen, and it opens again after that.
 */
export function KeptInvitationOpener() {
  const invitation = useKeptInvitation((state) => state.invitation);
  const isIn = useAuthStore(
    (state) =>
      memberRouteDecision({
        status: state.status,
        isAuthenticated: state.isAuthenticated,
        isExploringLimited: state.isExploringLimited,
        accountState: state.user?.accountState,
      }) === 'enter'
  );
  const group = useSegments()[0] as string | undefined;
  const opened = useRef<KeptInvitation | null>(null);

  useEffect(() => {
    void useKeptInvitation.getState().restore();
  }, []);

  useEffect(() => {
    if (!isIn) {
      opened.current = null;
      return;
    }
    // These pages are about to move them on, and would put the next page in this one's place.
    if (!group || group === '(auth)' || group === 'access-gateway') return;
    if (!invitation || opened.current === invitation) return;

    opened.current = invitation;
    router.push('/community-life/invitation');
  }, [invitation, isIn, group]);

  return null;
}

/** On the pages between somebody and the invitation they tapped: that it has not been lost. */
export function InvitationWaiting({ className }: { className?: string }) {
  const isWaiting = useKeptInvitation((state) => state.invitation !== null);
  if (!isWaiting) return null;

  return (
    <Notice title="You have an invitation" accessibilityRole="alert" className={className}>
      Sign in or create your account, and it opens by itself.
    </Notice>
  );
}
