// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Financial error surfaces (Frontend Phase 5)
//
// Three shapes for the same model:
//
//   `FinancialErrorView`   a whole screen failed
//   `FinancialErrorInline` a section failed while the screen is fine
//   `GapNotice`            the platform cannot do this yet, and says so
//
// All three read the `FinancialError`'s own classification rather than
// inspecting a status code again. A retry button appears when `isRetryable`; it
// does not appear on a `403` or a frozen wallet, because a button that cannot
// work is a button that teaches somebody the app is broken.
//
// **The indeterminate case is not an error and is never drawn by these.** A
// mutation whose outcome is unknown goes to `PaymentStatusView` and says the
// status is being confirmed — see §22.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/design-system';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import type { FinancialError } from '@/lib/transport/financial-errors';
import { BACKEND_GAPS, type BackendGapId } from '@/config/financial-gaps';
import { Icon, type IconName } from '@/components/Icon';

function iconFor(error: FinancialError): { name: IconName; tone: 'error' | 'warning' | 'info' } {
  switch (error.kind) {
    case 'offline':
    case 'network':
    case 'timeout':
      return { name: 'cloud-offline-outline', tone: 'warning' };
    case 'unauthenticated':
      return { name: 'log-in-outline', tone: 'info' };
    case 'forbidden':
      return { name: 'lock-closed-outline', tone: 'info' };
    case 'unavailable':
      return { name: 'construct-outline', tone: 'warning' };
    case 'rateLimited':
      return { name: 'hourglass-outline', tone: 'warning' };
    case 'notFound':
      return { name: 'help-circle-outline', tone: 'info' };
    default:
      return { name: 'alert-circle-outline', tone: 'error' };
  }
}

function useToneColours(tone: 'error' | 'warning' | 'info') {
  const { tokens } = useTheme();
  if (tone === 'warning') return { fg: tokens.color.warning.default, bg: tokens.color.warning.surface };
  if (tone === 'info') return { fg: tokens.color.info.default, bg: tokens.color.info.surface };
  return { fg: tokens.color.error.default, bg: tokens.color.error.surface };
}

interface ErrorProps {
  error: FinancialError;
  onRetry?: () => void;
  /** Overrides the default action. Used where "Verify now" beats "Try again". */
  action?: { label: string; onPress: () => void };
}

/**
 * Whether an error deserves a Try-again button, and what the fallback action is.
 *
 * An unauthenticated failure sends somebody to sign in; a forbidden one to
 * verification. Both are more useful than a retry that will fail identically.
 */
function resolveAction(error: FinancialError, onRetry?: () => void): { label: string; onPress: () => void } | null {
  if (error.kind === 'unauthenticated') {
    return { label: 'Sign in', onPress: () => router.replace('/(auth)/login') };
  }
  if (error.kind === 'forbidden' && !error.isRetryable) {
    return { label: 'Start verification', onPress: () => router.push('/verification/diaspora') };
  }
  if (error.isRetryable && onRetry) {
    return { label: 'Try again', onPress: onRetry };
  }
  return null;
}

/** A whole screen could not load. */
export function FinancialErrorView({ error, onRetry, action }: ErrorProps) {
  const { tokens } = useTheme();
  const { name, tone } = iconFor(error);
  const { bg } = useToneColours(tone);
  const resolved = action ?? resolveAction(error, onRetry);

  return (
    <View className="flex-1 items-center justify-center px-8 py-12">
      <View
        style={{ backgroundColor: bg }}
        className="w-16 h-16 rounded-full items-center justify-center mb-5"
      >
        <Icon name={name} size="lg" tone={tone} />
      </View>

      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-lg font-bold text-center tracking-tight mb-2"
        accessibilityRole="header"
      >
        {error.message}
      </Text>

      {error.hint ? (
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-sm font-medium text-center leading-relaxed mb-6"
        >
          {error.hint}
        </Text>
      ) : (
        <View className="mb-6" />
      )}

      {resolved ? <Button label={resolved.label} fullWidth={false} onPress={resolved.onPress} /> : null}
    </View>
  );
}

/**
 * A section failed and the rest of the screen is usable.
 *
 * The icon names what went wrong: offline, signed out, locked. The action is
 * the notice's button. The old panel was one accessible element, which kept
 * VoiceOver from reaching the button inside it.
 */
export function FinancialErrorInline({ error, onRetry, action }: ErrorProps) {
  const { name, tone } = iconFor(error);
  const resolved = action ?? resolveAction(error, onRetry);

  return (
    <Notice
      tone={tone}
      icon={name}
      title={error.message}
      accessibilityLabel={`${error.message}${error.hint ? `. ${error.hint}` : ''}`}
      accessibilityLiveRegion="polite"
      actions={resolved ? [resolved] : undefined}
    >
      {error.hint || null}
    </Notice>
  );
}

/**
 * States plainly that a capability does not exist on the platform yet.
 *
 * Rendered by every gap-backed screen. A development build says the flow is
 * simulated; the contract it is missing stays in the register
 * (`financial-gaps.ts`), not on the screen (VI-069).
 */
export function GapNotice({
  gapId,
  compact = false,
}: {
  gapId: BackendGapId | string;
  compact?: boolean;
}) {
  const gap = BACKEND_GAPS[gapId];
  const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

  if (!gap) return null;

  // The capability shipped. The register keeps the entry as the historical
  // record; the member does not need to be told about a hole that is filled.
  if (gap.backendStatus === 'connected') return null;

  const spoken = isDev
    ? `Development preview. ${gap.title} is not supported by the Diaspora backend yet. Nothing here moves real money.`
    : `${gap.title} is not available on Diaspora yet.`;
  const body = isDev
    ? `${gap.title} has no backend behind it. This flow runs on simulated data so it can be reviewed and tested — `
      + 'nothing here moves real money.'
    : `${gap.title} is not something Diaspora can do yet. We will let you know when it arrives.`;

  return (
    <Notice
      tone="unavailable"
      title={isDev ? 'Preview · not connected' : 'Not available yet'}
      compact={compact}
      accessibilityLabel={spoken}
    >
      {body}
    </Notice>
  );
}

/**
 * The whole screen for a capability that does not exist and is not simulated —
 * escrow and the protections. §20 forbids making these look functional, so
 * there is no flow behind this: it explains what is not there.
 */
export function GapUnavailableView({ gapId }: { gapId: BackendGapId | string }) {
  const { tokens } = useTheme();
  const gap = BACKEND_GAPS[gapId];

  if (!gap) return null;

  // The capability shipped. The register keeps the entry as the historical
  // record; the member does not need to be told about a hole that is filled.
  if (gap.backendStatus === 'connected') return null;


  return (
    <View className="flex-1 items-center justify-center px-8 py-12">
      <View
        style={{ backgroundColor: tokens.color.info.surface }}
        className="w-16 h-16 rounded-full items-center justify-center mb-5"
      >
        <Icon name="shield-outline" size="lg" tone="info" />
      </View>

      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-lg font-bold text-center tracking-tight mb-2"
        accessibilityRole="header"
      >
        {gap.title} is not available yet
      </Text>

      <Text
        style={{ color: tokens.color.text.secondary }}
        className="text-sm font-medium text-center leading-relaxed"
      >
        Diaspora does not offer this today. When it does, it will appear here — and until then nothing
        on the platform claims to provide it.
      </Text>
    </View>
  );
}
