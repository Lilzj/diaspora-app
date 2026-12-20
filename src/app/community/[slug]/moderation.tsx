// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Community moderation queue (Frontend Phase 13, §34, §62)
//
// The screen §34 asks for, built with the constraint §34 and §62 both impose:
//
//     MODERATION AUTHORIZATION IS NOT IMPLEMENTED IN THE FRONTEND.
//
// Concretely, on this screen:
//
//   The queue query does not run without `canViewModerationQueue` — a boolean the
//   **server** put in the capability set. Not a role check; `lib/community/access.ts`
//   has no function that turns a role into a permission.
//
//   Each decision button requires `canReviewReports`, separately, because viewing a
//   queue and acting on it are different permissions and a real deployment will
//   eventually grant one without the other.
//
//   The decision is sent as a *request*. The server applies it and may refuse —
//   `POST /communities/{idOrSlug}/reports/{reportId}/decision` re-reads the same
//   capability set, so the client is not the thing enforcing it.
//
// ── What the real queue serves (21 Oct 2026) ─────────────────────────────────
//
//   Four statuses — Open, Escalated, Actioned, Dismissed. There is no stored
//   "under review" state, so that tab could only ever be empty and is gone.
//   Three decisions — dismiss, remove, escalate. The platform refuses "warn"
//   because no warning can be delivered yet, so there is no Warn button.
//   Only an Open report can be decided; an escalated one is the platform's.
//
//   A caller without the capability sees **nothing**: no locked queue, no greyed
//   button, no count. §34's reasoning is that a disabled moderation control tells
//   somebody they are nearly a moderator and leaks the shape of a community's
//   governance to anyone who opens the screen.
//
// ── One thing that is a property of the type, not of this screen ─────────────
//
// `CommunityReport` carries `reporterCount` and **no reporter identity**. A queue
// that named the reporter would put the person who reported harassment in front of
// somebody who can see who reported them. There is no field for it, so no future
// change to this screen can reveal one.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { ScrollEndFlashList } from '@/components/ScrollEndNavigationMenu';
import { ListState } from '@/components/ListState';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/design-system';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import type {
  CommunityModerationDecision,
  CommunityReport,
  CommunityReportStatus,
} from '@/types/community-directory';
import type { FinancialError } from '@/lib/transport/financial-errors';
import {
  useCommunity,
  useCommunityCapabilities,
  useCommunityReports,
  useModerationDecision,
} from '@/hooks/communities';
import { canPerform } from '@/lib/community/access';
import { trackCommunityEvent } from '@/lib/community/analytics';
import { capabilityCheck } from '@/lib/community/capability-check';
import { useBottomInset } from '@/components/layout/bottom-inset';
import {
  CommunityReportCard,
  CommunityUnavailablePanel,
} from '@/components/community-directory';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Icon, type IconName } from '@/components/Icon';
import { BleedScrollView, Gutter, useScreenGutter } from '@/components/layout/gutter';

const STATUS_TABS: (CommunityReportStatus | 'All')[] = [
  'Open',
  'Escalated',
  'Actioned',
  'Dismissed',
  'All',
];

const DECISIONS: { value: CommunityModerationDecision; label: string; icon: IconName }[] =
  [
    { value: 'dismiss', label: 'Dismiss', icon: 'close-outline' },
    { value: 'remove-content', label: 'Remove', icon: 'trash-outline' },
    { value: 'escalate', label: 'Escalate', icon: 'arrow-up-outline' },
  ];

/** Stable, so a queue with no rows to draw is the same empty list on every render. */
const NO_REPORTS: CommunityReport[] = [];

export default function CommunityModerationScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();

  const { tokens } = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();

  const [status, setStatus] = useState<CommunityReportStatus | 'All'>('Open');
  const [deciding, setDeciding] = useState<string | null>(null);

  const community = useCommunity(slug);
  const capabilities = useCommunityCapabilities(community.data?.id);
  const reports = useCommunityReports(
    community.data?.id,
    status === 'All' ? undefined : status
  );
  // `mutate` keeps its identity where the mutation's result object does not, and
  // the row renderer below depends on what it calls (FARCH-004).
  const {
    mutate: decide,
    isPending: isDeciding,
    error: decideFailure,
  } = useModerationDecision(community.data?.id);

  const canDecide = canPerform('review-reports', capabilities.data);
  const decideError = (decideFailure as FinancialError | null) ?? null;

  React.useEffect(() => {
    if (community.data && reports.unavailable === null) {
      trackCommunityEvent('community.moderation_queue.viewed', {
        communityId: community.data.id,
      });
    }
  }, [community.data, reports.unavailable]);

  // Stable, so the list redraws a report's row only when the report, or what may
  // be decided on it, changes (FARCH-004). The decision in flight is held by
  // report, so a recycled row never shows another report's as busy.
  const renderReport = useCallback(
    ({ item: report }: ListRenderItemInfo<CommunityReport>) => (
      <CommunityReportCard
        report={report}
        actions={
          // A second, separate capability. Viewing a queue and deciding on
          // it are different permissions, and a deployment will grant one
          // without the other.
          // Open only: an escalated report is the platform's to decide now.
          canDecide && report.status === 'Open' ? (
            <View className="flex-row flex-wrap -mx-0.5">
              {DECISIONS.map((decision) => {
                const busy = deciding === `${report.id}:${decision.value}`;

                return (
                  <View key={decision.value} className="px-0.5 mb-1">
                    <TouchableOpacity
                      accessible
                      accessibilityRole="button"
                      accessibilityLabel={`${decision.label} this report`}
                      accessibilityState={{ busy, disabled: busy }}
                      disabled={busy || isDeciding}
                      onPress={() => {
                        setDeciding(`${report.id}:${decision.value}`);
                        decide(
                          { reportId: report.id, decision: decision.value },
                          { onSettled: () => setDeciding(null) }
                        );
                      }}
                      activeOpacity={0.8}
                      style={{
                        backgroundColor: tokens.color.surface.card,
                        borderColor: tokens.color.border.default,
                        opacity: busy ? 0.6 : 1,
                      }}
                      className="flex-row items-center rounded-full border px-2.5 py-1.5"
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={tokens.color.text.secondary} />
                      ) : (
                        <Icon name={decision.icon} size="xs" tone="secondary" />
                      )}
                      <Text
                        style={{ color: tokens.color.text.primary }}
                        className="text-[11px] font-bold ml-1"
                      >
                        {decision.label}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          ) : null
        }
      />
    ),
    [canDecide, decide, deciding, isDeciding, tokens]
  );

  // The rows, once the queue has been read and holds some.
  const reportRows = reports.isLoading || reports.isError ? NO_REPORTS : (reports.data ?? NO_REPORTS);

  // Capability unknown yet: a spinner, not a refusal and not an empty queue
  // (held-reads audit, 20 Dec 2026). The capability read waits for the
  // community's id, and `reports.unavailable` counted that wait, and a read that
  // failed, as forbidden, so a moderator read "Not available to you" on every
  // visit until the community had been read. A queue switched off for the
  // deployment waits on no read, and says so below.
  const check = capabilityCheck(community, capabilities);
  const panel =
    reports.unavailable === 'feature-disabled'
      ? null
      : check !== 'answered'
        ? check
        : reports.unavailable === 'forbidden'
          ? 'forbidden'
          : null;

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ backgroundColor: tokens.color.surface.background }} className="flex-1">
      <ScreenHeader title="Reports" subtitle={community.data?.name} />

      {panel ? (
        // §34, when refused: nothing at all. Not a locked queue.
        <Gutter>
          <CommunityUnavailablePanel
            reason={panel}
            subject={panel === 'loading' ? 'this queue' : 'reports'}
            detail={panel === 'error' ? 'We could not check whether you can see this community’s reports.' : null}
            onAction={
              panel === 'error'
                ? () => void (community.isError ? community.refetch() : capabilities.refetch())
                : panel === 'not-found'
                  ? () => router.replace('/community')
                  : undefined
            }
          />
        </Gutter>
      ) : reports.unavailable === 'feature-disabled' ? (
        // Switched off for this deployment. Never fall through to "empty": that
        // would tell a moderator their queue was clear when it was never read.
        <Gutter>
          <CommunityUnavailablePanel reason="feature-disabled" subject="the moderation queue" />
        </Gutter>
      ) : (
        <ScrollEndFlashList
          // The queue pages, so it recycles its rows rather than keeping every page
          // mounted (FARCH-004, 27 Nov 2026). The status tabs are its header.
          data={reportRows}
          keyExtractor={(report) => report.id}
          renderItem={renderReport}
          contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: gutter, paddingBottom: bottomInset }}
          ListHeaderComponent={
            // Status tabs
            <BleedScrollView
              className="mb-4"
              accessibilityRole="tablist"
            >
              {STATUS_TABS.map((tab) => (
                <Chip
                  key={tab}
                  label={tab}
                  size="sm"
                  accessibilityRole="tab"
                  accessibilityLabel={`Show ${tab === 'All' ? 'all reports' : `${tab} reports`}`}
                  selected={status === tab}
                  onPress={() => setStatus(tab)}
                  className="mr-2"
                />
              ))}
            </BleedScrollView>
          }
          ListEmptyComponent={
            // In place of the rows, as they were: the community's own panels, in
            // the shared order of loading, then a failed read, then empty.
            <ListState
              loading={reports.isLoading}
              skeleton={<CommunityUnavailablePanel reason="loading" subject="reports" />}
              error={
                reports.isError ? (
                  <CommunityUnavailablePanel
                    reason="error"
                    subject="reports"
                    onAction={() => void reports.refetch()}
                  />
                ) : null
              }
            >
              <CommunityUnavailablePanel
                reason="empty"
                subject={status === 'All' ? 'reports' : `${status} reports`}
              />
            </ListState>
          }
          ListFooterComponent={
            <>
              {reports.hasMore ? (
                <Button
                  label="Show more reports"
                  variant="ghost"
                  size="sm"
                  isLoading={reports.isLoadingMore}
                  onPress={reports.loadMore}
                  className="mt-1"
                />
              ) : null}

              {decideError ? (
                <Text
                  accessibilityRole="alert"
                  style={{ color: tokens.color.error.default }}
                  className="text-[11px] font-bold mt-2"
                >
                  {decideError.isIndeterminate
                    ? // Unanswered is not no: the decision may have been applied. The
                      // queue is refetched either way, so what it shows is the truth.
                      'We could not confirm that decision. It may have been applied — the queue has been refreshed to show where each report stands.'
                    : decideError.code?.startsWith('community.')
                      ? decideError.message
                      : 'That decision was not applied. The report is unchanged.'}
                </Text>
              ) : null}
            </>
          }
        />
      )}
    </SafeAreaView>
  );
}
