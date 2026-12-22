import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Gutter } from '@/components/layout/gutter';
import { useAnswerOwnershipOffer } from '@/hooks/community-life';
import { refusalReason } from '@/lib/api/community-life-api';
import { backOr } from '@/lib/platform/navigation';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { OwnershipOfferWire } from '@/types/community-life';
import { readableDate } from './CommunityCards';
import { CommunityScreen } from './CommunityScreen';
import { NoteSheet } from './NoteSheet';

const UNANSWERED = 'That could not be sent just now. Open this page again in a moment to check.';

const startVerification = () => router.push('/verification/diaspora');

interface OwnershipOfferForYouProps {
  offer: OwnershipOfferWire;
  onRefresh: () => void;
  /** They have answered. It is read again at once, and this goes on showing the offer while it closes. */
  onAnswered: () => void;
}

/**
 * The offer of an organisation, for the member who was asked to take it over.
 *
 * Anybody may decline. Accepting takes a verified account, as creating an organisation does, and
 * this says so before it is refused.
 */
export function OwnershipOfferForYou({ offer, onRefresh, onAnswered }: OwnershipOfferForYouProps) {
  const { showAlert, showToast } = useNotification();
  const { mutateAsync: answer, isPending, variables } = useAnswerOwnershipOffer(offer.organizationId);
  const [isDeclining, setIsDeclining] = useState(false);

  // The server's own word on who may run an organisation. Unknown until the session is restored, and
  // that is not a no.
  const access = useAuthStore((state) => state.access);
  const isUnverified = access !== null && !access.grantedFeatures.includes('organizations.create');

  const owner = offer.offeredByName?.trim() || 'The owner';
  const until = readableDate(offer.expiresAt);
  const message = offer.message?.trim();

  const finish = (title: string, words: string) => {
    onAnswered();
    showToast({ type: 'success', title, message: words });
    backOr(`/community-life/org/${offer.organizationId}`);
  };

  const accept = async () => {
    try {
      await answer({ offerId: offer.offerId, accept: true });
    } catch (cause) {
      const reason = refusalReason(cause);
      const isAboutTheAccount = !reason && cause instanceof FinancialError && cause.kind === 'forbidden';
      showAlert(
        isAboutTheAccount
          ? {
              type: 'error',
              title: 'Verification needed first',
              message: `Taking an organisation over needs a verified Diaspora account. You can still accept until ${until}.`,
              buttons: [
                { text: 'Not now', style: 'cancel' },
                { text: 'Verify now', onPress: startVerification },
              ],
            }
          : { type: 'error', title: 'Not accepted', message: reason ?? UNANSWERED }
      );
      return;
    }
    finish('It is yours', `You own ${offer.organizationName} now.`);
  };

  const confirmAccept = () =>
    showAlert({
      type: 'question',
      title: `Take over ${offer.organizationName}?`,
      message: `You become its owner at once, and ${owner} an administrator.`,
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Take it over', onPress: () => void accept() },
      ],
    });

  const decline = async (reason: string) => {
    try {
      await answer({ offerId: offer.offerId, accept: false, reason });
    } catch (cause) {
      return refusalReason(cause) ?? UNANSWERED;
    }
    finish('Declined', `${owner} has been told.`);
    return null;
  };

  return (
    <>
      <CommunityScreen
        title="Take this organisation over"
        load={{ onRefresh }}
        footer={
          <View className="flex-row gap-2">
            <Button
              label="Decline"
              variant="outline"
              fullWidth={false}
              className="flex-1"
              disabled={isPending}
              onPress={() => setIsDeclining(true)}
            />
            <Button
              label={isUnverified ? 'Verify now' : 'Accept'}
              fullWidth={false}
              className="flex-1"
              isLoading={isPending && variables.accept}
              disabled={isPending}
              onPress={isUnverified ? startVerification : confirmAccept}
            />
          </View>
        }
      >
        <Gutter className="pt-5 pb-4 gap-4">
          <Text accessibilityRole="header" className="text-xl font-bold text-content-primary">
            {offer.organizationName}
          </Text>
          <Text className="text-sm text-content-secondary leading-relaxed">
            {owner} has asked you to take it over. You can answer until {until}.
          </Text>
          {message ? <Text className="text-sm text-content-primary leading-relaxed">“{message}”</Text> : null}
          <Text className="text-sm text-content-secondary leading-relaxed">
            If you accept, you own it and decide who helps to run it. {owner} stays on as an administrator. You
            cannot leave until somebody else takes it over.
          </Text>
          <Text className="text-sm text-content-secondary leading-relaxed">
            If you decline, nothing changes. {owner} is told either way.
          </Text>
          {isUnverified ? (
            <Notice tone="info" title="Accepting needs a verified Diaspora account">
              Finish verification, then come back here before the offer runs out.
            </Notice>
          ) : null}
        </Gutter>
      </CommunityScreen>

      {isDeclining ? (
        <NoteSheet
          title="Decline this offer?"
          explanation="Nothing changes for the organisation, and its owner is told that you declined. If you write a reason, its owner can read it."
          noteLabel="Reason"
          action="Decline"
          failedTitle="Not declined"
          onSend={decline}
          onClose={() => setIsDeclining(false)}
        />
      ) : null}
    </>
  );
}
