// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Automation settings (Frontend Phase 18, §6 · §53 · §54)
//
// What automation is allowed to do on this account, and what it depends on.
//
// ── §53, and the thing this screen refuses to do ─────────────────────────────
//
// *"Do not allow an automation to bypass global notification preferences."*
//
// The obvious design gives automation its own notification switches. It would
// be a second preference system — §28 forbids exactly that — and worse, it
// would be a set of switches that could disagree with the member's real ones,
// with no defined winner.
//
// So this screen has **no notification switches**. It *shows* the member's B13
// settings, says which of them automation obeys, and links to the one place
// they are changed. A member who wants automation to stop emailing them turns
// off email; there is nothing here that could contradict that.
//
// ── §54, and why the dependency list is here at all ──────────────────────────
//
// An automation's own preview lists what *it* needs. This screen lists what
// automation as a whole needs, so a member whose calendar connection has
// lapsed can find out here rather than by opening four automations and reading
// four identical warnings.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { router } from 'expo-router';
import { Icon } from '@/components/Icon';
import Constants from 'expo-constants';

import { ScreenHeader } from '@/components/ScreenHeader';
import { useTheme } from '@/design-system';
import {
  useAutomationAccess,
  useAutomationSupport,
  usePersonalScope,
} from '@/hooks/automation';
import { useArrivalPresence } from '@/hooks/presence';
import type { ArrivalPresence } from '@/lib/automation/arrival-presence';
import { automationKeys } from '@/lib/automation/query-keys';
import { useAuthStore } from '@/store/auth';
import { isGapPreviewBuild } from '@/config/gap-preview';
import { areAutomationGapsEnabled } from '@/config/automation-gaps';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useScreenGutter } from '@/components/layout/gutter';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';

/** "Location while the app is open" in a few words. What to do about it is on the automation's own page. */
const LOCATION_NOW: Record<ArrivalPresence, string> = {
  noticed: 'On',
  off: 'Off',
  notAllowed: 'Not allowed by your phone',
  approximate: 'Only approximate, which is usually too rough',
  switchedOff: 'Switched off on your phone',
  unknown: 'Could not be checked',
};

export default function AutomationSettingsScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();
  const gutter = useScreenGutter();

  const { tokens } = useTheme();
  const arrivals = useArrivalPresence();
  const scope = usePersonalScope();
  const { access } = useAutomationAccess(scope);
  const { support, isLoading } = useAutomationSupport();

  // §57. What this build says about itself has to be read off the same answer
  // the rows above are drawn from, or the screen contradicts itself — which is
  // exactly what it did: seven capabilities marked READY, and underneath them
  // "Automations are not available in this build yet", because that sentence was
  // gated on a compile-time flag that is false in every release build. The flag
  // says whether the *gap scaffolding* is compiled in. It was never an answer to
  // whether the platform runs automations, and the deployment does.
  const automationsRun =
    (support?.hasRegistry ?? false) && (support?.hasExecutionEngine ?? false);

  // Without its answer nothing here is called missing: all of it was "Coming" whenever the
  // connection dropped (26 Dec 2026). What the member may do is asked again as well.
  const isKnown = support?.isKnown ?? false;
  const queryClient = useQueryClient();
  const memberId = useAuthStore((state) => state.user?.userId ?? null);
  const checkAgain = () =>
    void queryClient.refetchQueries({ queryKey: automationKeys.all(memberId), type: 'active' });

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1" style={{ backgroundColor: tokens.color.surface.background }}>
      <ScreenHeader title="Automation settings" showBack />

      <ScrollEndScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        {isLoading ? (
          <View className="py-16 items-center">
            <ActivityIndicator color={tokens.color.primary[500]} />
          </View>
        ) : (
          <>
            {/* ── §53. Shown, not duplicated. ─────────────────────────────── */}
            <SectionHeading title="How automations reach you" />

            <Card className="mb-2">
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-xs font-medium leading-relaxed mb-3"
              >
                Automations use your normal notification settings. They cannot get round quiet
                hours, and they cannot send you anything on a channel you have turned off.
              </Text>

              {(support?.enabledChannels ?? []).map((channel) => (
                <View key={channel} className="flex-row items-center py-1.5">
                  <Icon name="checkmark-circle" size="xs" tone="success" />
                  <Text
                    style={{ color: tokens.color.text.primary }}
                    className="text-xs font-bold ml-2"
                  >
                    {friendlyChannel(channel)}
                  </Text>
                </View>
              ))}

              {support?.quietHours ? (
                <Card variant="inset" padding="none" className="px-3 py-2.5 mt-2">
                  <Text
                    style={{ color: tokens.color.text.secondary }}
                    className="text-[11px] font-semibold leading-relaxed"
                  >
                    {support.quietHours}
                  </Text>
                </Card>
              ) : null}
            </Card>

            {/* An "open" link is neutral with the faint chevron, as a ListRow's is.
                It was amber with a text arrow (VI-005, Wave 3f). */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change your notification settings"
              onPress={() => router.push('/settings/notifications' as never)}
              className="mb-6 py-2 flex-row items-center"
            >
              <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-bold">
                Change your notification settings
              </Text>
              <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
            </Pressable>

            {/* ── §54. What automation depends on. ────────────────────────── */}
            <SectionHeading title="What automations depend on" />

            {isKnown ? (
              <Card className="mb-6">
                <CapabilityRow label="Storing your automations" available={support?.hasRegistry ?? false} />
                <CapabilityRow label="Running them automatically" available={support?.hasExecutionEngine ?? false} />
                <CapabilityRow label="Running them at set times" available={support?.hasScheduler ?? false} />
                <CapabilityRow label="Keeping a record of what ran" available={support?.hasExecutionHistory ?? false} />
                <CapabilityRow
                  label="Watching your saved searches"
                  available={support?.hasSavedSearchEvaluation ?? false}
                />
                <CapabilityRow label="Notifying you" available={support?.hasNotificationInbox ?? false} />
                <CapabilityRow label="Adding to your phone’s calendar" available={support?.hasDeviceCalendar ?? false} />
              </Card>
            ) : (
              <Notice
                tone="warning"
                compact
                className="mb-6"
                actions={[{ label: 'Try again', onPress: checkAgain }]}
              >
                We could not check whether automations are running at the moment.
              </Notice>
            )}

            {/* ── §15. Location — opt-in, foreground only (21 Oct 2026). ─── */}
            <SectionHeading title="Location" />

            {/* A status, not a switch: presence is on while an arrival
                automation uses it, and goes off with the last one (UAT,
                3 Nov 2026, item 5, which removed its settings screen). */}
            <Card accessible className="mb-6">
              <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold">
                Location while the app is open: {arrivals ? LOCATION_NOW[arrivals] : '…'}
              </Text>
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-[11px] font-semibold mt-1"
              >
                Only “I arrive in another area” uses it. Saving one switches it on, and deleting your last one switches it off. It is read only while Diaspora is open, rounded to an area, and no history is kept. Moving country needs nothing: it uses the country you set.
              </Text>
            </Card>

            {/* ── §57. Which build this is. ──────────────────────────────── */}
            <SectionHeading title="This build" />

            <Card variant="inset">
              {areAutomationGapsEnabled() || isKnown ? (
                <Text
                  style={{ color: tokens.color.text.secondary }}
                  className="text-[11px] font-semibold leading-relaxed"
                >
                  {areAutomationGapsEnabled()
                    ? // §57: a development build says so, unmissably. A member
                      // handed an internal APK should never wonder whether what
                      // they are looking at is real.
                      'Automations in this build are simulated. Nothing is sent, nobody is notified and no money moves.'
                    : automationsRun
                      ? 'Automations in this build are real. They run on Diaspora’s servers, so they keep running when the app is closed.'
                      : 'Automations are not available yet. The list above shows what is still missing.'}
                </Text>
              ) : null}

              {isGapPreviewBuild() ? (
                <Text
                  style={{ color: tokens.color.warning.default }}
                  className="text-[11px] font-bold mt-2 uppercase tracking-widest"
                >
                  Internal test build
                </Text>
              ) : null}

              {/* The build identity, selectable.
                  Two internal APKs with the same version are indistinguishable
                  once installed, which is how a tester ends up reporting a bug
                  against a build they are no longer running. A version a
                  screenshot can carry is the cheapest fix for that. */}
              <Text
                style={{ color: tokens.color.text.placeholder }}
                className="text-[11px] font-bold mt-2"
                selectable
                accessibilityLabel={`App version ${buildLabel()}`}
              >
                {buildLabel()}
              </Text>

              <Text
                style={{ color: tokens.color.text.placeholder }}
                className="text-[11px] font-bold mt-2"
              >
                {access.provenance === 'server'
                  ? `Up to ${access.maxActiveAutomations ?? 'unlimited'} active automations`
                  : 'Your automation permissions are not available'}
              </Text>
            </Card>
          </>
        )}
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}

/** A capability and whether it is ready. The gap's code stays in the register, never on screen (VI-069). */
function CapabilityRow({ label, available }: { label: string; available: boolean }) {
  const { tokens } = useTheme();

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}. ${available ? 'Ready' : 'Still being built'}.`}
      className="flex-row items-center py-2"
    >
      <Icon
        name={available ? 'checkmark-circle' : 'construct-outline'}
        size="xs"
        tone={available ? 'success' : 'muted'}
      />

      <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold ml-2 flex-1">
        {label}
      </Text>

      {/* The word, always — never the icon alone. §62. */}
      <Text
        style={{
          color: available ? tokens.color.success.default : tokens.color.text.placeholder,
        }}
        className="text-[11px] font-bold uppercase tracking-widest"
      >
        {available ? 'Ready' : 'Coming'}
      </Text>

    </View>
  );
}

function SectionHeading({ title }: { title: string }) {
  const { tokens } = useTheme();

  return (
    <Text
      accessibilityRole="header"
      style={{ color: tokens.color.text.placeholder }}
      className="text-[11px] font-bold uppercase tracking-widest mb-2 mt-3"
    >
      {title}
    </Text>
  );
}

/**
 * "v1.0.1 (2)" — the version and the Android build number.
 *
 * Read through `expo-constants` rather than hardcoded, so it cannot drift from
 * `app.json`. Falls back to the version alone where the native build number is
 * unavailable (web), and to a plain marker where neither is.
 */
function buildLabel(): string {
  const version = Constants.expoConfig?.version ?? null;
  const androidBuild =
    (Constants.expoConfig?.android as { versionCode?: number } | undefined)?.versionCode ?? null;

  if (!version) return 'Version unknown';
  return androidBuild ? `v${version} (${androidBuild})` : `v${version}`;
}

/** B13's identifiers, as a member would say them. Matches `dependencies.ts`. */
function friendlyChannel(channel: string): string {
  const names: Record<string, string> = {
    InApp: 'In Diaspora',
    Push: 'Push notifications',
    Email: 'Email',
    Sms: 'Text messages',
  };
  return names[channel] ?? channel;
}
