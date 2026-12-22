// ─────────────────────────────────────────────────────────────────────────────
// Edit a repeating event
//
// **Added 22 Dec 2026.** "Edit this series" opened the form for a new one with nothing filled in, and
// saving made a second series beside the first. This form reads the series untranslated, as
// `event/edit/[id].tsx` reads a one-off event, and sends only what changed: see
// `lib/api/event-series-edit.ts`.
//
// **The time can be changed here, and not on a one-off event's form.** An event is kept as two
// instants, which the phone would have to work out, and this app once stored some three hours out.
// A series is kept as a clock time, a length and a time zone, and the server works out the instants.
// The zone is shown and stays as it is.
//
// **How often it repeats cannot be changed here.** The server matches the dates it has to the new
// pattern by their number. Eight weeks into a weekly series, "every two weeks" moved the next date
// from 29 December to 2 March with the people going to it, and "twice a week" moved it into the past
// (seen on a temporary database, 22 Dec 2026).
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { TownPicker } from '@/components/forms/TownPicker';
import { Input } from '@/components/Input';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Gutter } from '@/components/layout/gutter';
import { ScreenHeader } from '@/components/ScreenHeader';
import { palettes } from '@/design-system/tokens';
import { useEventOrganiser, useUpdateSeries } from '@/hooks/community-life';
import { editErrorMessage, MAX_SUMMARY } from '@/lib/api/community-life-api';
import {
  communityProgrammeKeys,
  fetchSeriesWire,
  type SeriesWire,
} from '@/lib/api/community-programme-api';
import {
  seriesEditFormFrom,
  seriesEditMissing,
  seriesEditProblem,
  seriesEditQuestion,
  seriesEndNote,
  toSeriesChanges,
  type SeriesEditForm,
} from '@/lib/api/event-series-edit';
import { backOr } from '@/lib/platform/navigation';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useNotification, type AlertOptions } from '@/providers/notification-provider';

/** States in which the server refuses every change. */
const LOCKED: Record<string, string> = {
  Completed: 'This series has finished, so it cannot be changed.',
  Cancelled: 'This series was called off, so it cannot be changed.',
};

export default function EditSeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { showAlert } = useNotification();

  // Its own key, never shared with the page: a change has to start from what the server holds now.
  const query = useQuery({
    queryKey: communityProgrammeKeys.editSeries(id),
    queryFn: () => fetchSeriesWire(id),
    enabled: Boolean(id),
    staleTime: 0,
    gcTime: 0,
  });
  const organiser = useEventOrganiser(query.data);
  const [openings, setOpenings] = useState(0);

  const openAgain = async () => {
    const { isError } = await query.refetch();
    if (isError) {
      showAlert({
        type: 'error',
        title: 'Could not open it again',
        message: 'Check your connection and try again. What you typed is still here.',
      });
      return;
    }
    setOpenings((count) => count + 1);
  };

  if (query.isLoading || organiser.isLoading) {
    return (
      <Frame id={id}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={palettes.primary[500]} />
        </View>
      </Frame>
    );
  }

  const wire = query.data;

  if (!wire) {
    const isGone = query.error instanceof FinancialError && query.error.httpStatus === 404;
    return (
      <Frame id={id}>
        <EmptyState
          layout="screen"
          alert={!isGone}
          icon={isGone ? 'search' : 'cloud-offline-outline'}
          title={isGone ? 'Series not found' : 'Could not open this series'}
          message={isGone ? 'It may have been cancelled or removed.' : query.error?.message}
          actions={isGone ? undefined : [{ label: 'Try again', onPress: () => void query.refetch() }]}
        />
      </Frame>
    );
  }

  if (organiser.isUnanswered) {
    return (
      <Frame id={id}>
        <EmptyState
          layout="screen"
          alert
          icon="cloud-offline-outline"
          title="We could not check whether you can edit this series"
          message="Check your connection and try again."
          actions={[{ label: 'Try again', onPress: organiser.checkAgain }]}
        />
      </Frame>
    );
  }

  // The rule the page of the series draws its buttons by. The server checks again on every save.
  if (!organiser.canManage) {
    return (
      <Frame id={id}>
        <EmptyState
          layout="screen"
          icon="lock-closed-outline"
          title="You can only edit your own events"
          message="This series is organised by someone else."
        />
      </Frame>
    );
  }

  if (LOCKED[wire.status]) {
    return (
      <Frame id={id}>
        <EmptyState
          layout="screen"
          icon="calendar-outline"
          title="This series cannot be edited"
          message={LOCKED[wire.status]}
        />
      </Frame>
    );
  }

  return (
    <Frame id={id}>
      <EditSeriesForm key={openings} latest={wire} onOpenAgain={() => void openAgain()} />
    </Frame>
  );
}

function Frame({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Edit series" showBack onBack={() => backOr(`/community-life/series/${id}`)} />
      {children}
    </View>
  );
}

/** What to say when a save did not come back as done. */
function notSaved(cause: unknown, onOpenAgain: () => void): AlertOptions {
  const failure = cause instanceof FinancialError ? cause : null;

  if (failure?.code === 'community-life.revision.conflict') {
    return {
      type: 'warning',
      title: 'This series has changed',
      message:
        'Somebody changed it after you opened it, or an earlier save of yours went through after all. Nothing was saved just now. If you open it again to see what it says, what you typed here will be gone.',
      buttons: [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Open it again', onPress: onOpenAgain },
      ],
    };
  }

  if (failure?.isIndeterminate) {
    return {
      type: 'warning',
      title: 'We cannot tell whether it was saved',
      // The version a save was written against is sent with it, so the server takes it once.
      message: 'No answer came back. Check your connection and save again. It cannot be saved twice.',
    };
  }

  return { type: 'error', title: 'Not saved', message: editErrorMessage(cause) };
}

function EditSeriesForm({ latest, onOpenAgain }: { latest: SeriesWire; onOpenAgain: () => void }) {
  const bottomInset = useBottomInset();
  const { showAlert, showToast } = useNotification();
  const update = useUpdateSeries();

  // As it was when the form was filled in. A reading that comes later must not empty what somebody
  // is typing, and a save has to name the version it was written against.
  const [wire] = useState(latest);
  const [filledIn] = useState(() => seriesEditFormFrom(wire));
  const [form, setForm] = useState(filledIn);
  const change = (part: Partial<SeriesEditForm>) => setForm((current) => ({ ...current, ...part }));

  const changes = toSeriesChanges(wire, form);
  const missing = seriesEditMissing(wire, form);
  const problem = missing.length > 0 ? `Still needed: ${missing.join(', ')}` : seriesEditProblem(wire, form);

  // A save can outlast the screen. It still says how it went, and takes nobody off the next one.
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const save = async () => {
    try {
      await update.mutateAsync({
        seriesId: wire.seriesId,
        request: { scope: 'EntireSeries', baseRevision: wire.revision, ...changes },
      });
      showToast({ type: 'success', title: 'Series updated', message: 'Your changes are saved.' });
      if (isOpen.current) backOr(`/community-life/series/${wire.seriesId}`);
    } catch (cause) {
      showAlert(notSaved(cause, onOpenAgain));
    }
  };

  const ask = () =>
    showAlert({
      type: 'question',
      title: 'Change every date still to come?',
      message: seriesEditQuestion(wire, changes),
      buttons: [
        { text: 'Not yet', style: 'cancel' },
        { text: 'Change them', onPress: () => void save() },
      ],
    });

  const venueLine = (line: keyof SeriesEditForm['venue'], label: string) => (
    <Input
      label={label}
      value={form.venue[line]}
      onChangeText={(value) => change({ venue: { ...form.venue, [line]: value } })}
      className="mb-4"
    />
  );

  const contactLine = (
    line: keyof SeriesEditForm['contact'],
    label: string,
    keyboard: 'phone-pad' | 'email-address' | 'url'
  ) => (
    <Input
      label={label}
      placeholder={keyboard === 'url' ? 'https://' : undefined}
      value={form.contact[line]}
      onChangeText={(value) => change({ contact: { ...form.contact, [line]: value } })}
      keyboardType={keyboard}
      autoCapitalize="none"
      className="mb-4"
    />
  );

  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1">
      <ScrollView className="flex-1 pt-2" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Gutter className="pb-8">
          <Input
            label="Title"
            value={form.title}
            onChangeText={(title) => change({ title })}
            maxLength={200}
            className="mb-4"
          />
          <Input
            label="Summary"
            placeholder="The one line shown on event cards"
            value={form.summary}
            onChangeText={(summary) => change({ summary })}
            maxLength={MAX_SUMMARY}
            multiline
            rows={2}
            className="mb-4"
          />
          <Input
            label="Description (optional)"
            value={form.description}
            onChangeText={(description) => change({ description })}
            multiline
            rows={5}
            className="mb-4"
          />

          <SectionLabel>When</SectionLabel>
          <Text className="text-sm font-semibold text-content-primary mb-3">{wire.recurrence.description}</Text>
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Input
                label="Starts"
                placeholder="18:30"
                value={form.starts}
                onChangeText={(starts) => change({ starts })}
              />
            </View>
            <View className="flex-1">
              <Input label="Ends" placeholder="20:00" value={form.ends} onChangeText={(ends) => change({ ends })} />
            </View>
          </View>
          <Hint>
            {[seriesEndNote(wire, form), `The times are in the ${wire.timeZoneId} time zone.`].filter(Boolean).join(' ')}
          </Hint>

          <SectionLabel>Where</SectionLabel>
          {wire.attendanceMode === 'Online' ? (
            <Hint>This series is online, so it has no address.</Hint>
          ) : (
            <>
              {/* The form for a new series asks for neither a name, a second line nor a postcode.
                  One set elsewhere can be put right here, or it would follow the series to the next
                  address. */}
              {wire.venue.name ? venueLine('name', 'Venue name') : null}
              {venueLine('addressLine1', 'Address')}
              {wire.venue.addressLine2 ? venueLine('addressLine2', 'Address line 2') : null}
              {venueLine('landmark', 'Landmark (optional)')}
              {wire.venue.postalCode ? venueLine('postalCode', 'Postcode') : null}
              <TownPicker
                label="Town"
                value={form.town.cityName}
                countryCode={wire.location.countryCode}
                onChange={(town) =>
                  setForm((current) => {
                    // An area is part of its town, unless it was typed for the new one.
                    const isLeftBehind = town.cityName !== current.town.cityName && current.area === filledIn.area;
                    return { ...current, town, area: isLeftBehind ? '' : current.area };
                  })
                }
                testID="series-edit-town"
              />
              <Input
                label="Area (optional)"
                value={form.area}
                onChangeText={(area) => change({ area })}
                className="mb-6"
              />
            </>
          )}

          <SectionLabel>How many can come</SectionLabel>
          <Input
            label="Places per date (optional)"
            placeholder="No limit"
            value={form.capacity}
            onChangeText={(capacity) => change({ capacity })}
            keyboardType="number-pad"
          />
          <Hint>
            {wire.capacity ? 'A limit can be changed here, but not removed.' : 'Leave it empty for no limit.'} A date
            with more people already going keeps the limit it has.
          </Hint>

          <SectionLabel>How to reach you</SectionLabel>
          {contactLine('phone', 'Phone (optional)', 'phone-pad')}
          {contactLine('whatsApp', 'WhatsApp (optional)', 'phone-pad')}
          {contactLine('email', 'Email (optional)', 'email-address')}
          {contactLine('website', 'Website (optional)', 'url')}

          <Hint>
            How often it repeats, the kind of event, the price and who hosts it cannot be changed. For that, cancel
            this series and set up a new one.
          </Hint>
        </Gutter>
      </ScrollView>

      <Gutter
        className="py-4 border-t border-faint bg-surface-card"
        style={{ paddingBottom: Math.max(16, bottomInset) }}
      >
        {problem ? <Text className="text-xs font-semibold text-content-muted mb-3">{problem}</Text> : null}
        <Button
          label="Save changes"
          isLoading={update.isPending}
          disabled={problem !== null || Object.keys(changes).length === 0 || update.isPending}
          onPress={ask}
        />
      </Gutter>
    </KeyboardAvoidingView>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-3" accessibilityRole="header">
      {children}
    </Text>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <Text className="text-xs text-content-muted mt-2 mb-6 leading-relaxed">{children}</Text>;
}
