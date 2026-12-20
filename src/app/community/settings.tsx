// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Community settings (Frontend Phase 13, §40, §41)
//
// Two halves on one screen, because they are one decision from a member's point of
// view: what my communities cause me to be told about, and what my communities tell
// other people about me.
//
// ── §40: notification preferences, as an overlay ─────────────────────────────
//
// §26 and §40 both forbid a second notification system. So this screen does **not**
// re-declare categories, channels, quiet hours or digests — all of those belong to
// B13 and are edited on the existing `settings/notifications` screen, which this one
// links to. What it adds is one field per category: *which communities* it applies
// to. That is the whole of Phase 13's contribution to notifications, and it is
// registered as GAP-012.
//
// The category list comes from B13's own vocabulary rather than from a Phase 13
// constant, so a category the platform adds appears here without a code change.
//
// ── §41: privacy, off by default ─────────────────────────────────────────────
//
// Every visibility switch starts off. `defaultCommunityPreferences()` encodes that,
// and `readCommunityPreferences()` merges partial records over it, so a missing
// field can never read as consent. A member who never opens this screen has
// published nothing about their communities.
//
// The reason is in the register at GAP-021: a diaspora community can imply
// nationality, immigration situation, religion or ethnicity. In some countries any
// one of those is dangerous to publish, and a default of "on" would publish it for
// everybody who never looked.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { router } from 'expo-router';
import { Icon } from '@/components/Icon';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useTheme } from '@/design-system';
import type {
  CommunityMembershipVisibility,
  CommunityNotificationScope,
  CommunityPreferences,
} from '@/types/community-directory';
import { defaultCommunityPreferences } from '@/types/community-directory';
import { useCommunityPreferences, useSaveCommunityPreferences } from '@/hooks/communities';
import { trackCommunityEvent } from '@/lib/community/analytics';
import { useBottomInset } from '@/components/layout/bottom-inset';
import {
  CommunityRow,
  CommunityUnavailablePanel,
  MembershipStatePill,
  MultiCommunityGapNotice,
} from '@/components/community-directory';
import { CommunitiesNotLoaded, useAnsweredCommunityContext } from '@/components/community-directory/AnsweredCommunityContext';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Toggle } from '@/components/Toggle';
import { Card } from '@/components/Card';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

/**
 * The categories this overlay applies to.
 *
 * Keyed on **B13's** category keys, which is what makes this an overlay rather than
 * a parallel system. The labels are Phase 13's UI strings; the keys are not.
 */
const CATEGORIES: { key: string; label: string; hint: string }[] = [
  { key: 'events', label: 'Events', hint: 'Gatherings, seminars, meet-ups' },
  { key: 'jobs', label: 'Jobs', hint: 'Openings and employer posts' },
  { key: 'housing', label: 'Housing', hint: 'Rooms, flats and host listings' },
  { key: 'marketplace', label: 'Marketplace', hint: 'Items for sale, swaps and giveaways' },
  { key: 'guides', label: 'Guides', hint: 'New and updated guides' },
  { key: 'updates', label: 'Community updates', hint: 'Local reports and alerts' },
  { key: 'organizations', label: 'Organisations', hint: 'Posts from groups you follow' },
  { key: 'providers', label: 'Service providers', hint: 'New and recommended providers' },
];

const SCOPES: { value: CommunityNotificationScope; label: string; hint: string }[] = [
  { value: 'primary-only', label: 'Main only', hint: 'Only my main community' },
  { value: 'my-communities', label: 'Mine', hint: 'Communities I have joined or follow' },
  {
    value: 'interested-included',
    label: 'Mine + following',
    hint: 'Also the communities I am interested in',
  },
  { value: 'all-communities', label: 'Everywhere', hint: 'Any community on Diaspora' },
  { value: 'none', label: 'None', hint: 'Nothing from this category' },
];

/**
 * Who sees a membership when it starts. The one preference the server acts on:
 * `GET/PUT /communities/preferences/me` (20 Oct 2026) applies it to every
 * membership created afterwards. Existing memberships keep their own setting.
 */
const MEMBERSHIP_VISIBILITIES: { value: CommunityMembershipVisibility; label: string; hint: string }[] = [
  { value: 'Private', label: 'Only me', hint: 'Nobody else sees that you joined' },
  { value: 'CommunityOnly', label: 'Members', hint: 'Other members of that community' },
  { value: 'Public', label: 'Everyone', hint: 'Anybody on Diaspora' },
];

/** The default when a category has never been set. The least surprising one. */
const DEFAULT_SCOPE: CommunityNotificationScope = 'my-communities';

export default function CommunitySettingsScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();

  const { tokens } = useTheme();
  const context = useAnsweredCommunityContext();
  const preferences = useCommunityPreferences();
  const save = useSaveCommunityPreferences();
  // The placeholder is the safe defaults, not the member's settings.
  const preferencesRead = preferences.data !== undefined && !preferences.isPlaceholderData;

  const [draft, setDraft] = useState<CommunityPreferences>(
    () => preferences.data ?? defaultCommunityPreferences()
  );
  const [dirty, setDirty] = useState(false);

  React.useEffect(() => {
    if (preferences.data && !dirty) setDraft(preferences.data);
  }, [dirty, preferences.data]);

  const scopeFor = (categoryKey: string): CommunityNotificationScope =>
    draft.notifications.find((entry) => entry.categoryKey === categoryKey)?.scope ?? DEFAULT_SCOPE;

  const setScope = (categoryKey: string, scope: CommunityNotificationScope) => {
    setDirty(true);
    setDraft((prev) => {
      const others = prev.notifications.filter((entry) => entry.categoryKey !== categoryKey);
      return { ...prev, notifications: [...others, { categoryKey, scope }] };
    });
    trackCommunityEvent('community.notification_preferences.updated', {
      notificationScope: scope,
    });
  };

  const setFlag = (key: keyof CommunityPreferences, value: boolean) => {
    setDirty(true);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const myCommunities = useMemo(() => {
    const wanted = new Set([...context.myCommunityIds, ...context.interestedCommunityIds]);
    return context.availableCommunities.filter((ref) => wanted.has(ref.id));
  }, [context.availableCommunities, context.interestedCommunityIds, context.myCommunityIds]);

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ backgroundColor: tokens.color.surface.background }} className="flex-1">
      <ScreenHeader title="Community settings" />

      <ScrollEndScrollView
        endNavigation={false} contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        {/* My communities */}
        <SectionCard
          title="My communities"
          hint="What you belong to, follow and are interested in."
        >
          {/* "You have not chosen any" is the membership read's answer, and is
              said only once it has given one. */}
          {context.isLoading || context.isMembershipWaiting ? (
            <ActivityIndicator color={tokens.color.primary[500]} />
          ) : context.isMembershipFailed ? (
            <CommunitiesNotLoaded onRetry={context.retryMembership} />
          ) : context.hasNoCommunities ? (
            <View>
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-[11px] font-semibold leading-relaxed mb-3"
              >
                You have not chosen any communities yet. You do not have to — everything is
                browsable without one.
              </Text>
              <Button
                label="Choose communities"
                onPress={() => router.push('/community/onboarding')}
                size="sm"
              />
            </View>
          ) : (
            <>
              {myCommunities.map((ref) => {
                const membership = context.membershipSet.memberships.find(
                  (m) => m.communityId === ref.id
                );
                return (
                  <CommunityRow
                    key={ref.id}
                    community={ref}
                    membershipState={membership?.state ?? 'None'}
                    isPrimary={context.primaryMembership?.communityId === ref.id}
                    onPress={() => router.push(`/community/${ref.slug}`)}
                    trailing={
                      membership ? (
                        <View className="items-end">
                          <MembershipStatePill state={membership.state} size="xs" />
                          <Text
                            style={{ color: tokens.color.text.placeholder }}
                            className="text-[11px] font-bold mt-1"
                          >
                            {membership.visibility === 'Public'
                              ? 'Visible to all'
                              : membership.visibility === 'CommunityOnly'
                                ? 'Community only'
                                : 'Private'}
                          </Text>
                        </View>
                      ) : undefined
                    }
                  />
                );
              })}

              <TouchableOpacity
                accessible
                accessibilityRole="button"
                accessibilityLabel="Find more communities"
                onPress={() => router.push('/community')}
                activeOpacity={0.8}
                style={{ borderColor: tokens.color.border.default }}
                className="flex-row items-center justify-center rounded-2xl border border-dashed p-2.5 mt-1"
              >
                <Icon name="search" size="xs" tone="primary" />
                <Text
                  style={{ color: tokens.color.text.link }}
                  className="text-[11px] font-bold ml-1.5"
                >
                  Find more communities
                </Text>
              </TouchableOpacity>
            </>
          )}
        </SectionCard>

        {/* Privacy, discovery and the notification overlay, drawn from the stored
            settings once they are read. Until then the switches held the safe
            defaults, and drew them as the member's own: a read that failed or
            was held offline showed every setting off, with the reason at the
            foot of the screen (held-reads audit, 7 Dec 2026). Unanswered is not
            "nothing saved", and saving the defaults would overwrite whatever is
            stored, so nothing is offered until the stored settings arrive. */}
        {preferencesRead ? (
          <>
            {/* §41 privacy */}
            <SectionCard
              title="What others can see"
              hint="Your communities can imply a lot about you. Everything here is off unless you turn it on."
            >
              {/* GAP-021 is partial: saved for real, but only the membership default
                  is acted on. The register's own sentence says which. */}
              <View className="mb-3">
                <MultiCommunityGapNotice gapKey="communityPreferencesPersistence" compact />
              </View>
              <PrivacySwitch
                label="Show my main community on my profile"
                hint="Other members would see which community you belong to."
                value={draft.showPrimaryCommunityOnProfile}
                onChange={(next) => setFlag('showPrimaryCommunityOnProfile', next)}
              />
              <PrivacySwitch
                label="Show communities I follow"
                hint="Other members would see which communities you are interested in."
                value={draft.showInterestedCommunitiesOnProfile}
                onChange={(next) => setFlag('showInterestedCommunitiesOnProfile', next)}
              />
              <Card padding="sm" className="mb-2">
                <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold">
                  Who sees communities I join from now on
                </Text>
                <Text
                  style={{ color: tokens.color.text.placeholder }}
                  className="text-[11px] font-semibold leading-relaxed mt-0.5 mb-2"
                >
                  Applies to new memberships. Each community you already belong to keeps its own setting.
                </Text>
                <View
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Who sees communities I join from now on"
                  className="flex-row flex-wrap"
                >
                  {MEMBERSHIP_VISIBILITIES.map((option) => (
                    <Chip
                      key={option.value}
                      label={option.label}
                      selected={draft.defaultMembershipVisibility === option.value}
                      onPress={() => {
                        setDirty(true);
                        setDraft((prev) => ({ ...prev, defaultMembershipVisibility: option.value }));
                      }}
                      size="sm"
                      accessibilityRole="radio"
                      accessibilityLabel={`${option.label}. ${option.hint}.`}
                      className="mr-1.5 mb-1.5"
                    />
                  ))}
                </View>
              </Card>

              <PrivacySwitch
                label="Show my moderator or ambassador roles"
                hint="Only applies where you hold a role. Your name would appear in that community’s directory."
                value={draft.showCommunityRolesOnProfile}
                onChange={(next) => setFlag('showCommunityRolesOnProfile', next)}
              />

              <TouchableOpacity
                accessible
                accessibilityRole="button"
                accessibilityLabel="Open your full privacy settings"
                onPress={() => router.push('/profile/privacy-settings')}
                activeOpacity={0.8}
                className="flex-row items-center justify-center py-2.5 mt-1"
              >
                <Text style={{ color: tokens.color.text.link }} className="text-[11px] font-bold">
                  All privacy settings
                </Text>
                <Icon name="chevron-forward" size="xs" tone="primary" />
              </TouchableOpacity>
            </SectionCard>

            {/* Discovery */}
            <SectionCard title="Discovery" hint="How far Diaspora looks when it shows you things.">
              <PrivacySwitch
                label="Look across several communities by default"
                hint="Discovery can reach beyond the community you are currently in."
                value={draft.crossCommunityDiscoveryEnabled}
                onChange={(next) => setFlag('crossCommunityDiscoveryEnabled', next)}
              />
            </SectionCard>

            {/* §40 notification overlay */}
            <SectionCard
              title="Notifications by community"
              hint="Which communities each kind of notification covers. Your channels, quiet hours and digest are set separately."
            >

              {CATEGORIES.map((category) => {
                const current = scopeFor(category.key);

                return (
                  <View
                    key={category.key}
                    style={{ borderColor: tokens.color.border.default }}
                    className="border-b py-3"
                  >
                    <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold">
                      {category.label}
                    </Text>
                    <Text
                      style={{ color: tokens.color.text.placeholder }}
                      className="text-[11px] font-semibold mt-0.5 mb-2"
                    >
                      {category.hint}
                    </Text>

                    <View
                      accessibilityRole="radiogroup"
                      accessibilityLabel={`Which communities ${category.label} notifications cover`}
                      className="flex-row flex-wrap"
                    >
                      {SCOPES.map((scope) => (
                        <Chip
                          key={scope.value}
                          label={scope.label}
                          selected={current === scope.value}
                          onPress={() => setScope(category.key, scope.value)}
                          size="sm"
                          accessibilityRole="radio"
                          accessibilityLabel={`${category.label}: ${scope.label}. ${scope.hint}.`}
                          className="mr-1.5 mb-1.5"
                        />
                      ))}
                    </View>

                    {/* §40's "primary only" with no primary would mean "nothing", and
                        saying so is better than silently delivering none. */}
                    {current === 'primary-only' &&
                    !context.primaryMembership &&
                    !context.isMembershipWaiting &&
                    !context.isMembershipFailed ? (
                      <Text
                        style={{ color: tokens.color.warning.default }}
                        className="text-[11px] font-bold mt-1"
                      >
                        You have no main community set, so this currently means no notifications.
                      </Text>
                    ) : null}
                  </View>
                );
              })}

              <TouchableOpacity
                accessible
                accessibilityRole="button"
                accessibilityLabel="Open your notification channels, quiet hours and digest settings"
                onPress={() => router.push('/settings/notifications')}
                activeOpacity={0.8}
                className="flex-row items-center justify-center py-3 mt-1"
              >
                <Text style={{ color: tokens.color.text.link }} className="text-[11px] font-bold">
                  Channels, quiet hours and digest
                </Text>
                <Icon name="chevron-forward" size="xs" tone="primary" />
              </TouchableOpacity>
            </SectionCard>

            {preferences.isError ? (
              // A refresh that failed. The switches are the ones last read, and
              // the save button waits until the stored settings are read again.
              <CommunityUnavailablePanel
                reason="error"
                subject="your saved community settings"
                compact
                onAction={() => void preferences.refetch()}
              />
            ) : null}
          </>
        ) : preferences.isError ? (
          <CommunityUnavailablePanel
            reason="error"
            subject="your saved community settings"
            onAction={() => void preferences.refetch()}
          />
        ) : (
          <CommunityUnavailablePanel reason="loading" subject="your saved community settings" compact />
        )}
      </ScrollEndScrollView>

      {/* Save */}
      {dirty ? (
        <Gutter style={{ borderColor: tokens.color.border.default }} className="py-3 border-t">
          <Button
            label="Save"
            accessibilityLabel="Save community settings"
            disabled={save.isPending || !preferences.isSuccess || preferences.isPlaceholderData}
            isLoading={save.isPending}
            onPress={() =>
              save.mutate(draft, {
                onSuccess: () => setDirty(false),
              })
            }
            testID="community-settings-save"
          />

          {save.isError ? (
            <Text
              accessibilityRole="alert"
              style={{ color: tokens.color.error.default }}
              className="text-[11px] font-bold mt-2 text-center"
            >
              {(save.error as { isIndeterminate?: boolean } | null)?.isIndeterminate
                ? 'We could not confirm those settings were saved. Open this screen again to see what is stored.'
                : 'Those settings were not saved. Nothing has changed.'}
            </Text>
          ) : !preferences.isSuccess || preferences.isPlaceholderData ? (
            <Text
              style={{ color: tokens.color.text.placeholder }}
              className="text-[11px] font-bold mt-2 text-center"
            >
              Waiting for your saved settings before anything can be saved.
            </Text>
          ) : null}
        </Gutter>
      ) : null}
    </SafeAreaView>
  );
}

function SectionCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  const { tokens } = useTheme();

  return (
    <View className="mb-5">
      <Text
        accessibilityRole="header"
        style={{ color: tokens.color.text.primary }}
        className="text-sm font-bold"
      >
        {title}
      </Text>
      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-semibold leading-relaxed mt-0.5 mb-3"
      >
        {hint}
      </Text>
      {children}
    </View>
  );
}

function PrivacySwitch({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  const { tokens } = useTheme();

  return (
    <Card padding="sm" className="flex-row items-center mb-2">
      <View className="flex-1 pr-3">
        <Text style={{ color: tokens.color.text.primary }} className="text-xs font-bold">
          {label}
        </Text>
        <Text
          style={{ color: tokens.color.text.placeholder }}
          className="text-[11px] font-semibold leading-relaxed mt-0.5"
        >
          {hint}
        </Text>
      </View>
      <Toggle
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        accessibilityHint={hint}
      />
    </Card>
  );
}
