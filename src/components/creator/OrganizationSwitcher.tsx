// ─────────────────────────────────────────────────────────────────────────────
// The organisation list in Creator Studio's Organizations section
//
// Real since 20 Oct 2026: the organisations the member belongs to, from
// `GET /communities/organizations/me`, with their role there. The list used to
// be a fixture seeded into a store in every build ("Nigerian Community
// Association", "Ghanaian Professionals Network", 420 members, 2450 followers),
// so a member who had created nothing was shown three organisations to manage.
//
// The route answers the organisation, the member's role and whether it is
// verified. It does not send member, follower or post counts, so the card does
// not show any rather than show zeros that would read as facts.
//
// Manage opens the organisation's own page, where its real management lives.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { FilterChips } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { useMyOrganizations } from '@/hooks/community-life';
import type { MyProgrammeOrganization } from '@/lib/api/community-programme-api';
import { organizationRoleWords } from '@/lib/domain/organization-roles';
import type { OrganizationMembershipRole } from '@/types/community-life';
import { Card } from '@/components/Card';

type RoleTab = 'all' | 'owner' | 'manager' | 'moderator' | 'member';

/** The platform's roles, grouped the way the chips filter them. */
function tabOf(role: OrganizationMembershipRole): Exclude<RoleTab, 'all'> {
  if (role === 'Owner') return 'owner';
  if (role === 'Administrator' || role === 'Organizer') return 'manager';
  if (role === 'Moderator') return 'moderator';
  return 'member';
}

const TABS: { key: RoleTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'owner', label: 'Owned' },
  { key: 'manager', label: 'Managed' },
  { key: 'moderator', label: 'Moderated' },
  { key: 'member', label: 'Member of' },
];

export const OrganizationSwitcher: React.FC = () => {
  const { data: organizations, isLoading, isError, refetch } = useMyOrganizations();
  const [activeTab, setActiveTab] = useState<RoleTab>('all');

  const filtered = organizations.filter((org) => activeTab === 'all' || tabOf(org.role) === activeTab);
  const countFor = (tab: RoleTab) =>
    tab === 'all' ? organizations.length : organizations.filter((org) => tabOf(org.role) === tab).length;

  if (isLoading) {
    return (
      <View className="py-8 items-center">
        <ActivityIndicator />
      </View>
    );
  }

  if (isError) {
    return (
      <Card className="mb-6">
        <Text className="text-sm font-bold text-content-primary">Your organisations could not be loaded</Text>
        <TouchableOpacity onPress={refetch} className="mt-2" accessibilityRole="button">
          <Text className="text-sm font-bold text-content-secondary">Try again</Text>
        </TouchableOpacity>
      </Card>
    );
  }

  if (organizations.length === 0) {
    return (
      <Card className="mb-6">
        <Text className="text-sm font-bold text-content-primary">You are not part of an organisation yet</Text>
        <Text className="text-xs text-content-muted mt-1 leading-relaxed">
          Create one to run events, campaigns and announcements for your community, or join one from its page.
        </Text>
      </Card>
    );
  }

  return (
    <View className="mb-6">
      <FilterChips
        options={TABS.map((tab) => ({ value: tab.key, label: tab.label, count: countFor(tab.key) }))}
        value={activeTab}
        onChange={setActiveTab}
        size="sm"
        bleed
        accessibilityLabel="Filter by your role"
        className="mb-4"
      />

      {filtered.map((org: MyProgrammeOrganization) => (
        <Card className="mb-3" key={org.organizationId}>
          <View className="flex-row items-center justify-between">
            <View className="flex-1 mr-3">
              <View className="flex-row items-center gap-1">
                <Text className="flex-shrink text-base font-bold text-content-primary" numberOfLines={1}>
                  {org.name}
                </Text>
                {org.isVerified ? (
                  <Icon name="checkmark-circle" size="xs" tone="primary" accessibilityLabel="Verified" />
                ) : null}
              </View>
              <Text className="text-xs font-semibold text-content-muted mt-0.5">
                Your role: {organizationRoleWords(org.role)}
              </Text>
            </View>
          </View>
          {/* Outline: one per organisation, so a primary put an amber fill on every row (OD-2, VI-060). */}
          <Button
            label={tabOf(org.role) === 'member' ? 'Open organisation' : 'Manage organisation'}
            variant="outline"
            accessibilityLabel={`Open ${org.name}`}
            onPress={() => router.push(`/community-life/org/${encodeURIComponent(org.organizationId)}` as never)}
            className="mt-3"
          />
        </Card>
      ))}
    </View>
  );
};
