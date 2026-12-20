// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Changing your phone number (Frontend Phase 16, §18 · §68)
//
// ── What changed here ────────────────────────────────────────────────────────
//
// This screen once simulated the whole flow: two `setTimeout` calls stood in for
// sending an SMS and checking a code, **any** six digits were accepted, and it
// wrote `Phone → Approved` into the trust store. §68 forbids fake provider
// behaviour inside a screen, and whether a number is verified is the platform's
// claim about a member, never the client's.
//
// Until 20 Dec 2026 it still could not change the number. It asked for a code
// with a purpose the server did not know (`changePhone`), and no route moved a
// member to a new number (FRONTEND-PHASE16-GAP-010). Backend #134 built the
// change the owner asked for, in the email change's shape:
//
//   1. The new number and the current password. The server checks the password,
//      texts a code to the new number and emails the account.
//   2. The code. The server changes the number, marks it verified and signs
//      every other device out.
//
// Another code needs the password again (the server has no separate resend for
// this purpose), so the screen keeps it while the member is here and forgets it
// when they finish or leave.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from '@/components/layout/KeyboardAwareScrollView';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Notice, NoticeText } from '@/components/Notice';
import { PhoneInputWithCode } from '@/components/PhoneInputWithCode';
import { useAuthStore } from '@/store/auth';
import { toOtpChallengeState, type OtpChallengeState } from '@/lib/api/integrations-api';
import { confirmPhoneChange, isPhoneChangeError, requestPhoneChange } from '@/lib/api/auth-api';
import { isIntegrationError } from '@/lib/integrations/errors';
import { trackIntegrationEvent } from '@/lib/integrations/events';
import { IntegrationErrorNotice } from '@/components/integrations';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';

type Step = 'display' | 'request' | 'verify';

interface ScreenError {
  message: string;
  hint: string | null;
  retryAfterSeconds: number | null;
}

/** What a failure says on screen: the server's words where it gave them. */
function describe(cause: unknown, fallback: string): ScreenError {
  return isIntegrationError(cause)
    ? { message: cause.message, hint: cause.hint ?? null, retryAfterSeconds: cause.retryAfterSeconds ?? null }
    : { message: fallback, hint: 'Check your connection.', retryAfterSeconds: null };
}

export default function PhoneVerificationScreen() {
  const gutter = useScreenGutter();
  const currentPhone = useAuthStore((state) => state.user?.phone ?? null);
  const updateUser = useAuthStore((state) => state.updateUser);

  const [phoneNumber, setPhoneNumber] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [step, setStep] = useState<Step>('display');
  const [isLoading, setIsLoading] = useState(false);
  const [challenge, setChallenge] = useState<OtpChallengeState | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<ScreenError | null>(null);
  const [changed, setChanged] = useState(false);

  const phoneDigits = phoneNumber.replace(/\D/g, '');

  /** What each step will not go forward without, by the name on the field. */
  const requiredByStep: Record<Step, { label: string; ok: boolean }[]> = {
    display: [],
    request: [
      { label: 'New phone number', ok: phoneDigits.length > 0 },
      { label: 'Current password', ok: currentPassword.length > 0 },
    ],
    verify: [{ label: 'Code', ok: otpCode.length === 6 }],
  };

  const stillNeeded = requiredByStep[step]
    .filter((field) => !field.ok)
    .map((field) => field.label);

  /** What sending a code needs, on whichever step: a new code needs what the first one did. */
  const stillNeededToSend = requiredByStep.request
    .filter((field) => !field.ok)
    .map((field) => field.label);

  /** Each step's title, in the header: one title per screen (VI-041), not a bar title over a large one. */
  const header: Record<Step, { title: string; subtitle?: string }> = {
    display: { title: 'Your phone number' },
    request: {
      title: 'Change your number',
      subtitle: 'Enter your current password, and we will text a 6-digit code to the new number.',
    },
    verify: { title: 'Enter the code', subtitle: `Enter the 6-digit code sent to ${phoneNumber}` },
  };

  /**
   * A number that is there and will not do. Deliberately loose: the stricter
   * check belongs in `PhoneInputWithCode`, which owns the country code. This is
   * the minimum that stops an obviously empty request costing the platform a text.
   */
  const valueProblem =
    step === 'request' && stillNeeded.length === 0 && phoneDigits.length < 7
      ? 'That does not look like a phone number. Include the country code.'
      : null;

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setInterval(() => setSecondsLeft((previous) => previous - 1), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const handleRequestCode = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const next = toOtpChallengeState(await requestPhoneChange({ phoneNumber, currentPassword }));
      setChallenge(next);
      setSecondsLeft(next.cooldownSeconds);
      setOtpCode('');
      setStep('verify');
      trackIntegrationEvent('verification.otp.requested', { provider: 'sms.platform' });
    } catch (cause) {
      setError(describe(cause, 'We could not send a code.'));
      // A refused password or number is fixed on the first step.
      if (isPhoneChangeError(cause) && ['wrongPassword', 'sameNumber', 'invalid'].includes(cause.refusal)) {
        setStep('request');
      }
      trackIntegrationEvent('verification.otp.failed', { provider: 'sms.platform' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirm = async () => {
    setIsLoading(true);
    setError(null);

    try {
      await confirmPhoneChange({ phoneNumber, code: otpCode });
      // The server changed and verified the number; this copy follows it.
      updateUser({ phone: phoneNumber, isPhoneVerified: true });
      setCurrentPassword('');
      setOtpCode('');
      setChallenge(null);
      setChanged(true);
      setStep('display');
      trackIntegrationEvent('verification.otp.succeeded', { provider: 'sms.platform' });
    } catch (cause) {
      setError(describe(cause, 'We could not check the code.'));
      trackIntegrationEvent('verification.otp.failed', { provider: 'sms.platform' });
    } finally {
      setIsLoading(false);
    }
  };

  const errorNotice = error ? (
    <View className="mb-4">
      <IntegrationErrorNotice message={error.message} hint={error.hint} retryAfterSeconds={error.retryAfterSeconds} />
    </View>
  ) : null;

  const stillNeededLine =
    stillNeeded.length > 0 ? (
      <Text className="text-xs font-semibold text-content-muted mb-3">Still needed: {stillNeeded.join(', ')}</Text>
    ) : valueProblem ? (
      <Text className="text-xs font-semibold text-content-muted mb-3">{valueProblem}</Text>
    ) : null;

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-card">
      <ScreenHeader variant="large" title={header[step].title} subtitle={header[step].subtitle} />

      {/* A plain ScrollView is not enough on Android 15+: the window never
          resizes for the keyboard, so the viewport stays full height and the
          bottom of the form sits behind the IME with nothing to scroll. */}
      <KeyboardAwareScrollView className="flex-1 py-6" contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 40 }}>
        {step === 'display' ? (
          <View>
            {changed ? (
              <Notice tone="success" title="Your phone number was changed" className="mb-6">
                <NoticeText>Any other device signed in to your account was signed out.</NoticeText>
              </Notice>
            ) : null}

            <Text className="text-sm text-content-muted leading-relaxed mb-6">
              Your number secures your account. It is also required before you can post jobs or
              sell in the marketplace.
            </Text>

            <Card variant="inset" padding="lg" className="w-full mb-6">
              <Text className="text-xs text-content-muted font-bold uppercase tracking-widest mb-2">
                Number on your account
              </Text>
              <Text className="text-xl font-bold text-content-primary">{currentPhone ?? 'Not set'}</Text>
            </Card>

            <Button
              label="Change phone number"
              variant="outline"
              onPress={() => {
                setChanged(false);
                setError(null);
                setStep('request');
              }}
              className="w-full"
            />
          </View>
        ) : null}

        {step === 'request' ? (
          <View>
            <PhoneInputWithCode label="New phone number" value={phoneNumber} onChangePhone={setPhoneNumber} />

            <Text className="text-xs text-content-muted font-bold uppercase tracking-widest mb-2">Current password</Text>
            <Input
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              accessibilityLabel="Current password"
              className="mb-6"
            />

            {errorNotice}
            {stillNeededLine}

            <Button
              label={isLoading ? 'Sending…' : 'Send code'}
              disabled={isLoading || stillNeeded.length > 0 || valueProblem !== null}
              onPress={() => void handleRequestCode()}
              className="w-full"
            />
          </View>
        ) : null}

        {step === 'verify' ? (
          <View>
            <Text className="text-xs text-content-muted font-bold uppercase tracking-widest mb-2">
              Verification code
            </Text>
            <Input
              value={otpCode}
              onChangeText={(text) => setOtpCode(text.replace(/\D/g, ''))}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="123456"
              accessibilityLabel="Verification code"
              className="mb-6"
            />

            {errorNotice}
            {stillNeededLine}

            {challenge && !challenge.isServerAuthoritative ? (
              <Text className="text-xs text-content-muted font-semibold leading-relaxed mb-4">
                The resend timer is this app’s estimate. The server does not yet say how long to wait.
              </Text>
            ) : null}

            <Button
              label={isLoading ? 'Checking…' : 'Confirm new number'}
              disabled={isLoading || stillNeeded.length > 0}
              onPress={() => void handleConfirm()}
              className="w-full mb-3"
            />
            <Button
              label={secondsLeft > 0 ? `Resend in ${secondsLeft}s` : 'Send a new code'}
              variant="outline"
              disabled={secondsLeft > 0 || isLoading || stillNeededToSend.length > 0}
              onPress={() => void handleRequestCode()}
              className="w-full"
            />
          </View>
        ) : null}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}
