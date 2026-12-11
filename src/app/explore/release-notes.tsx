import React from 'react';
import { View } from 'react-native';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { backOr } from '@/lib/platform/navigation';

// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Release notes
//
// ── There is nothing to show, and saying so is the whole screen ──────────────
//
// This screen listed `mockReleaseAnnouncements` from `mocks/explore-data.ts`:
// version numbers, dates, feature bullets and "walkthrough" links for releases
// that were never made. Before that it called `GET /explore/announcements`.
//
// **Neither the route nor the content exists.** The backend has no `/explore`
// prefix at all, and "release notes" / "what's new" has *zero* occurrences
// anywhere in `diaspora-backend` — there is no changelog entity, no changelog
// route, and nothing that publishes one. A member reading the old screen was
// reading invented version history: dates that never happened, describing
// features against release numbers this app has never shipped.
//
// An earlier note on this file argued the fixture was fine because a changelog
// "ships with the build". That argument survives only if somebody actually
// writes the changelog. Nobody did — the entries were placeholder copy — so what
// shipped was a fabricated release history presented as this app's own record of
// itself, which is worse than an empty page rather than better.
//
// ── The route that looks like a substitute, and is not ───────────────────────
//
// `GET /api/v1/communities/announcements` exists and is **deliberately not used
// here**. That is CommunityProgramme's announcement feed — scoped by community,
// audience-filtered, about events in a member's own community. Pointing a
// changelog at it because both are called "announcements" would collapse two
// unrelated domains on a shared name, and the member would see a community
// notice under the heading "What's New in Diaspora".
//
// ── Why the file stays ───────────────────────────────────────────────────────
//
// `components/explore/AnnouncementCard.tsx` and the app's deep-link surface both
// navigate to `/explore/release-notes`. Deleting the route would turn those into
// dead navigations; keeping it means the member arrives somewhere that tells
// them plainly that there is nothing to read, instead of at a blank screen or a
// router error.
// ─────────────────────────────────────────────────────────────────────────────

export default function ReleaseNotesScreen() {
  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Release Notes" subtitle="What's New" />

      <ScrollEndScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
      >
        <EmptyState
          layout="screen"
          icon="newspaper-outline"
          title="There are no release notes to show"
          message={
            'Diaspora does not publish a changelog in the app. Nothing here has been withheld and '
            + 'nothing failed to load — there is simply no release history for this screen to list. '
            + 'Announcements about your own communities are a different thing entirely, and they appear '
            + 'in Community Life rather than here.'
          }
          actions={[{ label: 'Go back', onPress: () => backOr() }]}
        />

        <View className="h-2" />
      </ScrollEndScrollView>
    </View>
  );
}
