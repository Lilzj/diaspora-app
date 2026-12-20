// ─────────────────────────────────────────────────────────────────────────────
// Saved: everything the member saved, by kind
//
// ── What this replaced (UAT, 3 Nov 2026, item 19) ────────────────────────────
//
// Two screens answered `/saved`. This one listed three hand-written folders
// ("London Housing Search", "Visa Documents", "African Grocers List") that
// every member saw and that lived only in local state, beside counts that read
// zero after a reload because the server lower-cases the type it stores. The
// other, a hidden tab, read an `items` field the server never sends. Neither
// showed a guide saved with the guide's own Save button, which writes to the
// Guides module rather than to Bookmarks, and Profile linked to neither.
//
// Now there is one screen. Guides come from `GET /guides/bookmarked`, the list
// the Save button writes to; every other kind comes from the Bookmarks module,
// the store the hearts on cards write to. Each kind opens its own list.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router } from 'expo-router';

import { ListGroup, ListRow } from '@/components/ListRow';
import { Notice } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { useScreenGutter } from '@/components/layout/gutter';
import { useBookmarkedGuides } from '@/hooks/guides';
import { useSavedStore } from '@/store/saved';
import { SAVED_COLLECTION_CONFIG, type SavedContentType } from '@/types/saved';

/** Always shown, so a member sees where a saved thing will appear. */
const CORE_KINDS: readonly SavedContentType[] = [
  'Guide',
  'Housing',
  'Marketplace',
  'Job',
  'Event',
  'Organization',
];

/** Shown only once something of the kind is saved. */
const OTHER_KINDS: readonly SavedContentType[] = ['Listing', 'CommunityUpdate'];

function countLabel(count: number, more = false): string {
  if (more) return `${count.toLocaleString()}+ saved`;
  return count === 1 ? '1 saved' : `${count.toLocaleString()} saved`;
}

export default function SavedScreen() {
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();
  const { isLoaded, isLoading, error, load, getCountByType, savedItems } = useSavedStore();
  const guides = useBookmarkedGuides();

  useEffect(() => {
    if (!isLoaded) void load();
  }, [isLoaded, load]);

  // `savedItems` is read so the counts follow a save or an unsave made elsewhere.
  void savedItems;

  // The guide list is paged and the server declines to count, so a first page
  // with more behind it reads "20+" rather than a total it did not give.
  const guideCount = guides.totalCount ?? guides.guides.length;
  const guidesMore = guides.totalCount === null && guides.hasMore;
  const countOf = (kind: SavedContentType): number =>
    kind === 'Guide' ? guideCount : getCountByType(kind);

  const kinds = [...CORE_KINDS, ...OTHER_KINDS.filter((kind) => getCountByType(kind) > 0)];
  const isBusy = (!isLoaded && isLoading) || guides.isLoading;

  // A count is drawn only from an answer (held-reads audit, 20 Dec 2026). Every
  // row said "0 saved" while the lists were being read, and under "We could not
  // load your saved items." when they could not be.
  const guidesRead = guides.guides.length > 0 || guides.isEmpty;
  const isCounted = (kind: SavedContentType) => (kind === 'Guide' ? guidesRead : isLoaded);
  const bookmarksFailed = !isLoaded && !isLoading && error !== null;
  const guidesFailed = !guidesRead && guides.error !== null;
  // Reads again whatever has not answered, the guides' second attempt included.
  const retry = () => {
    if (bookmarksFailed) void load();
    if (!guidesRead) guides.refresh();
  };

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Saved" />

      <ScrollEndScrollView
        className="flex-1 pt-5"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}
      >
        <Text className="text-xs text-content-muted mb-4 leading-relaxed">
          Everything you saved, by kind. Tap Save on a guide, or the heart on a home, job, event or
          listing, and it appears here.
        </Text>

        {isBusy ? (
          <View className="items-center py-6">
            <ActivityIndicator />
          </View>
        ) : null}

        {bookmarksFailed || guidesFailed ? (
          <Notice
            tone="error"
            actions={[{ label: 'Try again', onPress: retry }]}
            accessibilityLiveRegion="polite"
            className="mb-3"
          >
            {bookmarksFailed ? error : 'We could not load your saved guides.'}
          </Notice>
        ) : error ? (
          <Text className="text-xs text-error-default mb-3" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}

        <ListGroup className="mb-3">
          {kinds.map((kind) => {
            const config = SAVED_COLLECTION_CONFIG[kind];
            // No count until its list has answered: "0 saved" is a count.
            const label = isCounted(kind) ? countLabel(countOf(kind), kind === 'Guide' && guidesMore) : undefined;
            return (
              <ListRow
                key={kind}
                icon={config.iconName}
                title={config.label}
                value={label}
                testID={`saved-kind-${kind}`}
                onPress={() => router.push(`/saved/${kind}` as never)}
                accessibilityLabel={label ? `${config.label}, ${label}` : config.label}
              />
            );
          })}
        </ListGroup>
      </ScrollEndScrollView>
    </View>
  );
}
