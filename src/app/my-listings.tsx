// ─────────────────────────────────────────────────────────────────────────────
// My Listings
//
// ── What this screen used to do ─────────────────────────────────────────────
//
//     // Simulate that the current user owns listings 1 and 3
//     const myListings = [mockListings[0], mockListings[2]];
//
// Every member on the platform was shown the same two fabricated businesses as
// **their own listings**, with fabricated ratings and fabricated review counts,
// and a "Create listing" button they would never see because the list was never
// empty. Somebody who had posted nothing believed they had posted two things;
// somebody who had posted something real never saw it.
//
// ── What it does now ────────────────────────────────────────────────────────
//
// Three real routes, read in parallel:
//
//     GET /marketplace/listings/mine   ListMyListingsQuery
//                                      → CursorPagedResult<ListingCardResponse>
//     GET /housing/listings/mine       ListMyHousingListingsQuery
//                                      → HousingSearchResultResponse
//     GET /providers/me                ListMyProvidersQuery
//                                      → ProviderSummaryResponse[]
//
// All three include what is not yet published, and all three are scoped to the
// caller by policy rather than by a parameter this screen could get wrong.
//
// ── The gap this screen used to declare, which was not one ──────────────────
//
// It carried a paragraph stating that **"there is no `GET /providers/mine`"**,
// and a line under the list repeating it to the member: "Diaspora cannot yet
// list the service-provider profiles you own." The route is `/providers/me`,
// and it has been served since the Providers module shipped — the register was
// looking for the wrong spelling. A member who had registered a business was
// told Diaspora could not show it, which is the failure this file exists to
// prevent, wearing the opposite costume: not a fabricated listing, but a real
// one declared unlistable.
//
// The three halves are fetched with `allSettled`: marketplace being unavailable
// must not cost the member the sight of their own property listing.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { ScrollEndFlatList } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ListEmpty, ListState } from '@/components/ListState';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { router } from 'expo-router';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { fetchMyProviders } from '@/lib/api/providers-api';
import { fetchMyMarketplaceListings, toMarketplaceListing } from '@/lib/api/marketplace-listings-api';
import { listingPriceLine } from '@/lib/api/marketplace-wire';
import { listingStatusWords } from '@/lib/domain/buying-request';
import { fetchMyHousingListings } from '@/lib/api/housing-listings-api';
import { describeRent, toHousingCardListing } from '@/lib/platform/housing-cards';
import { placeLabelOf } from '@/lib/platform/listing-place';
import { holdingsFromFailure } from '@/lib/analytics/owner-holdings';
import { Card } from '@/components/Card';
import { useScreenGutter } from '@/components/layout/gutter';

// The two "mine" routes answer with the cards the searches send, and are read
// as those cards (RMD-009). They were read as `MyMarketplaceListing` and
// `MyHousingListing`, shapes of this list's own that declared a
// `price.displayText` and a `location.areaName` neither card has.

/** One row, whichever vertical it came from. */
interface OwnedListing {
  key: string;
  id: string;
  title: string;
  status: string;
  kind: 'marketplace' | 'housing' | 'provider';
  subtitle: string;
  href: string;
}

/**
 * "Category · place · price", leaving out whatever a row does not have.
 *
 * The place and the price are worded by the helpers the vertical's own card
 * uses, so a row and the card it stands for never disagree. This read
 * `location.areaName ?? location.cityName` and `price.displayText`, and neither
 * card sends `areaName` or `displayText` (RMD-009): every row fell back to its
 * city, and no listing or home ever showed its price here.
 */
function subtitleOf(...parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(' · ');
}

async function fetchMyListings(): Promise<{ items: OwnedListing[]; partial: boolean }> {
  // Each vertical's own module owns its route and its envelope (FSOLID-002).
  // `Promise.allSettled` still gives the partial-result behaviour below: one
  // vertical being unreachable must not empty the other two, because a member
  // seeing an empty list concludes their listings are gone.
  const [marketplace, housing, providers] = await Promise.allSettled([
    fetchMyMarketplaceListings(),
    fetchMyHousingListings(),
    fetchMyProviders(),
  ]);

  const items: OwnedListing[] = [];

  if (marketplace.status === 'fulfilled') {
    for (const card of marketplace.value) {
      items.push({
        key: `marketplace:${card.listingId}`,
        id: card.listingId,
        title: card.title ?? '',
        status: listingStatusWords(card.status ?? '', card.listingType),
        kind: 'marketplace',
        subtitle: subtitleOf(
          card.categoryKey,
          placeLabelOf(card as never),
          listingPriceLine(toMarketplaceListing(card))
        ),
        href: `/marketplace/${card.listingId}`,
      });
    }
  }

  if (housing.status === 'fulfilled') {
    for (const card of housing.value) {
      const home = toHousingCardListing(card);
      items.push({
        key: `housing:${card.id}`,
        id: card.id,
        title: card.title ?? '',
        status: card.status ?? '',
        kind: 'housing',
        subtitle: subtitleOf(home.listingType, placeLabelOf(card as never), describeRent(home)),
        href: `/housing/${card.id}`,
      });
    }
  }

  if (providers.status === 'fulfilled') {
    for (const provider of providers.value) {
      // Removed by its owner ("Remove this listing" archives it). The server's
      // own list still returns it, so it was shown here as if live (14 Oct 2026).
      if (provider.status === 'Archived') continue;
      items.push({
        key: `provider:${provider.providerId}`,
        id: provider.providerId,
        title: provider.name,
        status: provider.status,
        kind: 'provider',
        // A business has no price of its own; its services are priced
        // individually, and inventing a "from" figure here would be a claim
        // about what it charges.
        subtitle: subtitleOf(
          provider.category?.name ?? 'Service',
          provider.location?.areaName ?? provider.location?.cityName
        ),
        href: `/provider/${provider.providerId}`,
      });
    }
  }

  return {
    items,
    // True when a read genuinely failed. The member is told the list is
    // incomplete rather than being allowed to think the missing part does not
    // exist — but a refusal that *means* "you have none of these" is an answer,
    // not a failure. Housing refuses `/housing/listings/mine` outright for a
    // member with no landlord profile, so every member who has never let a home
    // was reading "part of this list could not be loaded" under their own
    // items. See `lib/analytics/owner-holdings.ts` for the same distinction.
    partial: [marketplace, housing, providers].some(couldNotAsk),
  };
}

/**
 * Whether a settled read left the question unanswered.
 *
 * A 403 or a 404 from a "mine" route is the platform saying the member holds
 * none of that kind; anything else — a 500, a timeout, no response at all —
 * means the list may be missing something and says so.
 */
function couldNotAsk(outcome: PromiseSettledResult<unknown>): boolean {
  return outcome.status === 'rejected' && holdingsFromFailure(outcome.reason) === null;
}

/** What each kind of thing looks like in the list: an icon name, drawn by `Icon` (Wave 2c). */
const ROW_ICON: Readonly<Record<OwnedListing['kind'], IconName>> = {
  housing: 'home-outline',
  marketplace: 'bag-handle-outline',
  provider: 'storefront-outline',
};

export default function MyListingsScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();

  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ['my-listings'],
    queryFn: fetchMyListings,
  });

  const listings = data?.items ?? [];

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-background">
      <ScreenHeader title="My listings" />

      {/* Nothing shown and a read left unanswered is an error, never "No listings
          yet" (FARCH-007, 27 Nov 2026). The three reads settle rather than throw, so
          with every route down the list came back empty and the screen said the
          member had listed nothing. Rows from the reads that did answer keep the
          partial notice above them. */}
      <ListState
        loading={isLoading}
        loadingLabel="Loading your listings…"
        error={
          (isError || data?.partial) && listings.length === 0
            ? {
                title: 'Could not load your listings',
                message:
                  'We could not reach Diaspora. Nothing has been removed — we simply cannot show it right now.',
              }
            : null
        }
        onRetry={() => void refetch()}
      >
        <ScrollEndFlatList
          data={listings}
          keyExtractor={(item: OwnedListing) => item.key}
          refreshing={isRefetching}
          onRefresh={() => refetch()}
          ListEmptyComponent={
            <ListEmpty
              icon="clipboard-outline"
              title="No listings yet"
              message="Anything you list — an item, a home, or your business — appears here, published or not."
              action={{ label: 'Create listing', onPress: () => router.push('/post') }}
            />
          }
          contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: 8, paddingBottom: bottomInset }}
          ListHeaderComponent={
            <View className="mb-3">
              {data?.partial ? (
                <Card variant="inset" padding="none" className="px-4 py-3 mb-2">
                  <Text className="text-xs text-content-secondary leading-relaxed">
                    Part of this list could not be loaded, so something of yours may be missing.
                    Pull down to try again.
                  </Text>
                </Card>
              ) : null}
              <Text className="text-[11px] text-content-muted leading-relaxed">
                Everything you have listed on Diaspora: items, homes and businesses, published or
                not.
              </Text>
            </View>
          }
          renderItem={({ item }: { item: OwnedListing }) => (
            <Card padding="none" className="px-4 py-4 mb-3">
              <View className="flex-row items-start">
                <Icon name={ROW_ICON[item.kind]} size="md" tone="primary" style={{ marginRight: 12 }} />
                <View className="flex-1">
                  <Text className="text-sm font-bold text-content-primary">{item.title}</Text>
                  {item.subtitle ? (
                    <Text className="text-xs text-content-muted mt-0.5">{item.subtitle}</Text>
                  ) : null}
                  {/* The server's own status word — `Draft`, `Published`,
                      `Sold`. Not re-derived, because a listing the member
                      believes is live and is not is the failure that matters. */}
                  <Text className="text-[11px] text-content-muted mt-1 uppercase tracking-wider font-bold">
                    {item.status}
                  </Text>
                </View>
                {/* `fullWidth` defaults to true on `Button`, so this took the
                    whole row: the title, the subtitle and the status were laid
                    out in a column of zero width — present in the tree, one
                    character per line, and invisible. Every row on this screen
                    was a bare icon and an Open button. */}
                <Button
                  label="Open"
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  onPress={() => router.push(item.href)}
                />
              </View>
            </Card>
          )}
        />
      </ListState>
    </SafeAreaView>
  );
}
