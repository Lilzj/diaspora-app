// ─────────────────────────────────────────────────────────────────────────────
// Fundraising — discovery (§14)
//
// The list pages, so the screen is one FlashList (FARCH-004, 27 Nov 2026): the
// filters are drawn above the rows, and the rows are recycled as they scroll
// rather than every page staying mounted.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { useTheme } from '@/design-system';
import {
  CampaignCard,
  ChipRow,
  CommunityScreen,
  PrimaryButton,
  SecondaryButton,
} from '@/components/community';
import { ListState } from '@/components/ListState';
import { useCampaigns, useCommunityAccess } from '@/hooks/community-life';
import { trackCommunityEvent } from '@/lib/platform/community-analytics';
import type { CampaignCategory, FundraisingCampaign } from '@/types/community-advanced';
import { Input } from '@/components/Input';
import { Gutter } from '@/components/layout/gutter';

const CATEGORIES: { value: CampaignCategory | ''; label: string }[] = [
  { value: '', label: 'All causes' },
  { value: 'Medical', label: 'Medical' },
  { value: 'Education', label: 'Education' },
  { value: 'Emergency', label: 'Emergency' },
  { value: 'Funeral', label: 'Funeral' },
  { value: 'Repatriation', label: 'Repatriation' },
  { value: 'Community Project', label: 'Community' },
  { value: 'Legal Support', label: 'Legal' },
  { value: 'Religious', label: 'Religious' },
  { value: 'Disaster Relief', label: 'Disaster relief' },
];

/** One campaign. Module-level, so the list keeps a row until its campaign changes. */
function renderCampaign({ item }: ListRenderItemInfo<FundraisingCampaign>) {
  return (
    <Gutter className="mb-4">
      <CampaignCard
        campaign={item}
        onPress={() => router.push(`/community-life/campaign/${item.campaignId}` as never)}
      />
    </Gutter>
  );
}

export default function CampaignListScreen() {
  const { tokens } = useTheme();
  const access = useCommunityAccess();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CampaignCategory | ''>('');

  /**
   * Whose campaigns.
   *
   * **An organiser had no way to find their own.** `mine=true` is a real filter
   * on the search route, `fetchMyCampaigns` wraps it and `useMyCampaigns` calls
   * that — and no screen in the application called either, so somebody who had
   * just published a campaign had to look for it in the public browse list
   * along with everybody else's, and reported it as missing.
   *
   * It reuses the same paged query rather than the array-returning helper, so
   * "yours" pages exactly like "everyone's" instead of silently stopping at the
   * first page.
   */
  const [mineOnly, setMineOnly] = useState(false);

  useEffect(() => {
    trackCommunityEvent('community.life.viewed', { surface: 'campaigns' });
  }, []);

  const params = useMemo(
    () => ({
      query: query.trim() || undefined,
      category: category || undefined,
      mine: mineOnly || undefined,
    }),
    [query, category, mineOnly]
  );

  const {
    campaigns,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useCampaigns(params);

  return (
    <CommunityScreen
      title="Fundraising"
      subtitle="Campaigns your community is running"
      load={{ isLoading, error: isError ? error : null, onRetry: refetch, onRefresh: refetch }}
      headerActions={
        access.canCreateCampaign
          ? [{ icon: 'add', label: 'Start a campaign', onPress: () => router.push('/community-life/campaign/create') }]
          : undefined
      }
      sticky={
        <Gutter
          style={{
            backgroundColor: tokens.color.surface.card,
            borderBottomColor: tokens.color.border.default,
          }}
          className="border-b py-3"
        >
          <Input
            variant="search"
            accessibilityLabel="Search fundraising campaigns"
            value={query}
            onChangeText={setQuery}
            placeholder="Search campaigns"
            returnKeyType="search"
          />
        </Gutter>
      }
      list={{
        data: campaigns,
        keyExtractor: (campaign) => campaign.campaignId,
        renderItem: renderCampaign,
        // The shell draws the list's loading and error; the list says when it is empty.
        ListEmptyComponent: (
          <Gutter>
            <ListState
              isEmpty
              empty={{
                icon: 'heart-outline',
                title: mineOnly ? 'You have not started a campaign' : 'No campaigns running',
                message: mineOnly
                  ? 'Campaigns you organise appear here, drafts included, from the moment you create one.'
                  : query || category
                    ? 'Nothing matches those filters right now.'
                    : 'When somebody in your community raises money for something, it will be here.',
                action: access.canCreateCampaign
                  ? { label: 'Start a campaign', onPress: () => router.push('/community-life/campaign/create') }
                  : undefined,
              }}
            />
          </Gutter>
        ),
        ListFooterComponent: (
          <Gutter>
            {hasNextPage && campaigns.length > 0 ? (
              <View className="mb-4">
                {isFetchingNextPage ? (
                  <View className="py-4 items-center" accessibilityLabel="Loading more">
                    <ActivityIndicator size="small" color={tokens.color.primary[500]} />
                  </View>
                ) : (
                  <SecondaryButton label="Show more" onPress={() => void fetchNextPage()} />
                )}
              </View>
            ) : null}

            {access.canCreateCampaign && campaigns.length > 0 ? (
              <View className="mt-2">
                <PrimaryButton
                  label="Start a campaign"
                  icon="add"
                  onPress={() => router.push('/community-life/campaign/create')}
                />
              </View>
            ) : null}
          </Gutter>
        ),
      }}
    >
      <Gutter className="pt-4 pb-4">
        <ChipRow
          accessibilityLabel="Whose campaigns"
          options={[
            { value: 'all', label: 'Everyone' },
            { value: 'mine', label: 'Yours' },
          ]}
          value={mineOnly ? 'mine' : 'all'}
          onChange={(value) => setMineOnly(value === 'mine')}
        />
        <View className="h-2" />
        <ChipRow
          accessibilityLabel="Filter by cause"
          options={CATEGORIES}
          value={category}
          onChange={setCategory}
        />
      </Gutter>
    </CommunityScreen>
  );
}
