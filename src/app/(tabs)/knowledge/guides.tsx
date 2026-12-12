// ─────────────────────────────────────────────────────────────────────────────
// Remediation Wave D-3 — the Knowledge Hub's guide list, from the server.
//
// ── What this screen did before ─────────────────────────────────────────────
//
// It imported `mockGuides` and `mockAuthors` from `mocks/community-data.ts`,
// filtered three fixture guides in memory by title, country *name* and category
// *label*, sorted them on the device, and rendered each with a fixture author
// beside it. Every member, in every country, saw the same three guides — and the
// Hub's filter chips appeared to work because the filtering really was happening,
// against fixtures.
//
// `Diaspora.Modules.Guides` has served `GET /guides` the whole time, with every
// one of those filters and five sort orders.
//
// ── What it does now ────────────────────────────────────────────────────────
//
// `useGuideSearch`, cursor-paged, with the Hub's filters translated into the
// contract's own vocabulary:
//
//   * `q` — the search box, sent to the server rather than applied here.
//   * `country` — the ISO code, from the store's second spelling. The display
//     name the picker shows would match no `countryCode` on any row.
//   * `category` — the catalogue **key**, likewise.
//   * `sort` — the four chips mapped onto `GuideSortKey`. Note `helpful` →
//     `most-helpful` and `updated` → `recently-updated`: the wire spellings are
//     kebab, and `GuideWireNames.ParseSort` **silently falls back to `newest`**
//     for anything it does not recognise. A chip that sent its own label would
//     have produced a plausible list in the wrong order and no error at all.
//
// Sorting is the server's. Doing it again here would fight the cursor: page two
// is ordered by the server's key, and re-sorting the accumulated pages on the
// device makes rows jump as you scroll.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useMemo } from 'react';
import { View, ActivityIndicator, RefreshControl } from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';

import { GuideResultCard } from '@/components/guides/GuideResultCard';
import { ListEmpty, ListState } from '@/components/ListState';
import { useKnowledgeSearchStore } from '@/store/knowledge-search';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useGuideCategories, useGuideSearch } from '@/hooks/guides';
import type { GuideCardResponse, GuideSortKey } from '@/types/guides';
import { palettes } from '@/design-system/tokens';
import { useScreenGutter } from '@/components/layout/gutter';

/**
 * The Hub's four chips, in the contract's spelling.
 *
 * `trending` is the one that is a ranking-strategy seam on the server rather
 * than an indexed ordering; the other three translate directly.
 */
const SORT_KEYS: Record<'newest' | 'trending' | 'helpful' | 'updated', GuideSortKey> = {
  newest: 'newest',
  trending: 'trending',
  helpful: 'most-helpful',
  updated: 'recently-updated',
};

export default function KnowledgeGuidesScreen() {
  // Under the tab bar, which is in the layout flow and reserves the safe
  // area itself, so this is the breathing room above it.
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset({ chrome: 'tab-bar' });

  const { searchQuery, selectedCountryCode, selectedCategoryKey, sortBy } =
    useKnowledgeSearchStore();

  const { categories } = useGuideCategories();

  const categoryNames = useMemo(() => {
    const names = new Map<string, string>();
    for (const category of categories) names.set(category.key, category.name);
    return names;
  }, [categories]);

  const results = useGuideSearch({
    q: searchQuery.trim() || undefined,
    country: selectedCountryCode ?? undefined,
    category: selectedCategoryKey ?? undefined,
    sort: SORT_KEYS[sortBy],
  });

  // Stable until the catalogue changes: the list redraws a row only when its
  // guide or this renderer changes (FARCH-004).
  const renderGuide = useCallback(
    ({ item }: ListRenderItemInfo<GuideCardResponse>) => (
      <GuideResultCard guide={item} categoryName={categoryNames.get(item.categoryKey)} />
    ),
    [categoryNames]
  );

  return (
    <View className="flex-1 bg-surface-background">
      {/* A failed request and an empty knowledge base need different words. The
          fixture screen could only ever say the second. Through the shared list
          state since 27 Nov 2026 (FARCH-007); the list stays mounted when empty
          so a pull still reads again. */}
      <ListState
        loading={results.isLoading}
        loadingLabel="Loading guides"
        error={
          results.error && results.guides.length === 0
            ? { icon: 'book-outline', title: 'Guides are unavailable', message: results.error }
            : null
        }
        onRetry={results.refresh}
      >
        {/* A FlashList since 27 Nov 2026 (FARCH-004): the list pages as the member
            scrolls, and its rows are recycled rather than every page staying mounted. */}
        <FlashList
          data={results.guides}
          keyExtractor={(item) => item.guideId}
          contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: gutter, paddingBottom: bottomInset }}
          refreshControl={
            <RefreshControl refreshing={results.isRefreshing} onRefresh={results.refresh} />
          }
          // `hasMore`, never an empty page — see `hooks/guides`.
          onEndReachedThreshold={0.4}
          onEndReached={results.loadMore}
          renderItem={renderGuide}
          ListFooterComponent={
            results.isFetchingMore ? (
              <View className="py-4 items-center">
                <ActivityIndicator color={palettes.primary[500]} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <ListEmpty
              icon="book-outline"
              title="No community guides found"
              message="Try relaxing your filters or searching for other items in our Knowledge Hub."
            />
          }
        />
      </ListState>
    </View>
  );
}
