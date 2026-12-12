// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — The community content route (Frontend Phase 13, §17–§24,
// §53)
//
// §53's eight per-community deep links — `/community/nigerian/guides`,
// `/community/nigerian/jobs` and so on — are one screen parameterised by domain,
// not eight screens.
//
// The alternative was eight route files of forty lines each, and the reason not to
// is not brevity: eight copies drift. One would forget the scope note, one would
// forget the offline banner, one would render its own empty state, and a reviewer
// checking that "every scoped list says how the scope was applied" would have to
// check eight files and would be wrong about at least one.
//
// The route files under `app/community/[slug]/` are therefore three lines each and
// contain no logic. What they contribute is the URL, which is the thing §53 is
// actually about.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useTheme } from '@/design-system';
import type { CommunityContentDomain } from '@/lib/api/community-directory-api';
import { useCommunity, useCommunityContext } from '@/hooks/communities';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { trackCommunityEvent } from '@/lib/community/analytics';
import { CommunityContentSection, DOMAIN_LABELS } from './CommunityContentSection';
import { CommunityFilterBar } from './CommunitySelector';
import { CommunityOfflineBanner, CommunityUnavailablePanel } from './CommunityStatePanels';
import { communityOriginLabel } from './CommunityIdentity';
import { MultiCommunityGapNotice } from './MultiCommunityGapNotice';
import { Gutter } from '@/components/layout/gutter';

/** Which §63 event each domain emits when its list is opened. */
const DOMAIN_EVENTS: Record<CommunityContentDomain, Parameters<typeof trackCommunityEvent>[0]> = {
  guide: 'community.guide.viewed',
  job: 'community.job.viewed',
  marketplace: 'community.marketplace.viewed',
  housing: 'community.housing.viewed',
  event: 'community.event.viewed',
  provider: 'community.provider.viewed',
  organization: 'community.organization.viewed',
  update: 'community.update.viewed',
};

export function CommunityContentScreen({ domain }: { domain: CommunityContentDomain }) {
  const { tokens } = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const isOnline = useConnectivityStore((s) => s.isOnline);

  const community = useCommunity(slug);
  const context = useCommunityContext();

  const labels = DOMAIN_LABELS[domain];

  React.useEffect(() => {
    if (!community.data) return;
    trackCommunityEvent(DOMAIN_EVENTS[domain], {
      communityId: community.data.id,
      contentDomain: domain,
    });
  }, [community.data, domain]);

  const canProject = Boolean(community.data?.origin.countryCode);

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ backgroundColor: tokens.color.surface.background }} className="flex-1">
      <ScreenHeader
        title={labels.title}
        subtitle={community.data ? `${community.data.name} · ${communityOriginLabel(community.data)}` : undefined}
      />

      {/* §15's one filter model, on every scoped list. */}
      <CommunityFilterBar compact />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 48, paddingTop: 8 }}
        // The filter bar carries a search field; without this the first tap on
        // a result is spent dismissing the keyboard.
        keyboardShouldPersistTaps="handled"
      >
        {!isOnline ? (
          <Gutter className="mb-3">
            <CommunityOfflineBanner savedAt={context.hydratedFrom} />
          </Gutter>
        ) : null}

        {/* The panels and the list share the screen's gutter; the section draws no edge of its own. */}
        <Gutter>
          {community.isLoading ? (
            <CommunityUnavailablePanel reason="loading" subject={labels.subject} />
          ) : community.unavailable ? (
            <CommunityUnavailablePanel
              reason={community.unavailable}
              subject={labels.subject}
              detail={community.data?.statusReason}
              gapKey="communityProfile"
              onAction={
                community.unavailable === 'not-found'
                  ? () => router.replace('/community')
                  : () => void community.refetch()
              }
            />
          ) : !canProject ? (
            <MultiCommunityGapNotice
              gapKey="communityScopedContent"
              detail={`${community.data?.name} covers more than one country, and ${labels.subject} can only be matched to a community by the country each person or business came from. Until content can say which community it is for, this list cannot be assembled.`}
            />
          ) : (
            <CommunityContentSection domain={domain} hideHeading />
          )}
        </Gutter>
      </ScrollView>
    </SafeAreaView>
  );
}
