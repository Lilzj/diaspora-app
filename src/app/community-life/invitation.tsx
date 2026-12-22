// ─────────────────────────────────────────────────────────────────────────────
// Opening an invitation to an organisation, from the link somebody was sent
//
// Added 22 Dec 2026. It has nothing of its own to show. The server turns the
// link into an invitation, and the organisation's page is where that is accepted
// or declined, so this goes there. It stays only to say why it could not.
//
// The code is not in this screen's address. It waits in the store until whoever
// tapped the link is signed in, and `KeptInvitationOpener` brings them here.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect } from 'react';
import { router } from 'expo-router';
import { CommunityScreen } from '@/components/community';
import { Gutter } from '@/components/layout/gutter';
import { ListState } from '@/components/ListState';
import { useOpenInvitation } from '@/hooks/community-life';
import { refusalReason } from '@/lib/api/community-life-api';
import { useNotification } from '@/providers/notification-provider';
import { useKeptInvitation } from '@/store/kept-invitation';

export default function InvitationScreen() {
  const { showToast } = useNotification();
  const invitation = useKeptInvitation((state) => state.invitation);
  const { mutate: open, data: membership, error, isIdle } = useOpenInvitation();

  // Once for each tap on a link, one that comes while this is on the screen included.
  useEffect(() => {
    if (invitation) open(invitation);
  }, [invitation, open]);

  useEffect(() => {
    if (!membership) return;
    // The page shows an invitation. Somebody who had asked to join is in, and it would not say so.
    if (membership.status === 'Active') showToast({ type: 'success', title: 'You are a member' });
    router.replace(`/community-life/org/${membership.organizationId}` as never);
  }, [membership, showToast]);

  const refusal = refusalReason(error);
  const isUnanswered = Boolean(error) && !refusal;

  const problem = () => {
    if (refusal) return { title: 'This invitation cannot be used', message: refusal };
    if (isUnanswered) {
      return {
        title: 'We could not open your invitation',
        message: 'It is kept on this phone. Check your connection and try again.',
      };
    }
    if (isIdle && !invitation) {
      return { title: 'We could not find that invitation', message: 'Open the whole link you were sent.' };
    }
    return null;
  };
  const shown = problem();

  return (
    <CommunityScreen title="Invitation">
      <Gutter>
        <ListState
          loading={!shown}
          loadingLabel="Opening your invitation"
          error={shown && { icon: 'mail-outline', ...shown }}
          onRetry={isUnanswered && invitation ? () => open(invitation) : undefined}
        />
      </Gutter>
    </CommunityScreen>
  );
}
