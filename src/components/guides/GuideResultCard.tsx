// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — A card for the server's guide shape (Remediation Wave D-3)
//
// `components/GuideCard.tsx` renders `types/guide.ts`'s `GuideSummary` — a
// fixture shape with a `coverImageUrl`, a `country: { flag, name }` object, a
// `qualityLabel`, a `summary` and an `AuthorSummary` beside it. **The server
// returns none of those.**
//
// `GuideCardResponse` carries `countryCode` and no country name or flag,
// `heroMediaId` and no URL, `excerpt` and no summary, `authorId` and no author
// object at all, and no quality label because the platform has no such concept —
// what it has is `isVerified`, which is Trust's decision.
//
// So this is a second component rather than a widened first one. Adapting the
// server's shape into `GuideSummary` would have meant inventing a flag, a
// country name, a cover URL and an author for every row — four fabrications per
// card, on the screen whose whole purpose is to stop fabricating.
// `GuideCard` keeps serving the screens that still render fixtures, and this
// serves the ones that render the knowledge base.
//
// ── Why there is no image ────────────────────────────────────────────────────
//
// `heroMediaId` is a Media identifier and rendering it needs a second call per
// card into `/media`. A list of twenty cards would make twenty of them, so the
// card shows a category-tinted placeholder and the *detail* screen resolves the
// hero. That is a deliberate omission with a cost, not an oversight: what it
// avoids is a fabricated Unsplash URL, which is what the fixture cards had.
//
// ── Why the byline is an identifier ─────────────────────────────────────────
//
// There is no author on this contract and no author route in this module. A card
// that wanted a name would have to ask Trust or the profile module per row. Until
// a screen needs that enough to batch it, the card renders the marks the server
// *does* give it — verified, featured — and leaves the byline to the detail
// screen, which has `author` on its response.
// ─────────────────────────────────────────────────────────────────────────────

import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { router } from 'expo-router';

import { Icon } from '@/components/Icon';
import type { GuideCardResponse } from '@/types/guides';
import { readableKey } from '@/lib/platform/readable-key';
import { Card } from '@/components/Card';
import { countNoun } from '@/lib/domain/value-words';

interface GuideResultCardProps {
  guide: GuideCardResponse;
  /** The catalogue's display name for `guide.categoryKey`, when the caller has it. */
  categoryName?: string | null;
}

/** `Beginner` / `Intermediate` / `Advanced`, as a member reads them. */
const DIFFICULTY_LABEL: Record<GuideCardResponse['difficulty'], string> = {
  Beginner: 'Beginner',
  Intermediate: 'Intermediate',
  Advanced: 'Advanced',
};

// Memoised (FARCH-004, 27 Nov 2026): a card is drawn once per row of a long list,
// and a parent re-render that hands it the same props should not draw it again.
export const GuideResultCard = memo(function GuideResultCard({ guide, categoryName }: GuideResultCardProps) {
  const updated = guide.updatedAt ?? guide.publishedAt;

  return (
    <Card
      className="mb-3"
      onPress={() => router.push(`/guide/${guide.guideId}`)}
      accessibilityRole="button"
      accessibilityLabel={`${guide.title}, ${guide.readingTimeMinutes} minute read`}
      testID={`guide-card-${guide.guideId}`}
    >
      <View className="flex-row items-center mb-1.5 flex-wrap">
        <Text className="text-[11px] font-bold text-content-muted uppercase tracking-widest">
          {/* A label, neutral as on the cards (VI-061). The key, read as words, is the
              fallback, and it is honest: a category the catalogue no longer lists is still
              the category this guide is filed under. It was printed as a slug (VI-032). */}
          {categoryName ?? readableKey(guide.categoryKey)}
        </Text>
        <Text className="text-content-muted mx-1.5">·</Text>
        <Text className="text-[11px] font-bold text-content-muted">{guide.countryCode}</Text>
        {guide.cityName ? (
          <>
            <Text className="text-content-muted mx-1.5">·</Text>
            <Text className="text-[11px] font-bold text-content-muted">{guide.cityName}</Text>
          </>
        ) : null}
        {/* `status` appears on a card only where a draft can legitimately be
            listed — the author's own workspace. Everywhere else the server has
            already filtered to Published. */}
        {guide.status !== 'Published' ? (
          <>
            <Text className="text-content-muted mx-1.5">·</Text>
            <Text className="text-[11px] font-bold text-content-muted uppercase">
              {guide.status}
            </Text>
          </>
        ) : null}
      </View>

      <Text className="font-bold text-content-primary text-base leading-snug mb-1" numberOfLines={2}>
        {guide.title}
      </Text>

      {guide.excerpt ? (
        <Text className="text-sm text-content-muted mb-2" numberOfLines={2}>
          {guide.excerpt}
        </Text>
      ) : null}

      {guide.tags.length > 0 ? (
        <View className="flex-row flex-wrap mb-2">
          {guide.tags.slice(0, 4).map((tag) => (
            <Card key={tag} variant="inset" padding="none" className="px-2 py-0.5 mr-1.5 mb-1">
              <Text className="text-[11px] font-bold text-content-tertiary">#{tag}</Text>
            </Card>
          ))}
        </View>
      ) : null}

      <View className="flex-row items-center justify-between border-t border-faint pt-2.5">
        <View className="flex-row items-center">
          {/* Trust's decision, not a computed "quality". Nothing in Guides can
              set this — only a Trust integration event can. */}
          {guide.isVerified ? (
            <View className="flex-row items-center gap-1 mr-2">
              <Icon name="shield-checkmark-outline" size="xs" tone="success" />
              <Text className="text-[11px] font-bold text-success-default">VERIFIED</Text>
            </View>
          ) : null}
          {guide.isFeatured ? (
            <View className="flex-row items-center gap-1 mr-2">
              <Icon name="star" size="xs" tone="primary" />
              <Text className="text-[11px] font-bold text-content-secondary">FEATURED</Text>
            </View>
          ) : null}
          <Text className="text-[11px] font-bold text-content-muted">
            {DIFFICULTY_LABEL[guide.difficulty]}
          </Text>
        </View>

        {/* The icons are all that say what the two figures count, so they are labelled. */}
        <View className="flex-row items-center gap-1">
          <Text className="text-[11px] font-bold text-content-muted">{guide.readingTimeMinutes}m ·</Text>
          <Icon name="thumbs-up-outline" size="xs" tone="faint" accessibilityLabel="Found helpful" />
          <Text className="text-[11px] font-bold text-content-muted">{guide.helpfulCount} ·</Text>
          <Icon name="chatbubble-outline" size="xs" tone="faint" accessibilityLabel="Comments" />
          <Text className="text-[11px] font-bold text-content-muted">{guide.commentCount}</Text>
        </View>
      </View>

      {guide.authorName || updated ? (
        <Text className="text-[11px] text-content-muted font-semibold mt-1.5">
          {/* The server names the author on the card since 14 Oct 2026. */}
          {[guide.authorName ? `By ${guide.authorName}` : null, updated ? `Updated ${relativeDate(updated)}` : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}
    </Card>
  );
});

/**
 * A short relative date.
 *
 * Deliberately coarse: the freshness of a guide matters in weeks and months, and
 * "3h ago" on advice about a visa fee implies a precision the platform does not
 * have about when the fee actually changed.
 */
function relativeDate(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return 'recently';

  const days = Math.floor((Date.now() - then) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} ${countNoun(days, 'day')} ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  return `${Math.floor(days / 365)} ${countNoun(Math.floor(days / 365), 'year')} ago`;
}
