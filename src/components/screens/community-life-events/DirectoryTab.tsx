// Community Life: the Directory tab, the organisations near the place in view.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text } from 'react-native';
import { router } from 'expo-router';
import { TourSpotlight } from '@/components/explore/TourProvider';
import type { OrgCategory } from '@/types/community-life';
import { organizationKind, organizationLine } from '@/lib/domain/organization-summary';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { FilterChips, type FilterOption } from '@/components/Chip';
import { ListState } from '@/components/ListState';
import { ListSkeleton } from '@/components/screens/community-life-events/ListSkeleton';
import type {
  DirectorySearch,
} from '@/components/screens/community-life-events/useDirectorySearch';
import type {
  CommunityLifeLists,
} from '@/components/screens/community-life-events/useCommunityLifeLists';
import type { EventsPlace } from '@/components/screens/community-life-events/useEventsPlace';
import type { SavedItems } from '@/components/screens/community-life-events/useSavedItems';
import { Card } from '@/components/Card';
import { StatusPill } from '@/components/StatusPill';
import { Gutter } from '@/components/layout/gutter';
import { valueWords } from '@/lib/domain/value-words';

const ORG_CATEGORIES: OrgCategory[] = [
  'Churches', 'Mosques', 'Associations', 'Embassies', 'Student Associations',
  'Professional Associations', 'Community Centres', 'NGOs', 'Doctors', 'Lawyers',
  'Accountants', 'Immigration Consultants', 'Cultural Organizations', 'Sports Clubs',
  'Business Associations', 'Volunteer Organizations', 'Restaurants'
];

const CATEGORY_OPTIONS: FilterOption<OrgCategory | 'All'>[] = [
  { value: 'All', label: 'All organizations' },
  ...ORG_CATEGORIES.map((cat) => ({ value: cat, label: valueWords(cat) })),
];

interface DirectoryTabProps {
  directorySearch: DirectorySearch;
  lists: CommunityLifeLists;
  place: EventsPlace;
  saved: SavedItems;
}

export function DirectoryTab({ directorySearch, lists, place, saved }: DirectoryTabProps) {
  const { dirQuery, setDirQuery, selectedDirCat, setSelectedDirCat } = directorySearch;
  const { orgsList, orgsLoading, orgsError, refresh } = lists;
  const { placeName } = place;
  const { isSaved, handleSaveToggle } = saved;

  return (
    <TourSpotlight spotlightKey="community_organizations_directory">
    <Gutter className="py-5">

      {/* Search Bar */}
      <Input
        variant="search"
        placeholder={`Search hubs, lawyers, accountants in ${placeName}...`}
        value={dirQuery}
        onChangeText={setDirQuery}
        className="mb-4"
      />

      {/* Directory Categories */}
      <FilterChips
        options={CATEGORY_OPTIONS}
        value={selectedDirCat}
        onChange={setSelectedDirCat}
        size="sm"
        bleed
        accessibilityLabel="Kind of organisation"
        className="mb-5 pb-1"
      />

      {/* Directory Org Cards */}
      <ListState
        loading={orgsLoading && orgsList.length === 0}
        skeleton={<ListSkeleton label="Loading organizations" />}
        error={
          orgsError && orgsList.length === 0
            ? { title: 'Organizations could not be loaded', message: orgsError.message }
            : null
        }
        onRetry={refresh}
        isEmpty={orgsList.length === 0}
        empty={{
          icon: 'calendar-outline',
          title: 'No organizations found',
          message: "We couldn't find any listings matching your search. Create one now!",
          action: { label: 'Register hub', onPress: () => router.push('/community-life/org/create') },
        }}
      >
        {orgsList.map((org) => {
          const isFollowing = isSaved(org.organizationId);
          return (
            <Card
              className="mb-4 flex-row items-center"
              key={org.organizationId}
              onPress={() => router.push(`/community-life/org/${org.organizationId}`)}
            >
              <View className="w-16 h-16 rounded-2xl bg-surface-muted justify-center items-center mr-4 overflow-hidden border border-subtle">
                <Icon name="home" size="md" tone="muted" />
              </View>

              <View className="flex-1 mr-2">
                <View className="flex-row items-center flex-wrap gap-1 mb-1">
                  <Text className="text-[11px] font-bold text-content-secondary bg-surface-muted px-2 py-0.5 rounded-xs uppercase">
                    {organizationKind(org)}
                  </Text>
                  {org.isVerified && (
                    <StatusPill tone="positive" icon="checkmark-circle" label="Verified" size="sm" />
                  )}
                </View>
                
                <Text className="text-sm font-bold text-content-primary leading-snug" numberOfLines={1}>
                  {org.name}
                </Text>
                
                <View className="flex-row items-center gap-1 mt-0.5">
                  <Icon name="location-outline" size="xs" tone="muted" />
                  <Text className="flex-1 text-[11px] text-content-muted font-semibold">
                    {organizationLine(org)}
                  </Text>
                </View>
              </View>

              {/* Follow is outline, as on every row of a list (VI-060); Following is
                  neutral, as FollowButton draws it, so the two still differ. */}
              <Button
                label={isFollowing ? 'Following' : 'Follow'}
                icon={isFollowing ? undefined : 'add'}
                variant={isFollowing ? 'neutral' : 'outline'}
                size="sm"
                fullWidth={false}
                onPress={() => handleSaveToggle(org.organizationId, 'Organization')}
              />
            </Card>
          );
        })}
      </ListState>
    </Gutter>
    </TourSpotlight>
  );
}
