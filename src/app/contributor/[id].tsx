import React, { useEffect } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { ScrollEndFlashList } from '@/components/ScrollEndNavigationMenu';
import { ListState } from '@/components/ListState';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useLocalSearchParams, router } from 'expo-router';
import { useGuidesByAuthor } from '@/hooks/guides';
import { ContributorHeader } from '@/components/knowledge/ContributorHeader';
import type { GuideCardResponse } from '@/types/guides';
import { useThemeTokens } from '@/design-system';
import { trackProfileViewed } from '@/lib/analytics/content-events';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';

// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Contributor page
//
// ── There is no contributor profile on this platform ─────────────────────────
//
// This screen rendered `mockAuthors[id]` from `mocks/community-data.ts`: a name,
// an avatar, a reputation level, a "MONTHLY TOP CONTRIBUTOR" ribbon, follower
// and helpful-vote counts, a list of "Verified Resident" country badges with
// arrival years, and a three-dimensional "Reputation Scorecard" whose numbers
// were computed *in this file* from the fixture's own invented figures
// (`guidesPublished * 20 + updatesPublished * 5`, and a `trustScore` hardcoded
// to 95%).
//
// Every one of those is fabricated. The audit of `diaspora-backend` found **no
// contributor route of any kind** — no leaderboard, no contributor list, no
// contributor profile. The word "contributor" appears in that repository only as
// infrastructure vocabulary (`IEndpointContributor`, `IDatabaseContributor`),
// which is a different thing entirely. `guides-api.ts` records the same finding
// from the other side: "No author profile route. `GuideCardResponse` carries
// `authorId` and nothing else."
//
// A fabricated identity is the most damaging kind of fixture this application
// had. Reputation, residence verification and follower counts are exactly the
// signals a member uses to decide whether to trust advice about visas, money or
// housing — and they were decoration.
//
// ── What is real, and is therefore all this page shows ───────────────────────
//
//     GET /guides/authors/{authorId:guid}   →  the guides that author wrote
//
// Wrapped as `useGuidesByAuthor` in `hooks/guides`. It is a **list of guides
// by an author, not an author profile**: the response carries guide cards and
// nothing about the person. So this page can honestly answer "what has this
// account published?" and cannot answer "who is this?" — and it now says so
// rather than filling the gap.
//
// ── Why the GUID check is load-bearing ───────────────────────────────────────
//
// The route constraint is `{authorId:guid}`. A non-GUID id — a fixture key like
// `author-1`, an old creator slug, a stale deep link — does not reach the
// handler at all; it 404s at routing. The old screen answered that case by
// looking the id up in `mockAuthors`, so an unknown id could resolve to *a
// different, invented person*. Showing the wrong person's credentials is worse
// than showing none, so a non-GUID id gets an honest not-found here and no
// request is issued.
//
// ── Who they are (20 Oct 2026) ───────────────────────────────────────────────
//
// `GET /creators/by-user/{userId}` names the member and `GET /community/follows`
// says whether the viewer follows them; `ContributorHeader` renders both with a
// Follow button. Followers are told when this member publishes a guide.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `{authorId:guid}` as ASP.NET Core's route constraint accepts it.
 *
 * Checked before the request rather than after, because the failure it prevents
 * is not a wasted call — it is the difference between "we cannot show you this
 * person" and a 404 the screen would have to guess the meaning of.
 */
const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Stable, so a list with no guides to draw is the same empty list on every render. */
const NO_GUIDES: GuideCardResponse[] = [];

/** One guide the account wrote. Module-level, so the list keeps a row until its guide changes. */
function renderAuthoredGuide({ item: guide }: ListRenderItemInfo<GuideCardResponse>) {
  return (
    <Gutter>
      <Card
        className="mb-2.5"
        onPress={() => router.push(`/guide/${guide.guideId}`)}
        accessibilityRole="button"
        accessibilityLabel={`Open guide: ${guide.title}`}
      >
        <Text className="text-sm font-bold text-content-primary leading-snug">
          {guide.title}
        </Text>

        {guide.excerpt ? (
          <Text className="text-xs text-content-muted mt-1.5 leading-relaxed" numberOfLines={2}>
            {guide.excerpt}
          </Text>
        ) : null}

        <View className="flex-row items-center flex-wrap gap-x-2 gap-y-1 mt-3">
          <Text className="text-[11px] font-bold text-content-muted uppercase tracking-wide">
            {guide.countryCode}
          </Text>
          <Text className="text-[11px] text-content-muted">·</Text>
          <Text className="text-[11px] font-bold text-content-muted">
            {guide.readingTimeMinutes} min read
          </Text>
          {guide.isVerified && (
            <Text className="text-[11px] font-bold text-success-default bg-surface-muted px-1.5 py-0.5 rounded-xs">
              VERIFIED
            </Text>
          )}
          {guide.isFeatured && (
            <Text className="text-[11px] font-bold text-content-secondary bg-surface-muted px-1.5 py-0.5 rounded-xs">
              FEATURED
            </Text>
          )}
        </View>
      </Card>
    </Gutter>
  );
}

export default function ContributorProfileScreen() {
  const tokens = useThemeTokens();
  const { id } = useLocalSearchParams<{ id: string }>();

  /**
   * One profile view, counted by the platform.
   *
   * `profile.viewed` is registered and client-submittable and had no emitter.
   * The subject rides in `contentId` because the schema sets
   * `RequiresContent: true` and neither allow-list carries a `subjectUserId`.
   * Dedup is the server's: one person per subject per day.
   */
  useEffect(() => {
    trackProfileViewed({ userId: id });
  }, [id]);

  const authorId = typeof id === 'string' ? id.trim() : '';
  const isAddressable = GUID_PATTERN.test(authorId);

  // `enabled` is driven by the id the hook is handed: a non-GUID id passes null
  // and no request leaves the device.
  const authored = useGuidesByAuthor(isAddressable ? authorId : null);
  // The rows, once the guides have been read and there are some. Loading, a
  // failed read and none at all are each said in their place.
  const guidesShown = !authored.isLoading && !authored.error && !authored.isEmpty;

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Contributor" />

      {!isAddressable ? (
        // No contributor directory exists, so an id that is not an account id
        // cannot be resolved to anybody. It must never fall back to a name.
        <EmptyState
          layout="screen"
          icon="person-outline"
          title="This contributor page cannot be opened"
          message={
            'Diaspora has no contributor profiles — there is no page describing a member, their '
            + 'reputation or their history. The only thing that can be looked up is the set of guides '
            + 'written by an account, and this link does not carry a valid account id.'
          }
          actions={[
            {
              label: 'Browse the Knowledge Hub',
              accessibilityLabel: 'Open the Knowledge Hub',
              onPress: () => router.push('/(tabs)/knowledge'),
            },
          ]}
        />
      ) : (
        <ScrollEndFlashList
          // The guides page, so the list recycles its rows rather than keeping
          // every page mounted (FARCH-004, 27 Nov 2026). Who they are is its header.
          data={guidesShown ? authored.guides : NO_GUIDES}
          keyExtractor={(guide) => guide.guideId}
          renderItem={renderAuthoredGuide}
          showsVerticalScrollIndicator={false}
          activeTab="discover"
          ListHeaderComponent={
            <>
              {/*
                Said before the list, not after it. A member arriving from a byline
                expects a person; they are told immediately that this page is the
                author's work rather than the author.
              */}
              {/* Who they are, and following them (20 Oct 2026). */}
              <ContributorHeader userId={authorId} />

              {guidesShown ? (
                <Gutter className="pt-5">
                  <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-3">
                    {/*
                      `totalCount` is `int?` on the wire and the route declines to
                      count — so null is **not** zero, and the honest fallback is
                      the number received rather than a total we do not have.
                    */}
                    {authored.totalCount ?? authored.guides.length} guide
                    {(authored.totalCount ?? authored.guides.length) === 1 ? '' : 's'}
                  </Text>
                </Gutter>
              ) : null}
            </>
          }
          ListEmptyComponent={
            guidesShown ? null : (
              <Gutter className="py-5">
                <ListState
                  loading={authored.isLoading}
                  skeleton={
                    <View className="items-center py-12">
                      <ActivityIndicator color={tokens.color.text.placeholder} />
                      <Text className="text-xs text-content-muted font-bold mt-3">Loading guides…</Text>
                    </View>
                  }
                  error={
                    authored.error
                      ? { title: "We could not load this member's guides", message: authored.error }
                      : null
                  }
                  onRetry={authored.refresh}
                >
                  {/* The server answered, and the answer was none. Distinguished from
                      the error branch above on purpose: "nothing published" and "we
                      could not ask" need different words. */}
                  <EmptyState
                    icon="book-outline"
                    title="Nothing published yet"
                    message="This account has no published guides, or none that are visible to you."
                  />
                </ListState>
              </Gutter>
            )
          }
          ListFooterComponent={
            <>
              {guidesShown ? (
                <Gutter className="pb-5">
                  {authored.hasMore && (
                    <Card
                      padding="none"
                      className="py-3 items-center mt-2"
                      onPress={authored.loadMore}
                      disabled={authored.isFetchingMore}
                      accessibilityRole="button"
                      accessibilityLabel="Load more guides"
                    >
                      <Text className="text-xs font-bold text-content-secondary">
                        {authored.isFetchingMore ? 'Loading…' : 'Load more'}
                      </Text>
                    </Card>
                  )}
                </Gutter>
              ) : null}

              <View className="h-8" />
            </>
          }
        />
      )}
    </View>
  );
}
