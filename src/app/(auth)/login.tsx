import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { KeyboardAwareScrollView } from '@/components/layout/KeyboardAwareScrollView';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { InvitationWaiting } from '@/components/KeptInvitationOpener';
import { loginWithPassword, PhoneNotConfirmedError } from '@/lib/api/auth-api';
import { deletionCancelledToast } from '@/lib/api/privacy-api';
import { isIntegrationError } from '@/lib/integrations/errors';
import { useNotification } from '@/providers/notification-provider';
import { useAuthStore, type SignOutReason } from '@/store/auth';
import { useKeptInvitation } from '@/store/kept-invitation';
import { routeForAccess } from '@/lib/platform/auth-destination';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';

/** Why the member is here again without having signed out. */
const WHY_SIGNED_OUT: Record<SignOutReason, { title: string; says: string }> = {
  inactivity: {
    title: 'You were signed out to keep your account safe',
    says: 'Diaspora signed you out after a period without activity. Sign in again to carry on.',
  },
  // A suspension, most often. The app does not know which change it was: the next screen says so, with the reason.
  'access-changed': {
    title: 'Your account has changed',
    says: 'Diaspora signed you out because of a change to your account. Sign in again to see what it is.',
  },
};

/**
 * Sign in with an email address and a password.
 *
 * ── Why this is no longer a one-time code ───────────────────────────────────
 *
 * This screen used to take a phone number and call `POST /auth/otp/start`,
 * which sent an **SMS on every single sign-in**. That is a per-session cost for
 * something a password does for nothing, and it made the product's only door
 * depend on a message actually arriving: while the deployment was pointed at
 * the Africa's Talking sandbox, nobody could sign in at all (UAT-101).
 *
 * SMS still earns its cost in exactly one place — proving a member holds the
 * phone number they claim — and that is a once-per-account event, not a
 * once-per-session one. `verify-phone` is unchanged.
 *
 * ── What this screen no longer needs ────────────────────────────────────────
 *
 * The calling-code matcher, the flag echo and the ambiguity handling for +1 and
 * +7 all belonged to the phone field and have gone with it. They are still in
 * `lib/calling-code.ts`, still used by registration, which is where a phone
 * number is genuinely required.
 *
 * ── Wrong passwords count down, like a phone (8 Dec 2026) ───────────────────
 *
 * Each wrong password says how many tries are left ("You have 4 attempts
 * left."). The last one pauses signing in, and the server answers 429 with a
 * `Retry-After`: the screen then says "Try again in 5 minutes." and the button
 * counts down, disabled, until the pause is over. Each wrong password after a
 * pause pauses it again, for longer — the server decides how long; this screen
 * only shows it.
 *
 * ── Signing in can keep an account (21 Dec 2026) ────────────────────────────
 *
 * A member who asked for their account to be deleted has a wait before it is
 * erased, and signing in during it cancels the deletion. The sign-in that did
 * so carries `deletionCancelled`, and the member is told once, in the server's
 * words, by a toast that stays over the screen they land on.
 */
export default function LoginScreen() {
  const adoptSession = useAuthStore((state) => state.adoptSession);
  const signOutReason = useAuthStore((state) => state.signOutReason);
  const { showToast } = useNotification();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<{ message: string; hint: string | null } | null>(null);

  // When signing in may be tried again, as a moment rather than a number of
  // seconds left: JavaScript timers stop while the app is in the background,
  // so a count that only went down on each tick would still show 4:59 after
  // five minutes away. `now` is refreshed every second while a pause lasts.
  const [pausedUntil, setPausedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const secondsLeft = pausedUntil == null ? 0 : Math.max(0, Math.ceil((pausedUntil - now) / 1000));
  const isPaused = secondsLeft > 0;

  useEffect(() => {
    if (pausedUntil == null) return undefined;

    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= pausedUntil) setPausedUntil(null);
    }, 1000);

    return () => clearInterval(timer);
  }, [pausedUntil]);

  // Deliberately shallow. The server is the authority on whether an address
  // exists, and a stricter client-side pattern only ever rejects real addresses
  // — the member finds out on submit either way.
  const canContinue = email.trim().includes('@') && password.length > 0;

  // A pause belongs to the address it was earned on. A member who mistyped
  // their address can correct it and try at once; the server answers again
  // if the corrected one is paused too.
  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (pausedUntil != null) setPausedUntil(null);
  };

  /**
   * Signs in.
   *
   * ── Why the failure is deliberately vague ─────────────────────────────────
   *
   * The server answers "no such address" and "wrong password" with the same
   * error and the same timing, so that this endpoint cannot be used to discover
   * who has registered. This screen must not undo that by guessing which it was
   * — so it shows one message for both, and points at recovery rather than
   * speculating about which half was wrong.
   */
  const handleSignIn = async () => {
    // The keyboard's Go key reaches here too, so a disabled button is not enough.
    if (!canContinue || isPaused) return;

    setIsLoading(true);
    setError(null);

    try {
      const session = await loginWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      await adoptSession(session);

      // This sign-in cancelled a deletion the member had asked for. Set on this
      // one response only, so it is said once.
      const kept = deletionCancelledToast(session);
      if (kept) showToast(kept);

      // An invitation is waiting to be opened. The root layout takes them out of these pages, and
      // a second move from here would put another screen in the invitation's place.
      if (useKeptInvitation.getState().invitation) return;

      // Where a member lands depends on what their account may do — an
      // unverified one goes to the gateway, not to a gated tab. `routeForAccess`
      // is shared with the one-time code screen so the two cannot drift.
      try {
        router.replace(routeForAccess(session.access) as never);
      } catch {
        router.replace('/access-gateway');
      }
    } catch (cause) {
      // The account exists and its phone was never confirmed: its first text failed at
      // sign-up (16 Dec 2026). The code screen asks for the number and sends a code;
      // confirming it signs the member in. Registering again would be refused.
      if (cause instanceof PhoneNotConfirmedError) {
        router.push({ pathname: '/(auth)/otp', params: { purpose: 'register', codeNotSent: '1' } });
        return;
      }

      // Signing in is paused: count down from the server's `Retry-After`.
      if (
        isIntegrationError(cause) &&
        cause.kind === 'RateLimited' &&
        cause.retryAfterSeconds != null &&
        cause.retryAfterSeconds > 0
      ) {
        const start = Date.now();
        setNow(start);
        setPausedUntil(start + cause.retryAfterSeconds * 1000);
        return;
      }

      setError(
        isIntegrationError(cause)
          ? { message: cause.message, hint: cause.hint ?? null }
          : {
              message: 'That email address and password do not match an account.',
              hint: 'Check both and try again, or reset your password.',
            }
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-card">
      <ScreenHeader
        variant="large"
        title="Welcome back"
        subtitle="Sign in with the email address and password you registered with."
      />

      {/* A KeyboardAvoidingView alone is not enough here, and this screen is the
          proof. On Android `behavior` is deliberately undefined because the
          window already resizes for the keyboard — but a *plain View* inside
          that shrunken viewport has nowhere to put its overflow, so the bottom
          of the layout is simply clipped. Confirmed on device: with the keyboard
          open the submit button disappeared from the screen and from the view
          hierarchy entirely, on the first screen every member uses.

          The scroll container is what actually fixes it. */}
      <KeyboardAwareScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between' }}
      >
        <Gutter className="pt-5">
          {/* Without this the member meets a sign-in screen with no idea why. */}
          {signOutReason ? (
            <Card variant="inset" className="mb-6" accessibilityRole="alert">
              <Text className="text-sm font-bold text-content-primary">{WHY_SIGNED_OUT[signOutReason].title}</Text>
              <Text className="text-xs text-content-muted mt-1 leading-relaxed">{WHY_SIGNED_OUT[signOutReason].says}</Text>
            </Card>
          ) : null}
          <InvitationWaiting className="mb-6" />

          <Text className="text-sm font-semibold text-content-secondary mb-2">Email address</Text>

          <Input
            leadingIcon="mail-outline"
            testID="email-input"
            placeholder="you@example.com"
            value={email}
            onChangeText={handleEmailChange}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            // The visible label is a sibling Text, which a screen reader does
            // not associate with the field, so the field is named here too.
            accessibilityLabel="Email address"
          />
          {/* Why Sign in is off, said where the problem is (19 Oct 2026): an
              address typed without its "@" left the button grey with no reason. */}
          {email.trim().length > 0 && !email.trim().includes('@') ? (
            <Text className="text-xs font-semibold text-content-tertiary mt-1.5">
              Enter a full email address, like name@example.com
            </Text>
          ) : null}

          <Text className="text-sm font-semibold text-content-secondary mb-2 mt-5">Password</Text>

          <Input
            leadingIcon="lock-closed-outline"
            testID="password-input"
            placeholder="Your password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!isPasswordVisible}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            textContentType="password"
            accessibilityLabel="Password"
            onSubmitEditing={handleSignIn}
            returnKeyType="go"
            trailing={
              // A password field with no way to see what was typed is the single
              // largest cause of "wrong password" on a phone keyboard.
              <TouchableOpacity
                testID="toggle-password"
                onPress={() => setIsPasswordVisible((visible) => !visible)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={isPasswordVisible ? 'Hide password' : 'Show password'}
              >
                <Icon name={isPasswordVisible ? 'eye-off-outline' : 'eye-outline'} size="sm" tone="muted" />
              </TouchableOpacity>
            }
          />

          <TouchableOpacity
            testID="forgot-password"
            onPress={() => router.push('/(auth)/forgot-password')}
            className="mt-3 self-end py-2 active:opacity-75"
            accessibilityRole="button"
          >
            <Text className="text-sm font-bold text-content-link">Forgot password?</Text>
          </TouchableOpacity>

          {/* Reported where it happened. The member stays on the screen with the
              fields they need rather than being advanced past the failure.
              The pause is said in whole minutes, which change rarely enough to
              announce; the seconds count down on the button instead. */}
          {isPaused ? (
            <View accessibilityRole="alert" className="mt-4">
              <Text testID="sign-in-paused" className="text-error-default text-sm font-semibold">
                Too many attempts. Try again in {minutesWord(Math.ceil(secondsLeft / 60))}.
              </Text>
            </View>
          ) : error ? (
            <View accessibilityRole="alert" className="mt-4">
              <Text className="text-error-default text-sm font-semibold">{error.message}</Text>
              {error.hint ? (
                <Text className="text-content-muted text-xs font-semibold mt-1">{error.hint}</Text>
              ) : null}
            </View>
          ) : null}
        </Gutter>

        <Gutter className="py-6">
          <Button
            label={isPaused ? `Try again in ${clock(secondsLeft)}` : 'Sign in'}
            isLoading={isLoading}
            disabled={!canContinue || isPaused}
            onPress={handleSignIn}
          />
          <TouchableOpacity
            onPress={() => router.push('/(auth)/register')}
            className="mt-4 py-2 items-center active:opacity-75"
          >
            <Text className="text-sm text-content-muted font-medium">
              Don't have an account? <Text className="font-bold text-content-link">Sign up</Text>
            </Text>
          </TouchableOpacity>
        </Gutter>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

/** "1 minute", "5 minutes". Never "0 minutes": under a minute left still reads 1. */
function minutesWord(minutes: number): string {
  const whole = Math.max(1, minutes);
  return `${whole} ${whole === 1 ? 'minute' : 'minutes'}`;
}

/** Seconds as a countdown clock: 299 reads "4:59", 3600 reads "60:00". */
function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
