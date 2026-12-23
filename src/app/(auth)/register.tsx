import { meetsPasswordRules } from '@/lib/domain/password-policy';
import { PasswordRequirements } from '@/components/PasswordRequirements';
import React, { useState } from 'react';
import { Text, KeyboardAvoidingView, Pressable, ScrollView, TouchableOpacity } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { InvitationWaiting } from '@/components/KeptInvitationOpener';
import { LegalTextModal, type LegalReading } from '@/components/legal/LegalDocument';
import { useLegalDocuments } from '@/hooks/legal';
import { setRegistrationDraft } from '@/lib/platform/registration-draft';
import { checkPassword } from '@/lib/api/auth-api';
import { normaliseReferralCode, REFERRAL_CODE_MAX_LENGTH } from '@/lib/domain/referral-code';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

/**
 * The server's floor, mirrored so the member is told before the round trip.
 *
 * The backend is authoritative and will refuse a weak password with a 400; this
 * only saves a wasted request and a worse error message. It deliberately does
 * not try to reproduce the full policy — a client that guesses the rules and
 * gets them wrong rejects passwords the server would have accepted.
 */
// Moved to `lib/password-policy.ts` — four screens take a password now, and
// four copies of the rule is four chances for them to disagree.

/** The two texts the line under the form names. */
const TERMS = { document: 'terms', title: 'Terms of Service' };
const PRIVACY = { document: 'privacy', title: 'Privacy Policy' };

export default function RegisterScreen() {
  const gutter = useScreenGutter();
  // An invitation link lands here with `?ref=CODE` (`lib/app-links.ts` maps the
  // shared `/join/CODE` link onto it). The member can also type one in.
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const [referralCode, setReferralCode] = useState(() => normaliseReferralCode(ref));
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // The server's verdict on the password, asked before moving on (14 Oct 2026).
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isCheckingPassword, setIsCheckingPassword] = useState(false);
  // Off unless they say yes, and signing up does not depend on it.
  const [allowsMarketing, setAllowsMarketing] = useState(false);

  // The versions that apply as this page opens: what the two links show, and what goes with the
  // account. Without an answer, nothing is said to have been agreed to, and the member is asked
  // once they are in.
  const { data: documents } = useLegalDocuments();
  const versionOf = (text: { document: string }) =>
    documents?.find((entry) => entry.document === text.document)?.version;
  const [reading, setReading] = useState<LegalReading | null>(null);

  /**
   * Remediation Wave A.
   *
   * `POST /api/v1/auth/register` requires a password — `RegisterRequest` marks
   * it `required` — and this screen never collected one, which is part of why
   * registration had no backend call behind it at all. The field is here
   * because the server's contract says so, not because a design asked for it.
   *
   * The password does **not** go into the route params the next three screens
   * forward to each other. See `lib/registration-draft.ts`.
   */
  const handleContinue = async () => {
    // The server's password policy is asked here, at the password, rather than
    // three screens later when the account is created. It refuses more than the
    // rules listed under the field: passwords built on a common word ("password",
    // "diaspora", "football"...) or on the member's own name or email.
    setIsCheckingPassword(true);
    const verdict = await checkPassword({ password, email: email.trim(), fullName: fullName.trim() });
    setIsCheckingPassword(false);
    if (verdict && !verdict.accepted) {
      setPasswordError(verdict.message);
      return;
    }
    // `null` is no answer, not a refusal: carry on, registration checks again.
    setPasswordError(null);

    setRegistrationDraft({
      fullName,
      email: email || undefined,
      password,
      referralCode: referralCode || undefined,
      agreedTo: [TERMS, PRIVACY].flatMap((text) => {
        const version = versionOf(text);
        return version ? [{ document: text.document, version }] : [];
      }),
      allowsMarketing,
    });

    // No `phone` here any more. This screen used to read one from its own route
    // params and forward it onward, but nothing ever supplied it — so the value
    // travelled through four screens as `undefined` and registration failed at
    // the last step for every member. The number is now collected on
    // `phone.tsx`, after the country of residence is known, because that country
    // fixes its calling code.
    router.push({
      pathname: '/(auth)/choose-origin',
      params: { fullName, email },
    });
  };

  const canContinue =
    fullName.trim() !== '' && email.trim() !== '' && meetsPasswordRules(password);

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-card">
      <ScreenHeader variant="large" title="Join your community" />

      <KeyboardAvoidingView
        behavior="padding"
        className="flex-1"
      >
        <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: gutter }} keyboardShouldPersistTaps="handled">
          <InvitationWaiting className="mb-6" />
          <Text className="text-base text-content-muted mb-8 leading-relaxed">
            Welcome to Diaspora! Let's get your profile set up so you can find verified local services, read trusted guides, and connect with other residents.
          </Text>

          <Input
            label="Full name"
            placeholder="e.g. Amara Kone"
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
            className="mb-4"
          />

          <Input
            label="Email address"
            placeholder="e.g. amara@diaspora.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          {/* Under the field it is about (VI-034). It sat under the referral code and
              said this was for signing in "if you ever lose access to your phone
              number": signing in has been by email and password alone since October. */}
          <Text className="text-xs text-content-muted mt-1 mb-4">
            You will sign in with this email and your password.
          </Text>

          {/* The server's word on the password is the field's own error, under it,
              not under the referral code (VI-034). */}
          <Input
            label="Password"
            placeholder="Your password"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              setPasswordError(null);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            error={passwordError ?? undefined}
          />
          <PasswordRequirements password={password} />

          {/* Room after the checklist, as the other password screens leave it: the
              next label sat on its last line (VI-034). */}
          <Input
            label="Referral code (optional)"
            placeholder="From the member who invited you"
            value={referralCode}
            onChangeText={(value) => setReferralCode(normaliseReferralCode(value))}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={REFERRAL_CODE_MAX_LENGTH}
            className="mt-5 mb-4"
          />

          <Pressable
            onPress={() => setAllowsMarketing((value) => !value)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: allowsMarketing }}
            accessibilityLabel="Send me news about Diaspora by email"
            accessibilityHint="Optional"
            className="flex-row items-center min-h-[44px] active:opacity-75"
          >
            <Icon
              name={allowsMarketing ? 'checkbox' : 'square-outline'}
              size="sm"
              tone={allowsMarketing ? 'selection-control' : 'muted'}
            />
            <Text className="flex-1 ml-3 text-sm text-content-primary">Send me news about Diaspora by email</Text>
          </Pressable>
          <Text className="text-xs text-content-muted">
            Optional. You can change this in Settings, under Notifications.
          </Text>

          <Text className="mt-4 text-xs text-content-muted leading-relaxed">
            By creating an account, you agree to our{' '}
            <Text
              onPress={() => setReading({ ...TERMS, version: versionOf(TERMS) })}
              accessibilityRole="link"
              className="text-content-link font-semibold underline"
            >
              {TERMS.title}
            </Text>{' '}
            and{' '}
            <Text
              onPress={() => setReading({ ...PRIVACY, version: versionOf(PRIVACY) })}
              accessibilityRole="link"
              className="text-content-link font-semibold underline"
            >
              {PRIVACY.title}
            </Text>
            .
          </Text>
        </ScrollView>

        <Gutter className="py-6">
          <Button
            label={isCheckingPassword ? 'Checking your password…' : 'Next: choose origin'}
            disabled={!canContinue || isCheckingPassword}
            onPress={() => void handleContinue()}
          />
          <TouchableOpacity
            onPress={() => router.push('/(auth)/login')}
            className="mt-4 py-2 items-center active:opacity-75"
          >
            <Text className="text-sm text-content-muted font-medium">
              Already have an account? <Text className="font-bold text-content-link">Sign in</Text>
            </Text>
          </TouchableOpacity>
        </Gutter>
      </KeyboardAvoidingView>

      <LegalTextModal reading={reading} onClose={() => setReading(null)} />
    </SafeAreaView>
  );
}
