/**
 * Which emails a member has stopped, said on the settings screen (24 Dec 2026).
 *
 * Every email that may be switched off has a link that stops all of its kind,
 * and the page behind it says that this can be changed here. Until now nothing
 * here did, so a member saw "Jobs" switched on and got no emails about jobs.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/Button';
import type { NotificationSubscription } from '@/lib/api/notifications-api';
import { dateWords, spokenDate } from '@/lib/domain/date-words';

/** Under one kind of notice: since when its emails are stopped, and a way to get them again. */
export function StoppedEmails({
  subscription,
  emailIsOn,
  disabled,
  onAskAgain,
}: {
  subscription: NotificationSubscription | undefined;
  /** The general email switch. */
  emailIsOn: boolean;
  /** While a change is being saved. */
  disabled: boolean;
  onAskAgain: () => void;
}) {
  if (!subscription?.unsubscribedAt) return null;

  const { displayName, unsubscribedAt, unsubscribeSource } = subscription;
  // Nobody asks for a bounce: the address stopped accepting mail.
  const words = (date: string) =>
    unsubscribeSource === 'bounce'
      ? `We stopped these emails on ${date}, because your address did not accept them.`
      : `You unsubscribed from these emails on ${date}.`;
  const more = emailIsOn ? '' : ' Email is switched off above, so only the most important ones would come.';

  return (
    <View className="border-t border-subtle px-4 pt-3 pb-4">
      <Text
        className="text-xs font-semibold leading-relaxed text-content-secondary mb-3"
        accessibilityLabel={words(spokenDate(unsubscribedAt)) + more}
      >
        {words(dateWords(unsubscribedAt)) + more}
      </Text>
      <Button
        label="Get these emails again"
        accessibilityLabel={`Get emails about ${displayName} again`}
        variant="outline"
        size="sm"
        disabled={disabled}
        onPress={onAskAgain}
      />
    </View>
  );
}

/** Without an answer the rows below would look as if nothing was stopped, so it is said once above them. */
export function StoppedEmailsUnknown({ isChecking, onRetry }: { isChecking: boolean; onRetry: () => void }) {
  return (
    <View className="mb-2.5">
      <Text className="text-xs font-semibold leading-relaxed text-content-secondary mb-2">
        We could not check which emails you have unsubscribed from.
      </Text>
      <Button
        label="Check again"
        accessibilityLabel="Check again which emails you have unsubscribed from"
        variant="outline"
        size="sm"
        isLoading={isChecking}
        onPress={onRetry}
      />
    </View>
  );
}
