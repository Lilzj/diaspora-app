import React from 'react';
import { View, Text, TouchableOpacity, Image, ScrollView } from 'react-native';
import { useNotification } from '@/providers/notification-provider';
import { useTheme } from '@/design-system';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/overlays/AppModal';
import { usePublishingIdentityStore } from '@/store/publishing-identity';
import { useCreatorWorkspaceStore } from '@/store/creator-workspace';

export const PublishingIdentitySelector: React.FC = () => {
  const { tokens } = useTheme();
  const { showToast } = useNotification();
  const { activeIdentity, identities, isSelectorOpen, setIsSelectorOpen, setActiveIdentity } =
    usePublishingIdentityStore();
  const { setIdentityFilter } = useCreatorWorkspaceStore();

  /**
   * Choosing an identity filters the workspace. It does **not** decide who your
   * next post is published as.
   *
   * The toast used to say *"Identity Switched — Now operating as: {name}"*,
   * which reads as a mode change that persists into publishing: a member who
   * selected their organisation and then opened the guide or listing composer
   * would reasonably expect it to be posted by that organisation. Nothing
   * carries it there. `activeIdentity` has no reader outside this component —
   * every create screen sends its own author fields — so the only effect of a
   * selection is the `setIdentityFilter` call on the line above.
   *
   * The capability is real where it is actually wired: `CreatePostRequest` has
   * `publishAsOrganizationId`, and the organisation Posts tab uses it. Bringing
   * that to the listing composers is a feature; claiming it here was not.
   */
  const handleSelectIdentity = (identity: (typeof identities)[0]) => {
    setActiveIdentity(identity);
    setIdentityFilter(identity.id === 'user-me' ? 'all' : identity.id);
    setIsSelectorOpen(false);
    showToast({
      type: 'info',
      title: 'Workspace filtered',
      message: `Showing content published by ${identity.name}. New posts are still published as you — Diaspora cannot post as an organisation from here yet.`,
    });
  };

  return (
    <>
      {/*
        ── The pill's colour, twice wrong ────────────────────────────────────

        It was `bg-surface-inverse` — the app's near-black, meant for inverted
        surfaces — with `text-content-inverse` on it. Legible, but the only
        near-black element on the screen, reading as a different product.

        Re-toning it to `bg-surface-muted` fixed that and broke something worse.
        `primary[50]` is a **palette** value: the same cream in both schemes.
        `text-content-primary` is **semantic**: it flips to near-white in dark.
        Cream and near-white, so the member's own publishing identity became the
        least readable thing on the screen — in the one place where being sure
        who you are about to publish as actually matters.

        Caught in the dark capture, not by any static check: both tokens are
        correct, and only the pairing is wrong. The rule, which the sheet's
        `TabGapNote` also follows: **never pair a fixed palette value with a
        scheme-aware one.** The surface is semantic and moves; the brand stays
        on the border and the label, where a fixed value against a moving
        surface is the safe direction.
      */}
      <TouchableOpacity
        onPress={() => setIsSelectorOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Publishing as ${activeIdentity.name}. Change publishing identity.`}
        className="bg-surface-elevated border border-primary-500 px-3.5 py-2 rounded-2xl flex-row items-center justify-between"
      >
        <View className="flex-row items-center flex-1 mr-2">
          <Image source={{ uri: activeIdentity.avatar }} className="w-6 h-6 rounded-full mr-2 bg-surface-muted" />
          <View className="flex-1">
            <Text
              style={{ color: tokens.color.text.brand }}
              className="text-[11px] font-bold uppercase tracking-wider"
            >
              Publishing As
            </Text>
            <View className="flex-row items-center">
              <Text className="text-xs font-bold text-content-primary" numberOfLines={1}>
                {activeIdentity.name}
              </Text>
              {activeIdentity.verified && (
                <Icon
                  name="checkmark-circle"
                  size="xs"
                  tone="success"
                  accessibilityLabel="Verified"
                  style={{ marginLeft: 4 }}
                />
              )}
            </View>
          </View>
        </View>
        <Icon name="chevron-down" size="xs" tone="secondary" />
      </TouchableOpacity>

      {/* Identity Switcher Bottom Sheet Modal */}
      <Sheet
        visible={isSelectorOpen}
        onClose={() => setIsSelectorOpen(false)}
        title="Switch Publishing Identity"
        subtitle="Select which profile or organization to publish content as"
        height="70%"
        scrollable={false}
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          {identities.map((identity) => {
            const isSelected = activeIdentity.id === identity.id;
            return (
              <TouchableOpacity
                key={identity.id}
                onPress={() => handleSelectIdentity(identity)}
                className={`flex-row items-center p-3.5 mb-2.5 rounded-2xl border-2 bg-surface-card ${
                  isSelected ? 'border-selection-indicator' : 'border-line'
                }`}
              >
                <Image source={{ uri: identity.avatar }} className="w-10 h-10 rounded-full mr-3 bg-surface-muted" />
                <View className="flex-1">
                  <View className="flex-row items-center">
                    <Text className="text-xs font-bold text-content-primary mr-1">{identity.name}</Text>
                    {identity.verified && (
                      <Icon name="checkmark-circle" size="xs" tone="success" accessibilityLabel="Verified" />
                    )}
                  </View>
                  <Text className="text-[11px] text-content-muted font-semibold">{identity.handle} · {identity.followerCount} followers</Text>
                  {identity.badgeText && (
                    <Text className="text-[11px] font-bold text-primary-500 bg-surface-muted px-1.5 py-0.2 rounded mt-1 self-start">
                      {identity.badgeText}
                    </Text>
                  )}
                </View>
                {isSelected && <Icon name="checkmark" size="sm" tone="selection-control" />}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </Sheet>
    </>
  );
};
