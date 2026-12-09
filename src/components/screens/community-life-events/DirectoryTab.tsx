// Community Life: the Directory tab, the organisations near the place in view.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, TextInput, TouchableOpacity, Text } from 'react-native';
import { useThemeTokens } from '@/design-system';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { TourSpotlight } from '@/components/explore/TourProvider';
import type { OrgCategory } from '@/types/community-life';
import { organizationKind, organizationLine } from '@/lib/domain/organization-summary';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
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
import { palettes } from '@/design-system/tokens';

const ORG_CATEGORIES: OrgCategory[] = [
  'Churches', 'Mosques', 'Associations', 'Embassies', 'Student Associations',
  'Professional Associations', 'Community Centres', 'NGOs', 'Doctors', 'Lawyers',
  'Accountants', 'Immigration Consultants', 'Cultural Organizations', 'Sports Clubs',
  'Business Associations', 'Volunteer Organizations', 'Restaurants'
];

const CATEGORY_OPTIONS: FilterOption<OrgCategory | 'All'>[] = [
  { value: 'All', label: 'All Organizations' },
  ...ORG_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
];

interface DirectoryTabProps {
  directorySearch: DirectorySearch;
  lists: CommunityLifeLists;
  place: EventsPlace;
  saved: SavedItems;
}

export function DirectoryTab({ directorySearch, lists, place, saved }: DirectoryTabProps) {
  const tokens = useThemeTokens();
  const { dirQuery, setDirQuery, selectedDirCat, setSelectedDirCat } = directorySearch;
  const { orgsList, orgsLoading, orgsError, refresh } = lists;
  const { placeName } = place;
  const { isSaved, handleSaveToggle } = saved;

  return (
    <TourSpotlight spotlightKey="community_organizations_directory">
    <View className="p-5">
      
      {/* Search Bar */}
      <View className="flex-row bg-surface-card border border-subtle h-12 rounded-2xl px-4 items-center shadow-sm mb-4">
        <Ionicons name="search-outline" size={18} color={palettes.neutral[400]} className="mr-2" />
        <TextInput
          placeholder={`Search hubs, lawyers, accountants in ${placeName}...`}
          value={dirQuery}
          onChangeText={setDirQuery}
          className="flex-1 text-xs font-semibold text-content-strong"
          placeholderTextColor={tokens.color.text.placeholder}
        />
      </View>

      {/* Directory Categories */}
      <FilterChips
        options={CATEGORY_OPTIONS}
        value={selectedDirCat}
        onChange={setSelectedDirCat}
        size="sm"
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
          action: { label: 'Register Hub', onPress: () => router.push('/community-life/org/create') },
        }}
      >
        {orgsList.map((org) => {
          const isFollowing = isSaved(org.organizationId);
          return (
            <TouchableOpacity
              key={org.organizationId}
              onPress={() => router.push(`/community-life/org/${org.organizationId}`)}
              className="bg-surface-card rounded-3xl border border-subtle p-4 mb-4 flex-row items-center shadow-sm"
              activeOpacity={0.9}
            >
              <View className="w-16 h-16 rounded-2xl bg-surface-muted justify-center items-center mr-4 overflow-hidden border border-subtle">
                <Ionicons name="home" size={24} color={palettes.neutral[500]} />
              </View>

              <View className="flex-1 mr-2">
                <View className="flex-row items-center flex-wrap gap-1 mb-1">
                  <Text className="text-[11px] font-bold text-primary-500 bg-surface-muted px-2 py-0.5 rounded uppercase">
                    {organizationKind(org)}
                  </Text>
                  {org.isVerified && (
                    <View className="bg-surface-muted px-1.5 py-0.5 rounded flex-row items-center gap-1">
                      <Icon name="checkmark-circle" size="xs" tone="success" />
                      <Text className="text-[11px] font-bold text-success-default mr-0.5">VERIFIED</Text>
                    </View>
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

              {/* Follow Action */}
              <Button
                label={isFollowing ? 'Following' : 'Follow'}
                icon={isFollowing ? undefined : 'add'}
                variant={isFollowing ? 'outline' : 'primary'}
                size="sm"
                fullWidth={false}
                onPress={() => handleSaveToggle(org.organizationId, 'Organization')}
              />
            </TouchableOpacity>
          );
        })}
      </ListState>
    </View>
    </TourSpotlight>
  );
}
