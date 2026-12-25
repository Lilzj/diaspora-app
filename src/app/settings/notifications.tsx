// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Notification preferences (Frontend Phase 16, §14 · §17)
//
// ── What changed here ────────────────────────────────────────────────────────
//
// This screen kept its preferences in `AsyncStorage` under
// `diaspora_notification_settings`, with a hardcoded list of seven categories.
// B13 has had a real preference contract the whole time —
// `GET/PUT /notifications/preferences` and `GET /notifications/categories` —
// and `lib/notifications-api.ts` has wrapped it since Phase 5.
//
// So the application had two notification preference systems: one on the
// server, driving what B13 actually sends, and one on the device, driving what
// this screen displayed. They could not agree, because nothing connected them.
// A member switching off "Job Postings" here changed a local boolean and kept
// receiving job notifications.
//
// §14 says "do not duplicate B13 notification preferences". This screen now
// reads and writes B13's record, and the AsyncStorage copy is gone. The
// categories come from the server too, so a category B13 adds appears here
// without a release — the previous hardcoded seven were a subset that would
// have drifted further with every backend change.
//
// ── The three things the server knows that the local copy could not ──────────
//
//   **Which categories are mandatory.** Security and moderation messages cannot
//   be switched off. The old screen had no way to express that and simply did
//   not list them, so a member could not see that they existed. They are now
//   listed with the switch disabled and the reason shown — §37's principle
//   applied to a setting rather than to a consent screen.
//
//   **The per-channel split.** B13 models in-app, push, email and digest
//   separately per category. The old boolean collapsed them, so "off" was
//   ambiguous.
//
//   **Quiet hours, digests and the critical override.** All three are real
//   fields on the contract and none was reachable from the app. Since 23 Dec
//   2026 a member sets the hours, and has a digest once a day or each piece of
//   news as it happens (`components/settings/NotificationTiming.tsx`).
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { ListState } from '@/components/ListState';
import { Toggle } from '@/components/Toggle';
import { useTheme } from '@/design-system';
import { useNotificationPreferences, useNotificationSubscriptions } from '@/hooks/notification-preferences';
import { fetchNotificationCategories, notificationKeys } from '@/lib/api/notifications-api';
import { IntegrationErrorNotice } from '@/components/integrations';
import { QuietHoursTimes, WaitingNews, hourWords } from '@/components/settings/NotificationTiming';
import { StoppedEmails, StoppedEmailsUnknown } from '@/components/settings/StoppedEmails';
import { useNotification } from '@/providers/notification-provider';
import type {
  CategoryPreference,
  NotificationPreferences,
  UpdateNotificationPreferences,
} from '@/types/notification-preferences';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useScreenGutter } from '@/components/layout/gutter';
import { Card } from '@/components/Card';

export default function NotificationSettingsScreen() {
  const gutter = useScreenGutter();
  // The guard rail: the phone's gesture area plus breathing room.
  const bottomInset = useBottomInset();

  const { tokens } = useTheme();
  const { showToast } = useNotification();
  const { preferences: saved, isLoading, error, update, isUpdating } = useNotificationPreferences();

  // A press shows at once, until the server has answered. A switch that waited jumped back first.
  const [pressed, setPressed] = useState<UpdateNotificationPreferences | null>(null);
  const preferences = saved && withPressed(saved, pressed);

  const save = (patch: UpdateNotificationPreferences) => {
    setPressed(patch);
    update(patch, {
      onError: () =>
        showToast({
          type: 'error',
          title: 'Not saved',
          message: 'We could not save that just now. Try again in a moment.',
        }),
      onSettled: () => setPressed(null),
    });
  };

  // The category *definitions*, so a category the member has no preference row
  // for yet still appears with its description and mandatory flag.
  const categories = useQuery({
    queryKey: notificationKeys.categories(),
    queryFn: () => fetchNotificationCategories(),
    staleTime: 10 * 60_000,
  });

  const subscriptions = useNotificationSubscriptions();

  if (isLoading) {
    return (
      <SafeAreaView
        className="flex-1 items-center justify-center"
        style={{ backgroundColor: tokens.color.surface.background }}
      >
        <ActivityIndicator color={tokens.color.primary[500]} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1" style={{ backgroundColor: tokens.color.surface.background }}>
      <ScreenHeader title="Notifications" showBack />

      <ScrollEndScrollView className="flex-1 pt-4" contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        {error || !preferences ? (
          <IntegrationErrorNotice
            message="Your notification settings could not be loaded."
            hint="They are saved to your account, so they are safe — check your connection and try again."
          />
        ) : (
          <>
            {/* ── Channels ──────────────────────────────────────────────── */}
            <Heading title="How you hear from Diaspora" />

            <ToggleRow
              title="In the app"
              subtitle="Your notification inbox. This cannot be switched off."
              value={preferences.inApp}
              disabled
              disabledReason="The inbox is how you see anything you have missed."
              onChange={() => {}}
            />

            <ToggleRow
              title="Push notifications"
              subtitle="On your phone, even when the app is closed."
              value={preferences.push}
              disabled={isUpdating}
              onChange={(push) => save({ push })}
            />

            <ToggleRow
              title="Email"
              subtitle="For what you have on below, such as interviews, offers and receipts. Never for chats or likes."
              value={preferences.email}
              disabled={isUpdating}
              onChange={(email) => save({ email })}
            />

            <Button
              label="Notification devices"
              variant="ghost"
              onPress={() => router.push('/settings/integrations/push')}
              className="mt-1 mb-2"
            />

            {/* ── Categories, from the server ───────────────────────────── */}
            <Heading
              title="What you hear about"
              subtitle="These apply everywhere you are signed in."
            />

            <ListState
              loading={preferences.categories.length === 0 && categories.isLoading}
              loadingLabel="Loading notification categories"
              error={
                preferences.categories.length === 0 && categories.isError
                  ? {
                      title: 'Notification categories could not be loaded',
                      message: 'Check your connection and try again.',
                    }
                  : null
              }
              onRetry={() => void categories.refetch()}
            >
              {subscriptions.isError && !subscriptions.data ? (
                <StoppedEmailsUnknown
                  isChecking={subscriptions.isFetching}
                  onRetry={() => void subscriptions.refetch()}
                />
              ) : null}
              {[...preferences.categories]
                .sort((a, b) => a.position - b.position)
                .map((category) => (
                  <CategoryRow
                    key={category.key}
                    category={category}
                    disabled={isUpdating}
                    onChange={(enabled) => save({ categories: { [category.key]: enabled } })}
                  >
                    {/* A kind that is off sends nothing at all, so there is nothing to say about its emails. */}
                    {category.enabled ? (
                      <StoppedEmails
                        subscription={subscriptions.data?.find((row) => row.categoryKey === category.key)}
                        emailIsOn={preferences.email}
                        disabled={isUpdating}
                        onAskAgain={() => save({ categoryChannels: [{ categoryKey: category.key, email: true }] })}
                      />
                    ) : null}
                  </CategoryRow>
                ))}
            </ListState>

            {/* ── Quiet hours ───────────────────────────────────────────── */}
            <Heading title="When" subtitle="These times are in your own time zone." />

            <ToggleRow
              title="Quiet hours"
              subtitle={
                preferences.communication.quietHoursEnabled
                  ? `No notifications between ${hourWords(
                      preferences.communication.quietHoursStart
                    )} and ${hourWords(preferences.communication.quietHoursEnd)}.`
                  : 'Notifications can arrive at any time.'
              }
              value={preferences.communication.quietHoursEnabled}
              disabled={isUpdating}
              onChange={(quietHoursEnabled) => save({ quietHoursEnabled })}
            >
              {preferences.communication.quietHoursEnabled ? (
                <QuietHoursTimes when={preferences.communication} disabled={isUpdating} onChange={save} />
              ) : null}
            </ToggleRow>

            <ToggleRow
              title="Do not disturb"
              subtitle="Hold everything except critical messages."
              value={preferences.communication.doNotDisturb}
              disabled={isUpdating}
              onChange={(doNotDisturb) => save({ doNotDisturb })}
            />

            {/* B13 says this is always true and the switches misrepresent what
                they do unless it is shown. Rendered as a statement rather than
                as a disabled switch, because there is no choice to present. */}
            <Card className="mb-2.5" accessible accessibilityRole="text">
              <Text style={{ color: tokens.color.text.primary }} className="text-sm font-bold mb-1">
                Critical messages always get through
              </Text>
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-xs font-semibold leading-relaxed"
              >
                A suspension, or a sign-in from a new country, will reach you whatever is set above.
              </Text>
            </Card>

            {/* ── News that can wait ────────────────────────────────────── */}
            {/* Only a push waits, so without push there is nothing to choose. */}
            {preferences.push ? (
              <>
                <Heading
                  title="News that can wait"
                  subtitle="Replies, reviews and badges, for example. They are in your inbox straight away."
                />
                <WaitingNews when={preferences.communication} disabled={isUpdating} onChange={save} />
              </>
            ) : null}

            {/* ── Marketing ─────────────────────────────────────────────── */}
            <Heading title="Marketing" />

            <ToggleRow
              title="Product news and offers"
              subtitle="Separate from receipts, alerts and anything about your account."
              value={preferences.communication.allowsMarketing}
              disabled={isUpdating}
              onChange={(allowsMarketing) => save({ allowsMarketing })}
            />
          </>
        )}
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}

function CategoryRow({
  category,
  disabled,
  onChange,
  children,
}: {
  category: CategoryPreference;
  disabled: boolean;
  onChange: (enabled: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <ToggleRow
      title={category.displayName}
      subtitle={category.description}
      value={category.enabled}
      // A mandatory category is shown with its switch disabled and the reason
      // beside it, rather than hidden. Hiding it means a member cannot see that
      // it exists, and then cannot understand why they received it.
      disabled={disabled || category.isMandatory}
      disabledReason={
        category.isMandatory ? 'This one cannot be switched off.' : undefined
      }
      onChange={onChange}
    >
      {children}
    </ToggleRow>
  );
}

function ToggleRow({
  title,
  subtitle,
  value,
  disabled = false,
  disabledReason,
  onChange,
  children,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onChange: (next: boolean) => void;
  /** Rows of its own under the switch, in the same box. */
  children?: React.ReactNode;
}) {
  const { tokens } = useTheme();

  return (
    <View
      style={{ borderColor: tokens.color.border.default }}
      className="border rounded-2xl mb-2.5 overflow-hidden"
    >
      <View className="flex-row items-center p-4">
        <View className="flex-1 mr-3">
          <Text style={{ color: tokens.color.text.primary }} className="text-sm font-bold">
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={{ color: tokens.color.text.secondary }}
              className="text-xs font-semibold leading-relaxed mt-1"
            >
              {subtitle}
            </Text>
          ) : null}
          {disabledReason ? (
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-bold leading-relaxed mt-1"
            >
              {disabledReason}
            </Text>
          ) : null}
        </View>
        <Toggle
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          accessibilityLabel={title}
          accessibilityHint={disabledReason ?? subtitle}
        />
      </View>
      {children}
    </View>
  );
}

/** The saved settings, with a change on top that the server has not answered yet. */
function withPressed(
  saved: NotificationPreferences,
  pressed: UpdateNotificationPreferences | null
): NotificationPreferences {
  if (!pressed) return saved;

  return {
    ...saved,
    push: pressed.push ?? saved.push,
    email: pressed.email ?? saved.email,
    categories: saved.categories.map((category) => ({
      ...category,
      enabled: pressed.categories?.[category.key] ?? category.enabled,
    })),
    communication: { ...saved.communication, ...pressed },
  };
}

function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  const { tokens } = useTheme();
  return (
    <View className="mb-2.5 mt-4">
      <Text
        style={{ color: tokens.color.text.primary }}
        className="text-xs font-bold uppercase tracking-widest"
        accessibilityRole="header"
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={{ color: tokens.color.text.secondary }}
          className="text-xs font-semibold leading-relaxed mt-1"
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
