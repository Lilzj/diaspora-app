// ─────────────────────────────────────────────────────────────────────────────
// Event series (§11)
//
// §11 asks that a member can tell a *series* from an *occurrence*. This screen
// is the series: the recurrence, the organizer, the next date, every occurrence
// split into upcoming, past and cancelled, and the member's own attendance
// across the whole thing. Tapping an occurrence opens the occurrence screen,
// which is where registration lives — because you register for a date, not for
// a pattern.
//
// The recurrence sentence comes from `series.recurrence.description`, written by
// the backend that owns the semantics. §10: the client does not compose one.
//
// The dates page, so the screen is one FlashList (FARCH-004, 27 Nov 2026): the
// series is drawn above the dates as the list's header, and the dates are
// recycled as they scroll rather than every page staying mounted.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useState } from 'react';
import { useNotification } from '@/providers/notification-provider';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { Ionicons } from '@expo/vector-icons';
import { fixedColours, useTheme } from '@/design-system';
import {
  Card,
  ChipRow,
  CommunityScreen,
  CommunityStatusBadge,
  DetailRow,
  EmptyState,
  InlineRefusal,
  OccurrenceRow,
  PrimaryButton,
  SecondaryButton,
  Section,
  readableDate,
} from '@/components/community';
import { AmountDisplay } from '@/components/financial';
import { ListState } from '@/components/ListState';
import { useCancelSeries, useOccurrences, useSeries } from '@/hooks/community-life';
import { describeSeries } from '@/lib/domain/community-state';
import { trackCommunityEvent } from '@/lib/platform/community-analytics';
import { publishEventSeries } from '@/lib/api/community-life-api';
import type { EventOccurrence } from '@/types/community-advanced';

type Tab = 'upcoming' | 'past' | 'cancelled';

/** The list's rows while there is no series to list the dates of. */
const NO_DATES: EventOccurrence[] = [];

/** One date. Module-level, so the list keeps a row until its date changes. */
function renderOccurrence({ item }: ListRenderItemInfo<EventOccurrence>) {
  return (
    <View className="px-5 mb-2.5">
      <OccurrenceRow
        occurrence={item}
        onPress={() => router.push(`/community-life/occurrence/${item.occurrenceId}` as never)}
      />
    </View>
  );
}

export default function SeriesDetailScreen() {
  const { showAlert } = useNotification();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tokens } = useTheme();

  const { series, isLoading, isError, error, refetch } = useSeries(id);
  const {
    occurrences,
    upcoming,
    past,
    cancelled,
    isLoading: isLoadingOccurrences,
    isError: isOccurrencesError,
    error: occurrencesError,
    refetch: refetchOccurrences,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useOccurrences(id);
  const cancelSeries = useCancelSeries();

  const [tab, setTab] = useState<Tab>('upcoming');

  useEffect(() => {
    if (series) {
      trackCommunityEvent('community.event_series.viewed', {
        seriesId: series.seriesId,
        organizationId: series.organizationId ?? undefined,
        frequency: series.recurrence.frequency,
        occurrenceCount: series.occurrenceCount,
      });
    }
    // Keyed on the id on purpose. This is a 'viewed' event and has to fire
    // once per series rather than once per refetch — naming the object would
    // re-fire it every time the query returned a new reference and inflate the
    // very figure it exists to measure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series?.seriesId]);

  const state = describeSeries(series?.status ?? 'Draft');
  const dates = tab === 'upcoming' ? upcoming : tab === 'past' ? past : cancelled;
  const canManage = Boolean(series && series.status !== 'Cancelled' && series.status !== 'Completed');

  const [isPublishing, setIsPublishing] = useState(false);

  /**
   * Announce the series.
   *
   * A series is created as a draft, exactly as a single event is, and until now
   * nothing in the client called the route that ends that — so a member could
   * set up a weekly clinic and never be able to tell anybody about it.
   */
  const handlePublish = () => {
    if (!series) return;

    showAlert({
      type: 'question',
      title: 'Publish this series?',
      message:
        'Every occurrence becomes discoverable and people can say they are coming. You cannot put it back to a draft afterwards.',
      buttons: [
        { text: 'Not yet', style: 'cancel' },
        {
          text: 'Publish',
          onPress: async () => {
            setIsPublishing(true);
            try {
              await publishEventSeries(series.seriesId);
              await refetch();
              showAlert({
                type: 'success',
                title: 'Published',
                message: 'People can find every date now.',
              });
            } catch (err) {
              // Unanswered is not a no. The series may well have published; what
              // failed is knowing, so this says that rather than claiming it is
              // still a draft.
              console.error('Failed to publish series', err);
              showAlert({
                type: 'error',
                title: 'Not published',
                message:
                  'The series could not be published just now. Nothing is lost — open it again in a moment to check.',
              });
            } finally {
              setIsPublishing(false);
            }
          },
        },
      ],
    });
  };

  return (
    <CommunityScreen
      title={series?.title ?? 'Event series'}
      subtitle={series?.recurrence.description ?? undefined}
      load={{ isLoading, error: isError ? error : null, onRetry: refetch, onRefresh: refetch }}
      footer={
        series?.nextOccurrence ? (
          <PrimaryButton
            label={`Open the next one · ${readableDate(series.nextOccurrence.date)}`}
            icon="calendar-outline"
            onPress={() =>
              router.push(`/community-life/occurrence/${series.nextOccurrence?.occurrenceId}` as never)
            }
          />
        ) : null
      }
      list={{
        data: series ? dates : NO_DATES,
        keyExtractor: (occurrence) => occurrence.occurrenceId,
        renderItem: renderOccurrence,
        ListEmptyComponent: series ? (
          <View className="px-5">
            {/* A failed read used to fall through to "No upcoming dates". The error is
                drawn only with no dates at all: a tab may be empty while others are not. */}
            <ListState
              loading={isLoadingOccurrences}
              loadingLabel="Loading dates"
              error={
                isOccurrencesError && occurrences.length === 0
                  ? { title: 'Dates could not be loaded', message: occurrencesError?.message }
                  : null
              }
              onRetry={() => void refetchOccurrences()}
              isEmpty
              empty={{
                icon: 'calendar-outline',
                title:
                  tab === 'upcoming'
                    ? 'No upcoming dates'
                    : tab === 'past'
                      ? 'Nothing has happened yet'
                      : 'Nothing cancelled',
                message:
                  tab === 'upcoming'
                    ? 'The organiser has not scheduled any more of these.'
                    : tab === 'past'
                      ? 'This series has not run yet.'
                      : 'Every date in this series is going ahead.',
              }}
            />
          </View>
        ) : null,
        ListFooterComponent: series ? (
          <>
            {hasNextPage && tab === 'upcoming' && dates.length > 0 ? (
              <View className="px-5 mt-1 mb-3">
                {isFetchingNextPage ? (
                  <View className="py-3 items-center" accessibilityLabel="Loading more dates">
                    <ActivityIndicator size="small" color={tokens.color.primary[500]} />
                  </View>
                ) : (
                  <SecondaryButton label="Show more dates" onPress={() => void fetchNextPage()} />
                )}
              </View>
            ) : null}

            {/* Organizer controls */}
            {canManage ? (
              <View className="px-5 mt-6">
                <SecondaryButton
                  label="Edit this series"
                  icon="create-outline"
                  onPress={() =>
                    router.push(`/community-life/series/create?seriesId=${series.seriesId}` as never)
                  }
                />
                <View className="mt-3">
                  <SecondaryButton
                    label="Cancel the whole series"
                    icon="close-circle-outline"
                    disabled={cancelSeries.isPending}
                    onPress={() =>
                      showAlert({ type: 'error', title: 'Cancel the whole series?', message: 'Every upcoming date will be cancelled and everyone registered will be told. This cannot be undone.', buttons: [
                          { text: 'Keep it', style: 'cancel' },
                          {
                            text: 'Cancel series',
                            style: 'destructive',
                            onPress: () => cancelSeries.mutate({ seriesId: series.seriesId }),
                          },
                        ] })
                    }
                  />
                </View>
              </View>
            ) : null}
          </>
        ) : null,
      }}
    >
      {!series ? (
        <EmptyState
          icon="repeat-outline"
          title="Series not found"
          body="It may have been cancelled or removed."
        />
      ) : (
        <View>
          <Image
            source={{ uri: series.coverImage }}
            recyclingKey={series.coverImage}
            style={{ width: '100%', height: 180 }}
            contentFit="cover"
            accessibilityIgnoresInvertColors
          />

          <View className="px-5 pt-4">
            {/* Series marker — the thing that makes §11's distinction visible */}
            <View className="flex-row items-center mb-2">
              <View
                style={{ backgroundColor: tokens.color.neutral[100] }}
                className="flex-row items-center rounded-full px-2.5 py-1"
              >
                <Ionicons name="repeat" size={12} color={tokens.color.secondary[600]} />
                <Text
                  style={{ color: tokens.color.secondary[600] }}
                  className="text-[11px] font-bold uppercase tracking-widest ml-1"
                >
                  Repeating event
                </Text>
              </View>
              <View className="ml-2">
                <CommunityStatusBadge state={state} size="small" />
              </View>
            </View>

            <Text
              accessibilityRole="header"
              style={{ color: tokens.color.text.primary }}
              className="text-xl font-bold tracking-tight"
            >
              {series.title}
            </Text>

            {series.status === 'Draft' ? (
              <View className="bg-surface-background border border-subtle rounded-2xl p-4 mt-4">
                <Text className="text-xs font-bold text-content-strong">
                  Only you can see this
                </Text>
                <Text className="text-[11px] text-content-muted font-semibold mt-1 leading-relaxed">
                  Every date is generated and saved, and none of them are discoverable yet.
                </Text>

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Publish this series"
                  accessibilityState={{ busy: isPublishing }}
                  disabled={isPublishing}
                  onPress={handlePublish}
                  className="bg-primary-500 rounded-full py-3 items-center mt-4"
                >
                  {isPublishing ? (
                    <ActivityIndicator size="small" color={fixedColours.white} />
                  ) : (
                    <Text className="text-white text-[11px] font-bold uppercase tracking-widest">
                      Publish series
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : null}

            <View className="flex-row items-center mt-2">
              <Ionicons name="person-outline" size={13} color={tokens.color.text.placeholder} />
              <Text
                style={{ color: tokens.color.text.placeholder }}
                className="text-[11px] font-bold ml-1.5 flex-1"
                numberOfLines={1}
              >
                {series.organizerName}
              </Text>
              {series.organizerIsVerified ? (
                <Ionicons
                  name="checkmark-circle"
                  size={13}
                  color={tokens.color.info.default}
                  accessibilityLabel="Verified organiser"
                />
              ) : null}
            </View>

            <Text
              style={{ color: tokens.color.text.secondary }}
              className="text-sm font-semibold leading-relaxed mt-4"
            >
              {series.description}
            </Text>

            {/* The pattern */}
            <Section title="When it happens" style={{ marginHorizontal: -20 }}>
              <View className="px-5">
                <Card>
                  <DetailRow
                    label="Repeats"
                    icon="repeat-outline"
                    value={series.recurrence.description ?? 'On a schedule'}
                  />
                  {series.nextOccurrence ? (
                    <DetailRow
                      label="Next"
                      icon="calendar-outline"
                      value={`${readableDate(series.nextOccurrence.date)} at ${series.nextOccurrence.time}`}
                    />
                  ) : null}
                  <DetailRow
                    label="Where"
                    icon="location-outline"
                    value={`${series.location.addressLine}, ${series.location.areaName}, ${series.location.cityName}`}
                  />
                  {series.location.landmark ? (
                    <DetailRow label="Landmark" icon="flag-outline" value={series.location.landmark} />
                  ) : null}
                  <DetailRow
                    label="Cost"
                    icon="cash-outline"
                    value={
                      series.price ? (
                        <AmountDisplay
                          value={series.price}
                          size="small"
                          accessibilityPrefix="Cost per occurrence"
                        />
                      ) : (
                        'Free'
                      )
                    }
                  />
                  {series.recurrence.exceptions.length > 0 ? (
                    <DetailRow
                      label="Skipping"
                      icon="close-circle-outline"
                      value={series.recurrence.exceptions.map((date) => readableDate(date)).join(', ')}
                    />
                  ) : null}
                </Card>
              </View>
            </Section>

            {/* The member's own record across the series */}
            {series.myAttendedCount > 0 ? (
              <View className="mt-4">
                <InlineRefusal
                  icon="ribbon-outline"
                  reason={`You have been to ${series.myAttendedCount} of these.`}
                />
              </View>
            ) : null}
          </View>

          {/* Occurrences */}
          <Section
            title="All dates"
            subtitle={`${series.occurrenceCount} in total · ${series.completedCount} already happened`}
          >
            <View className="px-5 pb-2">
              <ChipRow
                accessibilityLabel="Filter dates"
                options={[
                  { value: 'upcoming' as const, label: `Upcoming (${upcoming.length})` },
                  { value: 'past' as const, label: `Past (${past.length})` },
                  { value: 'cancelled' as const, label: `Cancelled (${cancelled.length})` },
                ]}
                value={tab}
                onChange={setTab}
              />
            </View>
          </Section>
        </View>
      )}
    </CommunityScreen>
  );
}
