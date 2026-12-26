// ─────────────────────────────────────────────────────────────────────────────
// Edit an event
//
// An event that is held once has all of it here: its words, its date and times with their timezone,
// its place, its category, how many can come, whether it is free, how to reach whoever runs it, and
// its photos. The date and the place are asked for by the same fields as on the form that creates
// one, and become instants in the same way (`lib/community/event-times.ts`): this app once stored
// events three hours out, so there is one way from a clock time to an instant.
//
// Only its country stays as it is. `useEventEdits` reads the event again before it saves, sends what
// was changed, each part to its own route, and asks first where people who are going will be told.
//
// **One date of a repeating event is an event too, and can be opened here.** It has a form of its
// own, and so has its series. This one offers what neither does for a single date: its category, its
// price and its photos.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { usePhotoSource, type PhotoSource } from '@/hooks/photo-source';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SearchableSelect } from '@/components/forms/SearchableSelect';
import { EmptyState } from '@/components/EmptyState';
import { Input } from '@/components/Input';
import { PagePhoto } from '@/components/PagePhoto';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Gutter } from '@/components/layout/gutter';
import { EventTimezoneCard, EventWhenFields } from '@/components/community/EventWhenFields';
import { EventAddressFields, EventTownFields } from '@/components/community/EventWhereFields';
import { useEventEdits, useEventOrganiser } from '@/hooks/community-life';
import { useCommunityLifeCatalogue } from '@/hooks/community-life-catalogue';
import { toLocalFile } from '@/hooks/media';
import { communityLifeKeys, editErrorMessage, fetchEventForEdit } from '@/lib/api/community-life-api';
import { seriesOf, type AddedPhoto, type EventEditForm } from '@/lib/api/event-edit';
import type { EventWire } from '@/lib/api/event-wire';
import { uploadDirect } from '@/lib/api/media-api';
import { EVENT_IS_GONE, LOCKED_STATUSES } from '@/lib/community/event-edit-words';
import { countryByCode } from '@/lib/platform/calling-code';
import { backOr } from '@/lib/platform/navigation';
import { useNotification } from '@/providers/notification-provider';
import { fixedColours, palettes } from '@/design-system/tokens';
import { Card } from '@/components/Card';

/** The labels `Input` draws, for the fields that draw their own. */
const LABEL = 'mb-2 text-sm font-medium text-content-muted';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  // Its own key, never shared with a list: an edit must start from what the
  // server holds now, not from a card fetched minutes ago.
  const query = useQuery({
    queryKey: communityLifeKeys.editEvent(id),
    queryFn: () => fetchEventForEdit(id),
    enabled: Boolean(id),
    staleTime: 0,
    gcTime: 0,
  });
  const organiser = useEventOrganiser(query.data);

  if (query.isLoading || organiser.isLoading) {
    return (
      <Frame>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={palettes.primary[500]} />
        </View>
      </Frame>
    );
  }

  const wire = query.data;

  // Read once, it stays: a reading in the background that fails must not take the form away.
  if (!wire) {
    const notFound = (query.error as { httpStatus?: number } | null)?.httpStatus === 404;
    return (
      <Frame>
        <EmptyState
          layout="screen"
          alert={!notFound}
          icon={notFound ? 'search' : 'cloud-offline-outline'}
          title={notFound ? 'Event not found' : 'Could not open this event'}
          message={notFound ? EVENT_IS_GONE : editErrorMessage(query.error)}
          actions={notFound ? undefined : [{ label: 'Try again', onPress: () => void query.refetch() }]}
        />
      </Frame>
    );
  }

  if (organiser.isUnanswered) {
    return (
      <Frame>
        <EmptyState
          layout="screen"
          alert
          icon="cloud-offline-outline"
          title="We could not check whether you can edit this event"
          message="Check your connection and try again."
          actions={[{ label: 'Try again', onPress: organiser.checkAgain }]}
        />
      </Frame>
    );
  }

  // The rule the event page draws its controls by. The route checks again on
  // save, so this only decides whether to offer the form.
  if (!organiser.canManage) {
    return (
      <Frame>
        <EmptyState
          layout="screen"
          icon="lock-closed-outline"
          title="You can only edit your own events"
          message="This event is organised by someone else."
        />
      </Frame>
    );
  }

  const locked = wire.status ? LOCKED_STATUSES[wire.status] : undefined;
  if (locked) {
    return (
      <Frame>
        <EmptyState layout="screen" icon="calendar-outline" title="This event cannot be edited" message={locked} />
      </Frame>
    );
  }

  const eventId = wire.eventId ?? wire.id ?? id;
  return <EditEventForm key={eventId} eventId={eventId} opened={wire} />;
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Edit event" showBack onBack={() => backOr()} />
      {children}
    </View>
  );
}

function EditEventForm({ eventId, opened }: { eventId: string; opened: EventWire }) {
  const bottomInset = useBottomInset();
  const { showAlert } = useNotification();
  // Camera or gallery, asked (Android UAT, 3 Nov 2026).
  const photoSource = usePhotoSource();
  const { eventCategories, isUnavailable: catalogueUnavailable } = useCommunityLifeCatalogue();

  const { event, form, change, changeWhen, changePlace, photos, setPhotos, ...edits } = useEventEdits(eventId, opened);
  const { isChanged, stillNeeded, problem, isSaving, save } = edits;
  const [isUploading, setIsUploading] = useState(false);

  const seriesId = seriesOf(event);
  const country = event.location?.countryCode;
  const changeContact = (part: Partial<EventEditForm['contact']>) =>
    change({ contact: { ...form.contact, ...part } });

  // One tile per asset: the cover is often in the gallery too.
  const existing = useMemo(() => {
    const seen = new Set<string>();
    return (event.media ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .filter((ref): ref is { mediaId: string; role?: string } => {
        if (typeof ref.mediaId !== 'string' || seen.has(ref.mediaId)) return false;
        seen.add(ref.mediaId);
        return true;
      });
  }, [event.media]);

  const addPhotoFrom = async (source: PhotoSource) => {
    const assets = await photoSource.launch(source, { allowsEditing: true, aspect: [16, 9], quality: 0.8 });
    if (!assets) return;

    const picked = assets[0];
    setIsUploading(true);
    try {
      // Uploaded now, attached on save — so a member who leaves without saving
      // has changed nothing on the event.
      const asset = await uploadDirect(toLocalFile(picked));
      const photo = { mediaId: asset.mediaId, localUri: picked.uri };
      setPhotos((current) => ({ ...current, added: [...current.added, photo] }));
    } catch (cause) {
      showAlert({ type: 'error', title: 'Photo not added', message: editErrorMessage(cause) });
    } finally {
      setIsUploading(false);
    }
  };

  const addPhoto = () => photoSource.ask('Add a photo', (source) => void addPhotoFrom(source));

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Edit event" showBack onBack={() => backOr(`/community-life/event/${eventId}`)} />

      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView className="flex-1 pt-2" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Gutter className="pb-8">
            {seriesId ? (
              <DateOfASeries eventId={eventId} seriesId={seriesId} />
            ) : (
              <>
                <Input label="Title" value={form.title} onChangeText={(title) => change({ title })} maxLength={200} className="mb-4" />
                <Input
                  label="Summary"
                  placeholder="The one line shown on event cards"
                  value={form.summary}
                  onChangeText={(summary) => change({ summary })}
                  maxLength={400}
                  multiline
                  className="mb-4"
                  rows={2}
                />
                <Input
                  label="Description (optional)"
                  value={form.description}
                  onChangeText={(description) => change({ description })}
                  multiline
                  className="mb-6"
                  rows={5}
                />

                <SectionLabel>When</SectionLabel>
                {form.when ? (
                  <View className="mb-6">
                    <EventWhenFields when={form.when} onChange={changeWhen} labelClassName={LABEL} />
                    <EventTimezoneCard
                      timezone={form.when.timezone}
                      onChange={(timezone) => changeWhen({ timezone })}
                      itsOwn={event.schedule?.timeZoneId}
                      countryCode={country ?? ''}
                      cityName={form.place?.cityName ?? ''}
                    />
                  </View>
                ) : (
                  <Hint>
                    This device does not know the timezone of this event, {event.schedule?.timeZoneId}, so its date and
                    time cannot be changed here.
                  </Hint>
                )}

                <SectionLabel>Where</SectionLabel>
                {form.place ? (
                  <View className="gap-4 mb-6">
                    <Text className="text-xs text-content-muted leading-relaxed">
                      This event is in {countryByCode(country)?.name ?? country}. Its country cannot be changed here.
                    </Text>
                    <EventTownFields place={form.place} onChange={changePlace} labelClassName={LABEL} countryCode={country} />
                    <EventAddressFields place={form.place} onChange={changePlace} labelClassName={LABEL} />
                  </View>
                ) : (
                  <Hint>This event is online, so it has no address.</Hint>
                )}
              </>
            )}

            <SectionLabel>Category</SectionLabel>
            {catalogueUnavailable ? (
              <Text className="text-xs text-content-muted mb-2">
                The list of categories could not be loaded. The current one is kept.
              </Text>
            ) : (
              // The shared dropdown with search (14 Oct 2026); it was a chip wall.
              <SearchableSelect
                options={eventCategories.map((category) => ({ key: category.key, label: category.name }))}
                value={form.categoryKey || null}
                onChange={(categoryKey) => change({ categoryKey })}
                isLoading={eventCategories.length === 0}
                searchPlaceholder="Search"
                testID="event-edit-category"
              />
            )}

            {seriesId ? null : (
              <View className="mt-6">
                <Input
                  label="Places (optional)"
                  placeholder="No limit"
                  value={form.capacity}
                  onChangeText={(capacity) => change({ capacity })}
                  keyboardType="number-pad"
                  className="mb-4"
                />
                <Text className="text-xs text-content-muted -mt-2 mb-2 leading-relaxed">
                  Leave it empty for no limit.
                </Text>
              </View>
            )}

            <Toggle
              label="Free to attend"
              hint="Untick it if people pay to come, and say how in the description."
              checked={form.isFree}
              onToggle={() => change({ isFree: !form.isFree })}
            />

            {seriesId ? null : (
              <>
                <SectionLabel className="mt-6">How to reach you</SectionLabel>
                <Input label="Phone (optional)" value={form.contact.phone} onChangeText={(phone) => changeContact({ phone })} keyboardType="phone-pad" className="mb-4" />
                <Input label="WhatsApp (optional)" value={form.contact.whatsApp} onChangeText={(whatsApp) => changeContact({ whatsApp })} keyboardType="phone-pad" className="mb-4" />
                <Input
                  label="Email (optional)"
                  value={form.contact.email}
                  onChangeText={(email) => changeContact({ email })}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  className="mb-4"
                />
                <Input
                  label="Website (optional)"
                  placeholder="https://"
                  value={form.contact.website}
                  onChangeText={(website) => changeContact({ website })}
                  keyboardType="url"
                  autoCapitalize="none"
                />
              </>
            )}

            <SectionLabel className="mt-6">Photos</SectionLabel>
            <PhotoGrid
              existing={existing}
              removed={photos.removed}
              // One that an earlier save has put on is among the others by now.
              added={photos.added.filter(({ mediaId }) => !existing.some((photo) => photo.mediaId === mediaId))}
              isUploading={isUploading}
              onRemoveExisting={(mediaId) =>
                setPhotos((current) => ({ ...current, removed: [...current.removed, mediaId] }))
              }
              onRestoreExisting={(mediaId) =>
                setPhotos((current) => ({ ...current, removed: current.removed.filter((item) => item !== mediaId) }))
              }
              onRemoveAdded={(mediaId) =>
                setPhotos((current) => ({ ...current, added: current.added.filter((photo) => photo.mediaId !== mediaId) }))
              }
              onAdd={() => void addPhoto()}
            />
          </Gutter>
        </ScrollView>

        <Gutter className="py-4 border-t border-faint bg-surface-card" style={{ paddingBottom: Math.max(16, bottomInset) }}>
          {stillNeeded.length > 0 ? (
            <Text className="text-xs font-semibold text-content-muted mb-3">Still needed: {stillNeeded.join(', ')}</Text>
          ) : problem ? (
            <Text className="text-xs font-semibold text-content-muted mb-3">{problem}</Text>
          ) : null}
          <Button
            label="Save changes"
            isLoading={isSaving}
            disabled={!isChanged || stillNeeded.length > 0 || problem !== null || isSaving || isUploading}
            onPress={save}
          />
        </Gutter>
      </KeyboardAvoidingView>
    </View>
  );
}

/** What this form cannot change of one date is changed for that date, or for the whole series. */
function DateOfASeries({ eventId, seriesId }: { eventId: string; seriesId: string }) {
  return (
    <Card variant="inset" className="mb-6">
      <Text className="text-sm text-content-secondary leading-relaxed">
        This is one date of a repeating event. Its category, price and photos are changed here.
      </Text>
      <View className="flex-row flex-wrap gap-2 mt-3">
        <Button
          label="Open this date"
          variant="outline"
          size="sm"
          fullWidth={false}
          onPress={() => router.push(`/community-life/occurrence/${eventId}`)}
        />
        <Button
          label="Open the series"
          variant="outline"
          size="sm"
          fullWidth={false}
          onPress={() => router.push(`/community-life/series/${seriesId}`)}
        />
      </View>
    </Card>
  );
}

function PhotoGrid({
  existing,
  removed,
  added,
  isUploading,
  onRemoveExisting,
  onRestoreExisting,
  onRemoveAdded,
  onAdd,
}: {
  existing: { mediaId: string; role?: string }[];
  removed: readonly string[];
  added: readonly AddedPhoto[];
  isUploading: boolean;
  onRemoveExisting: (mediaId: string) => void;
  onRestoreExisting: (mediaId: string) => void;
  onRemoveAdded: (mediaId: string) => void;
  onAdd: () => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-3">
      {existing.map((ref) => {
        const isRemoved = removed.includes(ref.mediaId);
        return (
          <Card padding="none" className="w-24 h-24 overflow-hidden" key={ref.mediaId}>
            <PagePhoto
              photo={ref.mediaId}
              variant="small"
              style={{ width: '100%', height: '100%', opacity: isRemoved ? 0.3 : 1 }}
              showLabel={false}
            />
            {(ref.role === 'Cover' || ref.role === 'Logo') && !isRemoved ? (
              <View className="absolute left-1 bottom-1 px-1.5 py-0.5 rounded-xs bg-black/60">
                <Text className="text-[11px] font-bold text-white">{ref.role}</Text>
              </View>
            ) : null}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={isRemoved ? 'Keep this photo' : 'Remove this photo'}
              onPress={() => (isRemoved ? onRestoreExisting(ref.mediaId) : onRemoveExisting(ref.mediaId))}
              className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 items-center justify-center"
            >
              <Icon name={isRemoved ? 'arrow-undo' : 'close'} size="xs" color={fixedColours.white} />
            </TouchableOpacity>
          </Card>
        );
      })}
      {added.map((photo) => (
        <Card padding="none" className="w-24 h-24 overflow-hidden" key={photo.mediaId}>
          <Image source={{ uri: photo.localUri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
          <View className="absolute left-1 bottom-1 px-1.5 py-0.5 rounded-xs bg-black/60">
            <Text className="text-[11px] font-bold text-white">New</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Remove this new photo"
            onPress={() => onRemoveAdded(photo.mediaId)}
            className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 items-center justify-center"
          >
            <Icon name="close" size="xs" color={fixedColours.white} />
          </TouchableOpacity>
        </Card>
      ))}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Add a photo"
        disabled={isUploading}
        onPress={onAdd}
        className="w-24 h-24 rounded-xl border border-dashed border-subtle items-center justify-center"
      >
        {isUploading ? (
          <ActivityIndicator color={palettes.primary[500]} />
        ) : (
          <>
            <Icon name="add" size="md" tone="secondary" />
            <Text className="text-[11px] font-bold text-content-secondary mt-1">Add photo</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

function SectionLabel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <Text className={`text-xs font-bold text-content-muted uppercase tracking-widest mb-3 ${className}`}>
      {children}
    </Text>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <Text className="text-xs text-content-muted mb-6 leading-relaxed">{children}</Text>;
}

function Toggle({
  label,
  hint,
  checked,
  onToggle,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <Card
      className="flex-row items-center justify-between mt-2"
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      onPress={onToggle}
    >
      <View className="flex-1 mr-3">
        <Text className="text-sm font-bold text-content-primary">{label}</Text>
        {hint ? <Text className="text-xs text-content-muted mt-0.5">{hint}</Text> : null}
      </View>
      <Icon name={checked ? 'checkbox' : 'square-outline'} size="sm" tone={checked ? 'selection-control' : 'muted'} />
    </Card>
  );
}
