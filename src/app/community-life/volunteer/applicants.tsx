// ─────────────────────────────────────────────────────────────────────────────
// Volunteer organizer — the applicant queue (§21, §31)
//
// Review, approve, reject, waitlist, assign a shift, confirm hours.
//
// Every action here is refused server-side when the caller's organization
// capabilities do not permit it. The buttons are drawn from the same capability
// set — but §19 is explicit that a hidden button is a convenience and not a
// control, and the adapter answers 403 regardless of what this screen drew.
//
// The queue pages, so the screen is one FlashList (FARCH-004, 27 Nov 2026): the
// filter is drawn above the rows, and the rows are recycled as they scroll
// rather than every page staying mounted.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useState } from 'react';
import { useNotification } from '@/providers/notification-provider';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/design-system';
import {
  Card,
  ChipRow,
  CommunityScreen,
  CommunityStatusBadge,
  InlineRefusal,
  SecondaryButton,
  readableDate,
} from '@/components/community';
import { FinancialErrorInline } from '@/components/financial';
import { ListState } from '@/components/ListState';
import {
  useApplicants,
  useAssignVolunteer,
  useDecideVolunteerApplication,
  useOpportunity,
} from '@/hooks/community-life';
import { describeVolunteerApplication } from '@/lib/domain/community-state';
import { trackCommunityEvent } from '@/lib/platform/community-analytics';
import type { FinancialError } from '@/lib/transport/financial-errors';
import type { VolunteerApplicant } from '@/types/community-advanced';
import { Gutter } from '@/components/layout/gutter';

type Filter = '' | 'Pending' | 'Approved' | 'Waitlisted' | 'Rejected';

export default function ApplicantsScreen() {
  const { showAlert } = useNotification();
  const { opportunityId } = useLocalSearchParams<{ opportunityId: string }>();
  const { tokens } = useTheme();

  const { opportunity, isLoading: isLoadingOpportunity } = useOpportunity(opportunityId);
  const [filter, setFilter] = useState<Filter>('Pending');

  const {
    applicants,
    totalCount,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useApplicants(opportunityId, filter || undefined);

  const decide = useDecideVolunteerApplication(opportunityId);
  const { mutate: decideApplication, isPending: isDeciding } = decide;
  const { mutate: assignVolunteer, isPending: isAssigning } = useAssignVolunteer(opportunityId);

  const canManage = opportunity?.canManage ?? false;

  // One applicant. Stable, so the list redraws a row only when its applicant, or
  // what the row offers (the decisions, a shift, a change in flight), changes.
  const renderApplicant = useCallback(
    ({ item: applicant }: ListRenderItemInfo<VolunteerApplicant>) => (
      <Gutter className="mb-3">
        <Card
          accessibilityLabel={`${applicant.displayName}, applied ${readableDate(applicant.submittedAt)}. ${describeVolunteerApplication(applicant.status).label}.`}
        >
          <View className="flex-row items-start">
            <View
              style={{ backgroundColor: tokens.color.surface.elevated }}
              className="w-10 h-10 rounded-full items-center justify-center"
            >
              <Icon name="person-outline" size="xs" tone="muted" />
            </View>

            <View className="flex-1 ml-3">
              <View className="flex-row items-center">
                <Text
                  style={{ color: tokens.color.text.primary }}
                  className="text-sm font-bold tracking-tight flex-1"
                  numberOfLines={1}
                >
                  {applicant.displayName}
                </Text>
                {applicant.isVerified ? (
                  <Icon name="checkmark-circle" size="xs" tone="info" accessibilityLabel="Verified member" />
                ) : null}
              </View>

              <Text
                style={{ color: tokens.color.text.placeholder }}
                className="text-[11px] font-bold mt-0.5"
              >
                Applied {readableDate(applicant.submittedAt)}
              </Text>

              {applicant.skills.length > 0 ? (
                <View className="flex-row flex-wrap mt-1.5">
                  {applicant.skills.map((skill) => (
                    <View
                      key={skill}
                      className="rounded-full px-2 py-0.5 mr-1.5 mb-1 bg-surface-muted"
                    >
                      {/* A skill is a label: neutral, on the scheme's muted surface (OD-3). */}
                      <Text
                        style={{ color: tokens.color.text.secondary }}
                        className="text-[11px] font-bold"
                      >
                        {skill}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {Object.entries(applicant.answers).map(([key, value]) =>
                value ? (
                  <Text
                    key={key}
                    style={{ color: tokens.color.text.secondary }}
                    className="text-[11px] font-semibold mt-1.5 leading-relaxed"
                  >
                    {value}
                  </Text>
                ) : null
              )}

              <View className="mt-2">
                <CommunityStatusBadge
                  state={describeVolunteerApplication(applicant.status)}
                  size="small"
                />
              </View>
            </View>
          </View>

          {/* Decisions, all outline: the queue draws them on every applicant (VI-060). */}
          {applicant.status === 'Pending' || applicant.status === 'Waitlisted' ? (
            <View className="flex-row mt-3" style={{ gap: 8 }}>
              <View className="flex-1">
                <SecondaryButton
                  label="Approve"
                  icon="checkmark"
                  busy={isDeciding}
                  onPress={() => {
                    trackCommunityEvent('community.volunteer_application.decided', {
                      opportunityId: opportunityId as string,
                      result: 'approve',
                    });
                    decideApplication({
                      applicationId: applicant.applicationId,
                      decision: 'approve',
                    });
                  }}
                />
              </View>
              {applicant.status === 'Pending' ? (
                <View className="flex-1">
                  <SecondaryButton
                    label="Waitlist"
                    disabled={isDeciding}
                    onPress={() => {
                      trackCommunityEvent('community.volunteer_application.decided', {
                        opportunityId: opportunityId as string,
                        result: 'waitlist',
                      });
                      decideApplication({
                        applicationId: applicant.applicationId,
                        decision: 'waitlist',
                      });
                    }}
                  />
                </View>
              ) : null}
              <View className="flex-1">
                <SecondaryButton
                  label="Decline"
                  disabled={isDeciding}
                  onPress={() =>
                    showAlert({ type: 'success', title: `Decline ${applicant.displayName}?`, message: 'They will be told this application was not successful.', buttons: [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Decline',
                          style: 'destructive',
                          onPress: () => {
                            trackCommunityEvent('community.volunteer_application.decided', {
                              opportunityId: opportunityId as string,
                              result: 'reject',
                            });
                            decideApplication({
                              applicationId: applicant.applicationId,
                              decision: 'reject',
                            });
                          },
                        },
                      ] })
                  }
                />
              </View>
            </View>
          ) : null}

          {/* Assignment, once approved */}
          {applicant.status === 'Approved' ? (
            <View className="mt-3">
              <SecondaryButton
                label="Put them on a shift"
                icon="clipboard-outline"
                disabled={isAssigning}
                onPress={() => {
                  const shift = opportunity?.shifts.find((candidate) => !candidate.isFull);
                  if (!shift) {
                    showAlert({ type: 'info', title: 'Every shift is full', message: 'Add a shift or free up a place before assigning anyone else.' });
                    return;
                  }
                  assignVolunteer({
                    applicationId: applicant.applicationId,
                    shiftId: shift.shiftId,
                  });
                }}
              />
            </View>
          ) : null}
        </Card>
      </Gutter>
    ),
    [
      tokens,
      opportunityId,
      opportunity,
      isDeciding,
      decideApplication,
      isAssigning,
      assignVolunteer,
      showAlert,
    ]
  );

  return (
    <CommunityScreen
      title="Applicants"
      subtitle={opportunity?.title}
      load={{
        isLoading: isLoading || isLoadingOpportunity,
        error: isError ? error : null,
        onRetry: refetch,
        onRefresh: refetch,
      }}
      list={
        canManage
          ? {
              data: applicants,
              keyExtractor: (applicant) => applicant.applicationId,
              renderItem: renderApplicant,
              // The shell draws the list's loading and error; the list says when it is empty.
              ListEmptyComponent: (
                <Gutter>
                  <ListState
                    isEmpty
                    empty={{
                      icon: 'people-outline',
                      title: filter === 'Pending' ? 'Nothing to review' : 'Nobody here',
                      message:
                        filter === 'Pending'
                          ? 'Every application has been decided.'
                          : 'No applicant is in this state.',
                    }}
                  />
                </Gutter>
              ),
              ListFooterComponent: (
                <Gutter>
                  {hasNextPage && applicants.length > 0 ? (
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
                </Gutter>
              ),
            }
          : undefined
      }
    >
      {!canManage ? (
        <Gutter className="pt-5">
          <InlineRefusal
            icon="lock-closed-outline"
            reason="You do not have permission to review applicants for this opportunity. If you think that is wrong, ask an administrator of the organisation."
          />
        </Gutter>
      ) : (
        <>
          <Gutter className="pt-4 pb-3">
            <ChipRow
              accessibilityLabel="Filter applicants"
              options={[
                { value: 'Pending' as const, label: 'To review' },
                { value: 'Approved' as const, label: 'Approved' },
                { value: 'Waitlisted' as const, label: 'Waitlist' },
                { value: 'Rejected' as const, label: 'Declined' },
                { value: '' as const, label: 'Everyone' },
              ]}
              value={filter}
              onChange={setFilter}
            />
            {totalCount !== null ? (
              <Text
                style={{ color: tokens.color.text.placeholder }}
                className="text-[11px] font-bold mt-1"
              >
                {totalCount} {totalCount === 1 ? 'applicant' : 'applicants'}
              </Text>
            ) : null}
          </Gutter>

          {decide.isError ? (
            <Gutter className="mb-3">
              <FinancialErrorInline error={decide.error as FinancialError} />
            </Gutter>
          ) : null}
        </>
      )}
    </CommunityScreen>
  );
}
