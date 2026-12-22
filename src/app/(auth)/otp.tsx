// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — OTP verification (Frontend Phase 16, §18 · §57 · §68)
//
// ── What changed here, and why it is the most consequential edit in the phase ─
//
// This screen previously signed the member in **from its `catch` block**. When
// `POST /auth/otp/verify` failed for any reason — a timeout, a 500, no network,
// a wrong code — it fabricated a user, chose an account state from the last
// three digits of the phone number, and called `login()` with the literal token
// `mock-jwt-token`.
//
// That is an authentication bypass reachable by anybody, on the real login
// screen, by putting the device in aeroplane mode. It also fabricated
// `DiasporaVerified` and `Suspended` account states, which drive the access
// gateway — so the fallback did not merely sign somebody in, it chose their
// permissions.
//
// It is gone. A transport failure is now a failure, and the member is told so.
//
// The simulated clipboard code — a `setTimeout` that filled the boxes with
// `987654` after 1.5 seconds — is gone too. §68 forbids fake provider behaviour
// inside a screen, and this one was worse than most: it auto-submitted, so on a
// slow connection the screen would submit a code the member never typed.
//
// ── What replaced them ───────────────────────────────────────────────────────
//
// One adapter. `sendOtp` and `verifyOtp` in `lib/integrations-api.ts` wrap the
// same certified routes and return `OtpChallengeState`, which carries the
// cooldown, expiry and attempts — and an `isServerAuthoritative` flag saying
// whether those came from the server or are the client's conservative defaults
// (FRONTEND-PHASE16-GAP-010). The countdown is honest about which it is showing.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, Animated, Easing } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from '@/components/layout/KeyboardAwareScrollView';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Notice } from '@/components/Notice';
import { Input } from '@/components/Input';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { useAuthStore } from '@/store/auth';
import { useKeptInvitation } from '@/store/kept-invitation';
import { routeForAccess } from '@/lib/platform/auth-destination';
import { sendOtp, type OtpChallengeState } from '@/lib/api/integrations-api';
import { verifyPhone } from '@/lib/api/auth-api';
import { deletionCancelledToast } from '@/lib/api/privacy-api';
import { isIntegrationError } from '@/lib/integrations/errors';
import { useNotification } from '@/providers/notification-provider';
import { registerPushToken } from '@/lib/integrations/push-lifecycle';
import { trackIntegrationEvent } from '@/lib/integrations/events';
import { useThemeTokens } from '@/design-system';
import { useScreenGutter } from '@/components/layout/gutter';

const OTP_LENGTH = 6;

export default function OtpScreen() {
  const gutter = useScreenGutter();
  const tokens = useThemeTokens();

  /**
   * Registration only. Email and password is the one way to sign in (decided
   * 5 Oct 2026), so this screen no longer has a sign-in branch: it confirms a
   * new member's phone at `POST /auth/verify-phone` and nothing else. It used to
   * fall back to code sign-in whenever `purpose` was missing.
   *
   * The three challenge params come from registration, where the server returns
   * a real `OtpChallengeResponse` inside `RegistrationResponse`.
   */
  const {
    phone,
    expiresAt,
    attemptsRemaining,
    resendAvailableInSeconds,
    codeNotSent,
  } = useLocalSearchParams<{
    /** Absent when the member came from sign-in: then this screen asks for it. */
    phone?: string;
    expiresAt?: string;
    attemptsRemaining?: string;
    resendAvailableInSeconds?: string;
    /** '1' when the account was created and its first text failed (16 Dec 2026). */
    codeNotSent?: string;
  }>();

  // Whether a code has gone to the phone at all. Not, after a failed first text:
  // then the screen says so and offers to send it now, with no countdown.
  const [codeSent, setCodeSent] = useState(codeNotSent !== '1');

  // The number the code goes to. Sign-in knows an email and a password, not the phone,
  // so a member sent here from sign-in types the number they signed up with.
  const askForPhone = !phone;
  const [phoneNumber, setPhoneNumber] = useState(phone ?? '');
  const number = phoneNumber.replace(/\s+/g, '');

  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  // The box being typed into wears the focus edge, as every field does (VI-082).
  const [focusedDigit, setFocusedDigit] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [challenge, setChallenge] = useState<OtpChallengeState | null>(() =>
    // Seeded from the server where registration supplied it. `isServerAuthoritative`
    // is the difference between a countdown the backend will honour and one the
    // client invented, and the screen renders that distinction.
    expiresAt
      ? {
          sentAt: new Date().toISOString(),
          expiresAt,
          cooldownSeconds: Number(resendAvailableInSeconds) || 60,
          maxAttempts: Number(attemptsRemaining) || 5,
          attemptsRemaining: Number(attemptsRemaining) || 5,
          deliveryState: 'sent',
          isServerAuthoritative: true,
        }
      : null
  );
  const [secondsLeft, setSecondsLeft] = useState(() =>
    codeNotSent === '1' ? 0 : Number(resendAvailableInSeconds) || 60
  );

  const inputs = useRef<(React.ComponentRef<typeof TextInput> | null)[]>([]);
  const adoptSession = useAuthStore((s) => s.adoptSession);
  const { showToast } = useNotification();

  const successScale = useRef(new Animated.Value(0.3)).current;
  const successOpacity = useRef(new Animated.Value(0)).current;

  // The resend countdown. Seeded from the server's `cooldownSeconds` where one
  // is returned, and from the client's conservative default where it is not —
  // guessing the stricter interval means a "Resend" button that works rather
  // than one that 429s.
  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setInterval(() => setSecondsLeft((previous) => previous - 1), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const handleVerify = useCallback(
    async (codeToVerify?: string) => {
      const code = codeToVerify ?? otp.join('');
      if (code.length < OTP_LENGTH) {
        setError('Please enter the full code');
        return;
      }
      if (!number) {
        setError('Enter the phone number you signed up with.');
        return;
      }

      setIsLoading(true);
      setError('');
      setHint(null);

      try {
        const result = await verifyPhone({ phoneNumber: number, code });

        trackIntegrationEvent('verification.otp.succeeded', { provider: 'sms.platform' });

        // `adoptSession` is the only way into an authenticated state, and it
        // takes a value only the server can mint. The token pair is persisted
        // before this resolves, so the session survives the restart that used to
        // end it.
        await adoptSession(result);

        // Confirming the phone signs the member in, so it can cancel a deletion
        // they had asked for, as the password sign-in can. Said once, the same way.
        const kept = deletionCancelledToast(result);
        if (kept) showToast(kept);

        // §44: the push token is registered for *this* member, immediately after
        // the session exists. Fire-and-forget — a notification registration that
        // failed must never block signing in — and the lifecycle is idempotent,
        // so the next foreground retries it.
        void registerPushToken(result.user.id).catch(() => {});

        // An invitation is waiting to be opened. The root layout takes them out of these pages,
        // and the move below comes a second later: it would put another screen in its place.
        if (useKeptInvitation.getState().invitation) return;

        // The destination is the server's, not a guess. `access.destination` is
        // computed for this sign-in and travels with the tokens precisely so a
        // client never has to re-derive where somebody should land.
        triggerSuccessAnimation(result.access?.destination, result.access?.accessState);
      } catch (cause) {
        // No fallback. See the file header — a transport failure is a failure.
        trackIntegrationEvent('verification.otp.failed', {
          provider: 'sms.platform',
          errorKind: isIntegrationError(cause) ? cause.kind : 'UnknownError',
        });

        if (isIntegrationError(cause)) {
          setError(cause.message);
          setHint(cause.hint ?? null);
          if (cause.kind === 'RateLimited' && cause.retryAfterSeconds != null) {
            setSecondsLeft(cause.retryAfterSeconds);
          }
        } else {
          setError('We could not check that code.');
          setHint('Check your connection and try again.');
        }

        // Cleared so a member does not tap "Verify" on a code the server has
        // already rejected, burning another of their remaining attempts.
        setOtp(Array(OTP_LENGTH).fill(''));
        inputs.current[0]?.focus();
      } finally {
        setIsLoading(false);
      }
    },
    // `triggerSuccessAnimation` is declared below this callback, so naming it
    // here would read the binding before its initialiser runs and throw on
    // every render. It closes over animated values and `router`, none of which
    // vary per render, so the omission costs nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [otp, number, adoptSession, showToast]
  );

  // Auto-submit when all six boxes are filled. Safe now that nothing fills them
  // on the member's behalf.
  useEffect(() => {
    const code = otp.join('');
    if (code.length === OTP_LENGTH && !isLoading && !isSuccess) {
      void handleVerify(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp]);

  const handleChange = (text: string, index: number) => {
    const cleaned = text.replace(/[^0-9]/g, '');

    // A genuine paste from the member's own clipboard, which is a real and
    // useful behaviour — unlike the simulated one this screen used to have.
    if (cleaned.length >= 5) {
      const next = [...otp];
      for (let position = 0; position < OTP_LENGTH; position += 1) {
        if (position < cleaned.length) next[position] = cleaned[position];
      }
      setOtp(next);
      setError('');
      inputs.current[OTP_LENGTH - 1]?.focus();
      return;
    }

    const next = [...otp];
    next[index] = cleaned.slice(-1);
    setOtp(next);
    setError('');

    if (cleaned && index < OTP_LENGTH - 1) inputs.current[index + 1]?.focus();
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !otp[index] && index > 0) inputs.current[index - 1]?.focus();
  };

  // `GATED_ACCESS_STATES` and the destination rule moved to
  // `lib/auth-destination.ts` when sign-in with an email address and a password
  // became a second screen that has to make the same decision. Two copies of a
  // rule about what a member may see is exactly what drifts.

  const triggerSuccessAnimation = (destination?: string, accessState?: string) => {
    setIsSuccess(true);
    Animated.parallel([
      Animated.spring(successScale, { toValue: 1, tension: 50, friction: 7, useNativeDriver: true }),
      Animated.timing(successOpacity, {
        toValue: 1,
        duration: 250,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setTimeout(() => {
        // `access.destination` is where the server says this member should
        // land. It is a route only if this build has one — a deployment ahead of
        // the app in the store can name a screen that does not exist yet, and a
        // push to an unknown path throws.
        const target = routeForAccess({ destination, accessState } as never);

        try {
          router.replace(target as never);
        } catch {
          router.replace('/access-gateway');
        }
      }, 1000);
    });
  };

  const handleResend = async () => {
    if (secondsLeft > 0) return;
    if (!number) {
      setError('Enter the phone number you signed up with.');
      return;
    }

    setOtp(Array(OTP_LENGTH).fill(''));
    setError('');
    setHint(null);
    inputs.current[0]?.focus();

    try {
      // `POST /auth/resend-otp`, which returns the server's real budget.
      const next = await sendOtp({ phoneNumber: number, purpose: 'verify' });
      setChallenge(next);
      setCodeSent(true);
      setSecondsLeft(next.cooldownSeconds);
      trackIntegrationEvent('verification.otp.requested', { provider: 'sms.platform' });
    } catch (cause) {
      if (isIntegrationError(cause)) {
        setError(cause.message);
        setHint(cause.hint ?? null);
        setSecondsLeft(cause.retryAfterSeconds ?? 60);
      } else {
        setError('We could not send another code.');
      }
    }
  };

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-card relative">
      <ScreenHeader
        variant="large"
        title="Enter verification code"
        subtitle={
          codeSent
            ? `We sent a 6-digit code to ${number || 'your phone'}`
            : askForPhone
              ? 'Your account is created. Now confirm your phone.'
              : `Your account is created. Now confirm ${number}.`
        }
      />

      {isSuccess ? (
        <Animated.View style={{ opacity: successOpacity }} className="absolute inset-0 z-50">
          <View className="w-full h-full bg-surface-card/95 items-center justify-center px-6">
            <Animated.View style={{ transform: [{ scale: successScale }] }}>
              <View className="items-center">
                <View className="w-20 h-20 bg-surface-muted border-4 border-success-default rounded-full items-center justify-center mb-5">
                  <Icon name="checkmark" size="xl" tone="success" />
                </View>
                <Text className="text-2xl font-bold text-content-primary tracking-tight text-center">
                  Signed in
                </Text>
              </View>
            </Animated.View>
          </View>
        </Animated.View>
      ) : (
        /* The numeric keyboard opens the moment this screen appears, and the
           screen had no scroll container at all — so Verify and Resend were
           simply behind the keyboard with no way to reach either. */
        <KeyboardAwareScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: 20 }}>
          {!codeSent && askForPhone ? (
            <View className="mb-5">
              <Notice tone="info" title="Confirm your phone to finish signing up">
                Your account is created, but its phone number was never confirmed. Enter the number
                you signed up with, with its country code, and send the code.
              </Notice>
              <Input
                className="mt-4"
                label="The phone number you signed up with"
                placeholder="+230 5 123 4567"
                keyboardType="phone-pad"
                autoComplete="tel"
                value={phoneNumber}
                onChangeText={setPhoneNumber}
              />
            </View>
          ) : !codeSent ? (
            <View className="mb-5">
              <Notice tone="warning" title="The code was not sent">
                Diaspora could not send the text with your code. Your account is safe. Send the code
                below; it can take a minute to arrive.
              </Notice>
            </View>
          ) : null}
          <View className="flex-row justify-between mb-6">
            {otp.map((digit, index) => (
              <TextInput
                key={index}
                ref={(ref) => {
                  inputs.current[index] = ref;
                }}
                value={digit}
                onChangeText={(text) => handleChange(text, index)}
                onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
                onFocus={() => setFocusedDigit(index)}
                onBlur={() => setFocusedDigit((current) => (current === index ? null : current))}
                keyboardType="number-pad"
                maxLength={6}
                editable={!isLoading}
                // A filled box was amber, which is reserved (OD-2). Boxes now
                // rest on `line` and the one being typed into takes `focus`.
                className={`w-12 h-14 rounded-2xl border-2 text-center text-2xl font-bold text-content-primary bg-surface-background ${
                  error ? 'border-error-default' : focusedDigit === index ? 'border-focus' : 'border-line'
                }`}
                accessibilityLabel={`Verification code, digit ${index + 1} of ${OTP_LENGTH}`}
                cursorColor={tokens.color.text.primary}
                style={{ color: tokens.color.text.primary }}
              />
            ))}
          </View>

          {error ? (
            <View accessibilityRole="alert" className="mb-4">
              <Text className="text-error-default text-sm font-semibold">{error}</Text>
              {hint ? <Text className="text-content-muted text-xs font-semibold mt-1">{hint}</Text> : null}
            </View>
          ) : null}

          {/* §18's attempts-remaining, rendered only when the server actually
              said so. A locally-invented count would be a promise the backend
              has not made — GAP-010. */}
          {challenge?.isServerAuthoritative && challenge.attemptsRemaining != null ? (
            <Text className="text-content-muted text-xs font-semibold mb-4">
              {challenge.attemptsRemaining}{' '}
              {challenge.attemptsRemaining === 1 ? 'attempt' : 'attempts'} left.
            </Text>
          ) : null}

          <Button label="Verify" isLoading={isLoading} onPress={() => void handleVerify()} className="mt-2" />

          <View className="flex-row items-center justify-center mt-8">
            {/* Not before a code has gone: "didn't receive it" beside "Send the code" asks about nothing. */}
            {codeSent ? (
              <Text className="text-content-muted text-sm font-medium">Didn't receive the code? </Text>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              fullWidth={false}
              label={
                secondsLeft > 0
                  ? `Resend in ${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
                      secondsLeft % 60
                    ).padStart(2, '0')}`
                  : codeSent
                    ? 'Resend code'
                    : 'Send the code'
              }
              onPress={() => void handleResend()}
              disabled={secondsLeft > 0}
              accessibilityLabel={
                secondsLeft > 0
                  ? `Resend available in ${secondsLeft} seconds`
                  : codeSent
                    ? 'Resend code'
                    : 'Send the code'
              }
            />
          </View>
        </KeyboardAwareScrollView>
      )}
    </SafeAreaView>
  );
}
