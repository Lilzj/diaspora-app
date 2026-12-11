// The one-line safety reminder beside contact and pay actions (Phase 11).
//
// Diaspora holds no money between members, so wherever two of them are about to
// deal with each other, this says how to do it safely and links to the full page.

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';

import { Notice, NoticeText } from '@/components/Notice';
import { SAFETY_LINE, TRADING_SAFETY_ROUTE } from '@/lib/domain/trading-safety';

const openGuide = () => router.push(TRADING_SAFETY_ROUTE as never);

export function TradeSafetyNote({ compact = false }: { compact?: boolean }) {
  // In a chat's context card the note is shown even with the card collapsed, above the messages,
  // so it stays one line of reading and is itself the link, as it was: a button row under it
  // would take the thread's space. On a listing or a form there is room for the button.
  if (compact) {
    return (
      <TouchableOpacity
        onPress={openGuide}
        activeOpacity={0.7}
        accessibilityRole="link"
        accessibilityLabel={`${SAFETY_LINE} Read how to trade safely.`}
        testID="trade-safety-note"
      >
        <Notice tone="warning" icon="shield-checkmark-outline" compact accessible={false}>
          <NoticeText>
            {SAFETY_LINE} <Text className="font-semibold text-content-primary">How to trade safely</Text>
          </NoticeText>
        </Notice>
      </TouchableOpacity>
    );
  }

  return (
    <Notice
      tone="warning"
      icon="shield-checkmark-outline"
      testID="trade-safety-note"
      actions={[{ label: 'How to trade safely', onPress: openGuide }]}
    >
      {SAFETY_LINE}
    </Notice>
  );
}
