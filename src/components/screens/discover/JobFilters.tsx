// Discover: the Jobs tab's filters.
// Lifted out of `app/(tabs)/discover.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { FilterChips } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { JOB_TYPE_CHOICES } from '@/lib/platform/discover-filters';
import type { DiscoverFilters } from '@/components/screens/discover/useDiscoverFilters';
import type { DiscoverSearch } from '@/components/screens/discover/useDiscoverSearch';

const JOB_TYPE_OPTIONS = JOB_TYPE_CHOICES.map((type) => ({ value: type, label: type }));

interface JobFiltersProps {
  filters: DiscoverFilters;
  search: DiscoverSearch;
}

export function JobFilters({ filters, search }: JobFiltersProps) {
  const { filterVerified, setFilterVerified } = filters;
  const { selectedJobType, setSelectedJobType } = search;

  return (
    <View>
      {/* Employment Type */}
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">Employment Type</Text>
      <FilterChips
        options={JOB_TYPE_OPTIONS}
        value={selectedJobType}
        onChange={(type) => setSelectedJobType(type === selectedJobType ? null : type)}
        size="sm"
        accessibilityLabel="Employment type"
        className="mb-5"
      />

      {/* No "Accommodation / Meals / Transport included" here any more.
          The job search filters on none of them, the browse row does
          not carry them, and a posting's benefits are free-text lines
          rather than three booleans — see `JobCard`, whose header
          records that the wire has no `benefitsFlags` at all. Three
          toggles that set state nobody read is a promise this screen
          could not keep. */}

      {/* Verified Employer toggle */}
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">Trust Level</Text>
      <TouchableOpacity
        onPress={() => setFilterVerified(!filterVerified)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: filterVerified }}
        className={`flex-row items-center justify-between p-4 rounded-2xl mb-6 ${
                    filterVerified ? 'bg-surface-muted border border-subtle' : 'bg-surface-background'
                  }`}
      >
        <Text className="text-sm font-semibold text-content-primary">
          Show only Verified Employers
        </Text>
        <Icon
          name={filterVerified ? 'checkbox' : 'square-outline'}
          size="sm"
          tone={filterVerified ? 'selection-control' : 'muted'}
        />
      </TouchableOpacity>
    </View>
  );
}
