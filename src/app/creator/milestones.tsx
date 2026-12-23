// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Creator milestones (Frontend Phase 7, §22)
//
// One screen, one card component, and no milestone-specific code anywhere.
// §22: "Milestones should be represented as data-driven entities. Do not
// hardcode every milestone directly into UI components."
//
// The ordering is the one interesting decision. `orderMilestones` puts
// claimable ones first, because a completed unclaimed milestone is the only one
// with an action attached and burying it under thirty locked ones is how a
// reward goes unclaimed. Within a group the platform's own `sortOrder` wins —
// the client never sorts by title or by progress.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '@/design-system';
import { Chip } from '@/components/Chip';
import { Notice } from '@/components/Notice';
import { useAuthStore } from '@/store/auth';
import { CreatorScreen, CreatorSection, MilestoneCard } from '@/components/creator-economy';
import { FinancialErrorInline } from '@/components/financial';
import { ListState } from '@/components/ListState';
import { useClaimMilestone, useCreatorAccess, useCreatorMilestones } from '@/hooks/creator-economy';
import { checkCreatorAccess, CreatorCapabilities } from '@/lib/domain/creator-access';
import { orderMilestones } from '@/lib/domain/creator-economy';
import { trackCreatorEvent } from '@/lib/platform/creator-analytics';
import { readableKey } from '@/lib/platform/readable-key';
import type { FinancialError } from '@/lib/transport/financial-errors';
import type { CreatorMilestone } from '@/types/creator-economy';
import { BleedScrollView, Gutter } from '@/components/layout/gutter';

export default function CreatorMilestonesScreen() {
  const { tokens } = useTheme();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);

  const query = useCreatorMilestones();
  const claim = useClaimMilestone();
  const access = useCreatorAccess();

  const [category, setCategory] = useState<string>('all');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [isRefreshing, setRefreshing] = useState(false);

  useEffect(() => {
    trackCreatorEvent('creator.milestones.viewed');
  }, []);

  const refusal = checkCreatorAccess(CreatorCapabilities.ViewDashboard, {
    accountState,
    isAuthenticated,
    creatorStatus: access.creatorStatus,
  });

  const claimRefusal = checkCreatorAccess(CreatorCapabilities.ClaimReward, {
    accountState,
    isAuthenticated,
    creatorStatus: access.creatorStatus,
  });

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const milestone of query.milestones) {
      if (milestone.category) set.add(milestone.category);
    }
    return ['all', ...Array.from(set)];
  }, [query.milestones]);

  const visible = useMemo(() => {
    const filtered =
      category === 'all'
        ? query.milestones
        : query.milestones.filter((milestone) => milestone.category === category);
    return orderMilestones(filtered);
  }, [category, query.milestones]);

  const claimable = useMemo(
    () => query.milestones.filter((milestone) => milestone.state === 'Completed'),
    [query.milestones]
  );

  const handleClaim = useCallback(
    (milestone: CreatorMilestone) => {
      setClaimingId(milestone.milestoneId);
      trackCreatorEvent('creator.milestone.claimed', { milestoneId: milestone.milestoneId });
      claim.mutate(milestone.milestoneId, { onSettled: () => setClaimingId(null) });
    },
    [claim]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await query.refetch();
    setRefreshing(false);
  }, [query]);

  return (
    <CreatorScreen
      title="Milestones"
      subtitle="What you have achieved, and what is close"
      availability={{ gapKey: 'milestones', isEnabled: query.isEnabled, refusal }}
      load={{
        isLoading: query.isLoading,
        error: query.error,
        onRetry: query.refetch,
        onRefresh: handleRefresh,
        isRefreshing,
      }}
      sticky={
        categories.length > 2 ? (
          <Gutter
            style={{
              backgroundColor: tokens.color.surface.card,
              borderBottomColor: tokens.color.border.default,
            }}
            className="border-b py-3"
          >
            <BleedScrollView>
              {/* A category is a key ("knowledge"), read as words on its chip and its section
                  (VI-032); the filter still compares keys. */}
              {categories.map((item) => (
                <Chip
                  key={item}
                  label={item === 'all' ? 'All' : readableKey(item)}
                  size="sm"
                  accessibilityLabel={item === 'all' ? 'All milestones' : `${readableKey(item)} milestones`}
                  selected={category === item}
                  onPress={() => setCategory(item)}
                  className="mr-2"
                />
              ))}
            </BleedScrollView>
          </Gutter>
        ) : undefined
      }
    >
      <Gutter className="pt-5">
        {claimable.length > 0 ? (
          <Notice
            tone="success"
            icon="gift-outline"
            title={`${claimable.length} ready to claim`}
            className="mb-5"
            accessibilityLabel={`${claimable.length} ${
              claimable.length === 1 ? 'milestone is' : 'milestones are'
            } ready to claim.`}
          >
            Claiming a milestone is what pays the reward. They are shown first below.
          </Notice>
        ) : null}

        {/* The first read and its failure are the shell's to draw (`load`); the list draws its empty. */}
        <ListState
          isEmpty={visible.length === 0}
          empty={{
            icon: 'trophy-outline',
            title: 'No milestones here',
            message:
              category === 'all'
                ? 'Diaspora has not set any milestones for your account yet.'
                : 'Nothing in this category.',
            action: category === 'all' ? undefined : { label: 'Show all', onPress: () => setCategory('all') },
          }}
        >
          <CreatorSection title={category === 'all' ? 'All milestones' : readableKey(category)}>
            {visible.map((milestone) => (
              <React.Fragment key={milestone.milestoneId}>
                <MilestoneCard
                  milestone={milestone}
                  onClaim={handleClaim}
                  isClaiming={claimingId === milestone.milestoneId}
                  canClaim={claimRefusal.allowed}
                  claimBlockedReason={claimRefusal.allowed ? undefined : claimRefusal.message}
                />
                {claim.isError && claim.variables === milestone.milestoneId ? (
                  <View className="mb-3">
                    <FinancialErrorInline error={claim.error as FinancialError} />
                  </View>
                ) : null}
              </React.Fragment>
            ))}
          </CreatorSection>
        </ListState>

        <Text
          style={{ color: tokens.color.text.muted }}
          className="text-[11px] font-semibold text-center mt-2 mb-4 leading-relaxed"
        >
          Diaspora decides when a milestone is complete. The progress figures here are its, not
          worked out on your phone.
        </Text>
      </Gutter>
    </CreatorScreen>
  );
}
