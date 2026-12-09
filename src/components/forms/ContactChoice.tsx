import React from 'react';
import { View, Text } from 'react-native';

import { ChoiceCard } from '@/components/ChoiceCard';

interface ContactChoiceProps {
  /** True when members may also see the contact details; false for in-app messages only. */
  shareDetails: boolean;
  onChange: (shareDetails: boolean) => void;
  /** The second option, worded for what this form collects ("Messages, phone or email"). */
  sharedLabel: string;
  sharedDetail: string;
  privateDetail?: string;
}

/**
 * "How should people reach you": in-app messages only, or messages plus the
 * contact details the form collected.
 *
 * Two options, from the housing wizard, shared since 16 Oct 2026: the
 * marketplace had its own three-way list (in-app, call, email) with no email
 * field anywhere on the form. Messaging is never switched off by sharing a
 * number, so the second option is always "both", never "instead".
 */
export function ContactChoice({
  shareDetails,
  onChange,
  sharedLabel,
  sharedDetail,
  privateDetail = 'Your contact details stay private. Members reach you in the app.',
}: ContactChoiceProps) {
  const choices = [
    { share: false, label: 'Diaspora messages only', detail: privateDetail },
    { share: true, label: sharedLabel, detail: sharedDetail },
  ];

  return (
    <View>
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">
        How should people reach you
      </Text>
      {choices.map((choice) => (
        <ChoiceCard
          key={choice.label}
          title={choice.label}
          description={choice.detail}
          selected={shareDetails === choice.share}
          onPress={() => onChange(choice.share)}
          className="mb-2.5"
        />
      ))}
    </View>
  );
}
