// ─────────────────────────────────────────────────────────────────────────────
// One occurrence (§11)
//
// The counterpart to the series screen: a single date, with the things that are
// properties of a date rather than of a pattern — availability, registration,
// attendance, a reminder, a cancellation.
//
// Every capacity decision is the server's. `occurrence.isFull` arrives decided,
// registering may legitimately answer `Waitlisted` rather than `Registered`, and
// this screen renders whichever came back rather than predicting it. §51's
// "Event full" and "Already registered" are both real states here.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo } from 'react';
import { useNotification } from '@/providers/notification-provider';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Card,
  CommunityScreen,
  CommunityStatusPanel,
  DetailRow,
  EmptyState,
  EventEntryPayment,
  EventOrganiserUnchecked,
  InlineRefusal,
  PrimaryButton,
  SecondaryButton,
  Section,
  readableDate,
} from '@/components/community';
import { notCancelled } from '@/components/community/not-cancelled';
import { pinnedFooter } from '@/components/community/pinned-footer';
import { FinancialErrorInline } from '@/components/financial';
import { entryCostWords } from '@/lib/community/entry-cost';
import {
  useCancelRegistration,
  useCommunityAccess,
  useEventOrganiser,
  useMyRegistrations,
  useOccurrence,
  useRegisterForEvent,
  useSeries,
  useUpdateOccurrence,
} from '@/hooks/community-life';
import {
  canCancelRegistration,
  canRegister,
  describeOccurrence,
  describeRegistration,
} from '@/lib/domain/community-state';
import { checkCommunityAccess, CommunityCapabilities } from '@/lib/domain/community-access';
import { trackCommunityEvent } from '@/lib/platform/community-analytics';
import { useAuthStore } from '@/store/auth';
import type { FinancialError } from '@/lib/transport/financial-errors';
import { ListGroup, ListRow } from '@/components/ListRow';
import { StatusPill } from '@/components/StatusPill';
import { Gutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';
import { timeWords } from '@/lib/domain/date-words';

export default function OccurrenceScreen() {
  const { showAlert } = useNotification();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accountState = useAuthStore((state) => state.user?.accountState);
  const access = useCommunityAccess();

  const { occurrence, isLoading, isError, error, refetch } = useOccurrence(id);
  const { series, isUnanswered: isSeriesUnanswered, refetch: refetchSeries } = useSeries(occurrence?.seriesId);
  // A date names its series, and only the series says who organises it.
  const organiser = useEventOrganiser(series);
  const isOrganiserUnknown = organiser.isUnanswered || (isAuthenticated && isSeriesUnanswered);
  const { data: registrations } = useMyRegistrations();
  const register = useRegisterForEvent();
  const cancelRegistration = useCancelRegistration();
  const updateOccurrence = useUpdateOccurrence();

  useEffect(() => {
    if (occurrence) {
      trackCommunityEvent('community.occurrence.viewed', {
        occurrenceId: occurrence.occurrenceId,
        seriesId: occurrence.seriesId,
        status: occurrence.status,
      });
    }
    // Keyed on the id on purpose. This is a 'viewed' event and has to fire
    // once per occurrence rather than once per refetch — naming the object would
    // re-fire it every time the query returned a new reference and inflate the
    // very figure it exists to measure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [occurrence?.occurrenceId]);

  /**
   * The caller's registration for this date.
   *
   * Read from the registrations list rather than from `occurrence.myRegistration`
   * where both exist, because the list is the record that survives a
   * cancellation — the occurrence's copy is a projection.
   */
  const registration = useMemo(
    () => registrations.find((r) => r.occurrenceId === id && r.status !== 'Cancelled') ?? null,
    [registrations, id]
  );

  const registrationStatus = registration?.status ?? occurrence?.myRegistration ?? 'NotRegistered';
  const occurrenceState = describeOccurrence(occurrence?.status ?? 'Scheduled');
  const registrationState = describeRegistration(registrationStatus);

  const refusal = checkCommunityAccess(
    CommunityCapabilities.RegisterEvent,
    accountState,
    isAuthenticated
  );

  const isCancelled = occurrence?.status === 'Cancelled';
  const isPast = occurrence?.status === 'Completed';
  const cost = occurrence?.isFree === undefined ? series : occurrence;
  const isStillToCome = occurrence !== null && new Date(occurrence.startsAt) > new Date();
  const showRegister = !isCancelled && !isPast && canRegister(registrationStatus);
  const showCancelRegistration = !isCancelled && canCancelRegistration(registrationStatus);
  // Said where the button would be.
  const whyNoRegister = showRegister ? (occurrence?.cannotRsvpReason ?? null) : null;

  return (
    <CommunityScreen
      title={occurrence ? readableDate(occurrence.date) : 'Event date'}
      subtitle={occurrence?.title}
      load={{ isLoading, error: isError ? error : null, onRetry: refetch, onRefresh: refetch }}
      footer={
        occurrence && !isPast
          ? pinnedFooter(
              register.isError && !whyNoRegister ? (
                <View className="mb-3">
                  <FinancialErrorInline error={register.error as FinancialError} />
                </View>
              ) : null,
              isCancelled ? (
                <InlineRefusal
                  icon="close-circle-outline"
                  reason={occurrence.cancellationReason ?? 'This date has been cancelled.'}
                />
              ) : whyNoRegister ? (
                <InlineRefusal reason={whyNoRegister} />
              ) : showRegister ? (
                <PrimaryButton
                  label={occurrence.isFull ? 'Join the waiting list' : 'Register for this date'}
                  icon={occurrence.isFull ? 'list-outline' : 'checkmark-circle-outline'}
                  busy={register.isPending}
                  disabled={register.isPending || !refusal.allowed}
                  accessibilityHint={
                    refusal.allowed
                      ? occurrence.isFull
                        ? 'This date is full — you will be told if a place opens up'
                        : 'Holds you a place'
                      : refusal.message
                  }
                  onPress={() => {
                    trackCommunityEvent('community.event.registered', {
                      occurrenceId: occurrence.occurrenceId,
                      seriesId: occurrence.seriesId,
                    });
                    register.mutate({ occurrenceId: occurrence.occurrenceId });
                  }}
                />
              ) : showCancelRegistration && registration ? (
                <SecondaryButton
                  label={
                    registrationStatus === 'Waitlisted'
                      ? 'Leave the waiting list'
                      : 'Cancel my registration'
                  }
                  icon="close-outline"
                  disabled={cancelRegistration.isPending}
                  onPress={() => {
                    trackCommunityEvent('community.event.registration.cancelled', {
                      occurrenceId: occurrence.occurrenceId,
                      seriesId: occurrence.seriesId,
                    });
                    cancelRegistration.mutate(registration.registrationId);
                  }}
                />
              ) : null
            )
          : null
      }
    >
      {!occurrence ? (
        <EmptyState
          icon="calendar-outline"
          title="Date not found"
          body="This occurrence may have been removed from the series."
        />
      ) : (
        <>
          <Gutter className="pt-4">
            {/* Occurrence marker — the counterpart to the series badge. What kind of event it is: a fact. */}
            <StatusPill tone="neutral" icon="calendar" label="One date" className="mb-3" />

            <CommunityStatusPanel
              state={occurrenceState}
              extra={
                isCancelled
                  ? (occurrence.cancellationReason ?? undefined)
                  : occurrence.originalDate
                    ? `This was originally ${readableDate(occurrence.originalDate)}.`
                    : occurrence.originalTime
                      ? `This was originally at ${timeWords(occurrence.originalTime)}.`
                      : undefined
              }
            />

            {/* The member's own registration */}
            {registrationStatus !== 'NotRegistered' ? (
              <View className="mt-3">
                <CommunityStatusPanel
                  state={registrationState}
                  extra={
                    registration?.waitlistPosition
                      ? `You are number ${registration.waitlistPosition} on the list.`
                      : undefined
                  }
                />
              </View>
            ) : null}
          </Gutter>

          <Section title="Details">
            <Gutter>
              <Card>
                <DetailRow label="Date" icon="calendar-outline" value={readableDate(occurrence.date)} />
                <DetailRow
                  label="Time"
                  icon="time-outline"
                  value={`${timeWords(occurrence.time)} – ${timeWords(occurrence.endTime)} (${occurrence.timezone})`}
                />
                <DetailRow
                  label="Where"
                  icon="location-outline"
                  value={[occurrence.location.addressLine, occurrence.location.areaName, occurrence.location.cityName].filter(Boolean).join(', ')}
                />
                <DetailRow
                  label="Places"
                  icon="people-outline"
                  value={
                    occurrence.capacity
                      ? occurrence.isFull
                        ? `Full — ${occurrence.registeredCount} of ${occurrence.capacity}`
                        : `${occurrence.registeredCount} of ${occurrence.capacity} taken`
                      : `${occurrence.registeredCount} registered`
                  }
                />
                {/* A date can cost something else than its series. An older server says it of the series alone. */}
                {cost ? (
                  <DetailRow label="Cost" icon="cash-outline" value={entryCostWords(cost)} />
                ) : null}
              </Card>
            </Gutter>
          </Section>

          {occurrence.isFull && showRegister && !whyNoRegister ? (
            <Gutter className="mt-3">
              <InlineRefusal
                icon="list-outline"
                reason="Every place for this date is taken. You can join the waiting list and Diaspora will tell you if one opens up."
              />
            </Gutter>
          ) : null}

          {/* Who organises it is known once the series is. Nobody pays themself. On a date that is over or
              called off, whoever paid still finds their payment here. */}
          {series && cost && !isOrganiserUnknown && !organiser.canManage ? (
            <Gutter>
              <EventEntryPayment
                eventId={occurrence.occurrenceId}
                title={occurrence.title}
                price={cost.entryPrice}
                currency={cost.entryCurrency}
                payeeName={series.organizerName || 'the organiser'}
                details={[{ label: 'Date', value: readableDate(occurrence.date) }]}
                isWaiting={registrationStatus === 'Waitlisted'}
              />
            </Gutter>
          ) : null}

          {/* Back to the pattern this date belongs to */}
          {series ? (
            <Section title="Part of a series">
              <Gutter>
                <ListGroup>
                  <ListRow
                    icon="repeat"
                    title={series.title}
                    subtitle={`${series.recurrence.description ?? 'Repeats'} · ${series.occurrenceCount} ${countNoun(series.occurrenceCount, 'date')}`}
                    accessibilityLabel={
                      `${series.title}. ${series.recurrence.description ?? 'Repeating event'}. ` +
                      `${series.occurrenceCount} ${countNoun(series.occurrenceCount, 'date')}.`
                    }
                    accessibilityHint="Opens the whole series"
                    onPress={() => router.push(`/community-life/series/${series.seriesId}` as never)}
                  />
                </ListGroup>
              </Gutter>
            </Section>
          ) : null}

          <Gutter>
            {/* Attendees and organizer controls */}
            {isOrganiserUnknown ? (
              <EventOrganiserUnchecked
                className="mt-6"
                onRetry={() => (series ? organiser.checkAgain() : void refetchSeries())}
              />
            ) : null}
            {organiser.canManage ? (
              <View className="mt-6">
                {isStillToCome && !isCancelled ? (
                  <View className="mb-3">
                    <SecondaryButton
                      label="Edit this date"
                      icon="create-outline"
                      onPress={() =>
                        router.push(`/community-life/occurrence/edit/${occurrence.occurrenceId}` as never)
                      }
                    />
                  </View>
                ) : null}
                <SecondaryButton
                  label="Manage attendees"
                  icon="people-outline"
                  onPress={() =>
                    router.push(
                      `/community-life/attendees?occurrenceId=${occurrence.occurrenceId}` as never
                    )
                  }
                />
                {!isCancelled && !isPast ? (
                  <View className="mt-3">
                    <SecondaryButton
                      label="Cancel just this date"
                      icon="close-circle-outline"
                      disabled={updateOccurrence.isPending}
                      onPress={() =>
                        showAlert({ type: 'warning', title: 'Cancel this date?', message: 'Only this occurrence is cancelled. The rest of the series carries on, and everyone registered for this date is told.', buttons: [
                            { text: 'Keep it', style: 'cancel' },
                            {
                              text: 'Cancel this date',
                              style: 'destructive',
                              onPress: async () => {
                                try {
                                  await updateOccurrence.mutateAsync({
                                    occurrenceId: occurrence.occurrenceId,
                                    request: {
                                      status: 'Cancelled',
                                      reason: 'The organiser cancelled this date.',
                                    },
                                  });
                                } catch (cause) {
                                  showAlert(notCancelled('date', cause));
                                }
                              },
                            },
                          ] })
                      }
                    />
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Reminders come from B13. This phase adds no delivery. */}
            {!isCancelled && !isPast && registrationStatus === 'Registered' ? (
              <View className="mt-4">
                <InlineRefusal
                  icon="notifications-outline"
                  reason="Diaspora will remind you before this starts, through your usual notifications. You can change how you are reminded in Settings."
                />
              </View>
            ) : null}
          </Gutter>
        </>
      )}
    </CommunityScreen>
  );
}
