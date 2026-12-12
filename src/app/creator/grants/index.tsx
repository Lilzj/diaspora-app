// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Community grants (Frontend Phase 7, §24 · §25)
//
// Two tabs: what is open, and what you have applied for. §25 asks for both on
// one surface, and they genuinely belong together — a member checking whether
// their application moved is the same member deciding whether to apply for
// something else.
//
// No decision logic anywhere. Eligibility arrives resolved on each grant, the
// application states are served, and submitting is refused server-side when it
// should be. §24: "Do not implement grant decision logic in frontend."
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/design-system';
import { useAuthStore } from '@/store/auth';
import { Chip } from '@/components/Chip';
import { Notice } from '@/components/Notice';
import { SegmentedControl } from '@/components/SegmentedControl';
import {
  CreatorCardSkeleton,
  CreatorScreen,
  CreatorSection,
  GrantApplicationCard,
  GrantCard,
} from '@/components/creator-economy';
import { FinancialErrorInline } from '@/components/financial';
import { ListState } from '@/components/ListState';
import {
  useCommunityGrants,
  useCreatorAccess,
  useGrantApplications,
} from '@/hooks/creator-economy';
import { checkCreatorAccess, CreatorCapabilities } from '@/lib/domain/creator-access';
import { trackCreatorEvent } from '@/lib/platform/creator-analytics';
import { grantCategoryLabel, OPEN_GRANT_STATES } from '@/lib/domain/creator-economy';
import type { CommunityGrant, GrantApplication } from '@/types/creator-economy';
import { Gutter } from '@/components/layout/gutter';

type Tab = 'open' | 'mine';

export default function CommunityGrantsScreen() {
  const { tokens } = useTheme();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const [tab, setTab] = useState<Tab>('open');
  const [category, setCategory] = useState<string>('all');
  const [isRefreshing, setRefreshing] = useState(false);

  // The Open tab is the grants taking applications: the server's states, not
  // every published grant (UAT, 3 Nov 2026, item 7).
  const grants = useCommunityGrants({
    category: category === 'all' ? undefined : category,
    state: OPEN_GRANT_STATES,
  });
  const applications = useGrantApplications();
  const access = useCreatorAccess();

  useEffect(() => {
    trackCreatorEvent('creator.grants.viewed');
  }, []);

  const refusal = checkCreatorAccess(CreatorCapabilities.ViewDashboard, {
    accountState,
    isAuthenticated,
    creatorStatus: access.creatorStatus,
  });

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const grant of grants.grants) set.add(grant.category);
    return ['all', ...Array.from(set)];
  }, [grants.grants]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([grants.refetch(), applications.refetch()]);
    setRefreshing(false);
  }, [applications, grants]);

  const openGrant = useCallback((grant: CommunityGrant) => {
    trackCreatorEvent('creator.grant.viewed', { grantId: grant.grantId, category: grant.category });
    router.push(`/creator/grants/${grant.grantId}` as never);
  }, []);

  const openApplication = useCallback((application: GrantApplication) => {
    // The grant screen reads this application by id
    // (`GET /grants/applications/{applicationId}`).
    router.push(
      `/creator/grants/${application.grantId}?applicationId=${application.applicationId}` as never
    );
  }, []);

  const needsResponse = useMemo(
    () =>
      applications.applications.filter(
        (application) => application.state === 'MoreInformationRequested'
      ),
    [applications.applications]
  );

  return (
    <CreatorScreen
      title="Community grants"
      subtitle="Funding for work that helps the community"
      availability={{ gapKey: 'grants', isEnabled: grants.isEnabled, refusal }}
      load={{
        error: grants.error,
        onRetry: grants.refetch,
        onRefresh: handleRefresh,
        isRefreshing,
      }}
      sticky={
        <Gutter
          style={{
            backgroundColor: tokens.color.surface.card,
            borderBottomColor: tokens.color.border.default,
          }}
          className="border-b py-3"
        >
          <SegmentedControl
            segments={[
              { value: 'open', label: 'Open' },
              {
                value: 'mine',
                label: applications.applications.length
                  ? `Mine (${applications.applications.length})`
                  : 'Mine',
              },
            ]}
            value={tab}
            onChange={setTab}
            size="sm"
            accessibilityLabel="Grants"
          />
        </Gutter>
      }
    >
      <Gutter className="pt-5">
        {/* Something needs a response. Shown on both tabs — a deadline that is
            only visible on the tab somebody is not looking at is a deadline
            they will miss. A warning with one way forward, so a Notice with
            one action; on Mine the applications are already below it. */}
        {needsResponse.length > 0 ? (
          <Notice
            tone="warning"
            icon="hourglass-outline"
            title={`${needsResponse.length} ${
              needsResponse.length === 1 ? 'application needs' : 'applications need'
            } something from you`}
            className="mb-5"
            actions={tab === 'open' ? [{ label: 'See what they need', onPress: () => setTab('mine') }] : undefined}
          >
            A reviewer has asked a question.
          </Notice>
        ) : null}

        {tab === 'open' ? (
          <>
            {categories.length > 2 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingRight: 16, paddingBottom: 14 }}
              >
                {categories.map((item) => (
                  <Chip
                    key={item}
                    label={item === 'all' ? 'All' : grantCategoryLabel(item)}
                    selected={category === item}
                    accessibilityLabel={item === 'all' ? 'All categories' : `${grantCategoryLabel(item)} grants`}
                    onPress={() => setCategory(item)}
                    size="sm"
                    className="mr-2"
                  />
                ))}
              </ScrollView>
            ) : null}

            {/* A failed read of the grants is the shell's (`load.error`). */}
            <ListState
              loading={grants.isLoading}
              loadingLabel="Loading grants"
              skeleton={<CreatorCardSkeleton rows={3} />}
              isEmpty={grants.grants.length === 0}
              empty={{
                icon: 'cash-outline',
                title: 'No grants open',
                message:
                  category === 'all'
                    ? 'Diaspora opens grant rounds through the year. Check back, or turn on notifications.'
                    : 'Nothing open in this category.',
                action: category === 'all' ? undefined : { label: 'Show all', onPress: () => setCategory('all') },
              }}
            >
              {grants.grants.map((grant) => (
                <GrantCard key={grant.grantId} grant={grant} onPress={openGrant} />
              ))}
            </ListState>
          </>
        ) : null}

        {/* The shell watches only the grants, so a failed read of these is said here. */}
        {tab === 'mine' ? (
          <ListState
            loading={applications.isLoading}
            loadingLabel="Loading your applications"
            skeleton={<CreatorCardSkeleton rows={2} />}
            error={
              applications.error && applications.applications.length === 0 ? (
                <FinancialErrorInline error={applications.error} onRetry={() => void applications.refetch()} />
              ) : null
            }
            isEmpty={applications.applications.length === 0}
            empty={{
              icon: 'document-text-outline',
              title: 'No applications yet',
              message: 'Grants you apply for will be listed here with where each one has got to.',
              action: { label: 'See what is open', onPress: () => setTab('open') },
            }}
          >
            <CreatorSection title="Your applications">
              {applications.applications.map((application) => (
                <GrantApplicationCard
                  key={application.applicationId}
                  application={application}
                  onPress={openApplication}
                />
              ))}
            </CreatorSection>
          </ListState>
        ) : null}

        <Text
          style={{ color: tokens.color.text.disabled }}
          className="text-[11px] font-semibold text-center mt-2 mb-4 leading-relaxed"
        >
          A panel at Diaspora decides every grant. Nothing about eligibility or a decision is worked
          out on your phone.
        </Text>
      </Gutter>
    </CreatorScreen>
  );
}
