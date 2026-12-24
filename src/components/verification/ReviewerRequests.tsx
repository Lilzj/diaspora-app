import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { latestVerificationOfType } from '@/lib/api/trust-api';
import type { WireVerification } from '@/types/trust';

/** The checks that a member sends from the app, named as the Trust Centre's rows name them, each with its form. */
export const FORMS = [
  { type: 'Diaspora', name: 'Diaspora verification', form: '/verification/diaspora' },
  { type: 'Country', name: 'Country residency', form: '/verification/country' },
  { type: 'Identity', name: 'Identity verification', form: '/verification/identity' },
] as const;

export type VerificationForm = (typeof FORMS)[number]['form'];

export interface ReviewerRequest {
  id: string;
  /** Which check it is about. */
  name: string;
  /** What the reviewer asked for, in their own words. */
  words: string;
  /** Where the member sends it. */
  form: VerificationForm;
}

/**
 * What the member's reviewers wait for, 23 Dec 2026.
 *
 * Only the check says that it is the member's turn. The account goes on reading "under review", so a screen that asks
 * the account tells them to wait for somebody who is waiting for them.
 */
export function reviewerRequests(verifications: readonly WireVerification[] | null | undefined): ReviewerRequest[] {
  return FORMS.flatMap(({ type, name, form }) => {
    const check = latestVerificationOfType(verifications, type);
    if (check?.status !== 'NeedMoreInfo') return [];
    return [{ id: check.verificationId, name, words: check.rejectionReasonDetails ?? 'The reviewer needs more before deciding.', form }];
  });
}

/** On the access gateway, in place of the wait: each request, and the way to its form, which is the one thing to do there. */
export function ReviewerRequests({ requests }: { requests: ReviewerRequest[] }) {
  return (
    <View className="gap-6 mb-6">
      {requests.map(({ id, name, words, form }, index) => (
        <View key={id} className="gap-3">
          <Notice tone="warning" title={name}>
            {words}
          </Notice>
          <Button
            label="Open the form"
            variant={index === 0 ? 'primary' : 'outline'}
            accessibilityHint={name}
            onPress={() => router.push(form)}
          />
        </View>
      ))}
    </View>
  );
}
