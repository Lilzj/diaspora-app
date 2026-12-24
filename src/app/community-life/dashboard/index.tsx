// ─────────────────────────────────────────────────────────────────────────────
// Organisation picker (§27)
//
// The organizations the *server* says the caller has a role in. Not the
// organizations they follow, and not the ones they are a member of — a role is
// a different thing, and the list comes from `/communities/organizations/me`
// rather than being derived from anything on the device. §19.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { CommunityScreen, PrimaryButton } from '@/components/community';
import { ListGroup, ListRow } from '@/components/ListRow';
import { ListState } from '@/components/ListState';
import { useMyOrganizations } from '@/hooks/community-life';
import { organizationRoleWords } from '@/lib/domain/organization-roles';
import { Gutter } from '@/components/layout/gutter';

export default function OrganizationPickerScreen() {
  const { data: organizations, isLoading, isError, error, refetch } = useMyOrganizations();

  if (organizations.length === 1 && !isLoading) {
    // One organization is the common case, and a picker with one row is a tap
    // nobody needs. Redirecting rather than rendering it.
    router.replace(`/community-life/dashboard/${organizations[0].organizationId}` as never);
  }

  return (
    <CommunityScreen
      title="Your organisations"
      load={{ isLoading, error: isError ? error : null, onRetry: refetch, onRefresh: refetch }}
    >
      <Gutter className="pt-4">
        {/* The shell draws the list's loading and error; the list says when it is empty. */}
        <ListState
          isEmpty={organizations.length === 0}
          empty={{
            icon: 'business-outline',
            title: 'You do not run an organisation',
            message:
              'Organisation dashboards are for the people who run a community. If you help run one, ask an administrator to add you.',
            action: { label: 'Register an organisation', onPress: () => router.push('/community-life/org/create') },
          }}
        >
          <ListGroup className="mb-2.5">
            {organizations.map((organization) => (
              <ListRow
                key={organization.organizationId}
                icon="business-outline"
                title={organization.name}
                subtitle={organizationRoleWords(organization.role)}
                accessibilityLabel={`${organization.name}. Your role: ${organizationRoleWords(organization.role)}.`}
                accessibilityHint="Opens the dashboard"
                onPress={() => router.push(`/community-life/dashboard/${organization.organizationId}` as never)}
              />
            ))}
          </ListGroup>
        </ListState>

        {organizations.length > 0 ? (
          <View className="mt-6">
            <PrimaryButton
              label="Register another organisation"
              icon="add"
              onPress={() => router.push('/community-life/org/create')}
            />
          </View>
        ) : null}
      </Gutter>
    </CommunityScreen>
  );
}
